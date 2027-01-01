"""Contrato y seguridad F5. HTTP/SDK simulados aquí; E2E real separado."""
from types import SimpleNamespace
from unittest.mock import AsyncMock
import json
import uuid
import httpx
import pytest
from app.barberia import execute,schemas
from app.crm import CrmClient
from app.profile import profile_from_payload
from app.llm import OpenAiLlm,LlmExhausted
from app.config import Settings
from app.main import _llm_del_arranque
from app.state import MemoryStore
from app.barberia_usage import record
BASE='http://crm.test/api/bot/barberia/v1/'

def runtime():
    return SimpleNamespace(_ctx=SimpleNamespace(crm=CrmClient('http://crm.test','REEMPLAZA_CLAVE_TEST_NO_REAL'),agenda_enabled=True),_crm_conv_id='cv_propietario',handoff_reason=None)

def test_capacidad_explicita_y_sin_legacy():
    assert profile_from_payload({'profile':{},'capabilities':['barberia_agenda_v1']},'Nea').barberia
    assert not profile_from_payload({'profile':{}},'Nea').barberia
    names={s['function']['name'] for s in schemas()}
    assert {'barberia_prepare','barberia_execute','barberia_bookings'}<=names
    assert not {'book_session','reschedule_session','move_stage'}&names
    assert not {'barberia_execute','barberia_offer'}&{s['function']['name'] for s in schemas(False)}

@pytest.mark.parametrize('name',['cobrar','editar_pago','statistics','professionals_write','book_session','reschedule_session'])
async def test_herramientas_fuera_de_lista_no_hacen_red(name):
    r=runtime();r._ctx.crm.barberia_request=AsyncMock()
    assert not (await execute(r,name,{}))['ok']
    r._ctx.crm.barberia_request.assert_not_called()

async def test_identidad_no_es_argumento_del_modelo():
    r=runtime();r._ctx.crm.barberia_request=AsyncMock()
    assert not (await execute(r,'barberia_availability',{'conversationId':'ajena','serviceId':'s','day':'tomorrow'}))['ok']
    r._ctx.crm.barberia_request.assert_not_called()

async def test_handoff_cierra_operaciones_del_mismo_turno():
    r=runtime();assert (await execute(r,'handoff',{'reason':'lead_request'}))['ok']
    assert (await execute(r,'barberia_prepare',{'purpose':'create'}))['error']=='ai_paused'

async def test_agenda_apagada_no_recurre_a_legacy():
    r=runtime();r._ctx.agenda_enabled=False
    assert (await execute(r,'barberia_availability',{'serviceId':'s','day':'tomorrow'}))['error']=='agenda_disabled'

async def test_catalogo_usa_precio_devuelto(respx_mock):
    respx_mock.get(BASE+'catalog').respond(200,json={'services':[{'name':'Corte','priceAmount':'41000','durationMinutes':30}],'professionals':[]})
    r=runtime();assert (await execute(r,'barberia_catalog',{}))['ok'];assert '41.000' in r.barberia_reply

async def test_no_ejecuta_intencion_no_confirmada(respx_mock):
    respx_mock.get(BASE+'intents/i').respond(200,json={'intents':[{'id':'i','status':'awaiting_confirmation','purpose':'create'}]})
    r=runtime();assert (await execute(r,'barberia_execute',{'intentId':'i'}))['error']=='confirmation_required'
    assert len(respx_mock.calls)==1

async def test_timeout_despues_de_commit_repite_mismo_cuerpo(respx_mock):
    respx_mock.get(BASE+'intents/i').respond(200,json={'intents':[{'id':'i','status':'confirmed','purpose':'create'}]})
    post=respx_mock.post(BASE+'bookings').mock(side_effect=[httpx.ReadTimeout('simulado'),httpx.Response(201,json={'booking':{'id':'b','status':'agendada'},'confirmationText':'Reserva confirmada desde backend'})])
    r=runtime();result=await execute(r,'barberia_execute',{'intentId':'i'});assert result['ok'];assert r.barberia_mutated
    assert post.call_count==2
    assert post.calls[0].request.content==post.calls[1].request.content
    assert json.loads(post.calls[0].request.content)=={'conversationId':'cv_propietario','intentId':'i'}
    assert r.barberia_reply=='Reserva confirmada desde backend'
    assert (await execute(r,'barberia_execute',{'intentId':'otra'}))['error']=='one_mutation_per_turn'

async def test_titularidad_no_verificada_deriva(respx_mock):
    respx_mock.get(BASE+'catalog').respond(404,json={'error':{'code':'unverified_identity'}})
    r=runtime();assert not (await execute(r,'barberia_catalog',{}))['ok'];assert r.handoff_reason=='error'

async def test_errores_repetidos_crm_handoff_sin_exito_ficticio(respx_mock):
    respx_mock.get(BASE+'intents/i').respond(200,json={'intents':[{'id':'i','status':'confirmed','purpose':'create'}]})
    respx_mock.post(BASE+'bookings').respond(503,json={'error':{'code':'temporarily_unavailable'}})
    r=runtime();assert not (await execute(r,'barberia_execute',{'intentId':'i'}))['ok'];assert r.handoff_reason=='error';assert not getattr(r,'barberia_mutated',False)

async def test_sdk_contabiliza_por_intento_sin_inventar_tokens(respx_mock,monkeypatch):
    monkeypatch.setattr('app.llm.asyncio.sleep',AsyncMock())
    route=respx_mock.post('https://api.openai.com/v1/chat/completions').mock(side_effect=[httpx.ReadTimeout('fallo de prueba'),httpx.Response(200,json={'id':'test','object':'chat.completion','created':1,'model':'gpt-5.4-mini','choices':[{'index':0,'message':{'role':'assistant','content':'Hola'},'finish_reason':'stop'}],'usage':{'prompt_tokens':12,'completion_tokens':3,'total_tokens':15}})])
    llm=OpenAiLlm('REEMPLAZA_CLAVE_TEST_NO_REAL','gpt-5.4-mini',timeout=.1)
    reply=await llm.complete([{'role':'user','content':'hola'}]);assert route.call_count==2
    assert len(reply.usage_events)==2
    assert reply.usage_events[0]['basis']=='unknown';assert reply.usage_events[0]['inputTokens'] is None
    assert reply.usage_events[1]['basis']=='reported';assert reply.usage_events[1]['inputTokens']==12
    assert len({e['operationId'] for e in reply.usage_events})==2

async def test_fallo_proveedor_conserva_metadata_de_tres_intentos(respx_mock,monkeypatch):
    monkeypatch.setattr('app.llm.asyncio.sleep',AsyncMock())
    route=respx_mock.post('https://api.openai.com/v1/chat/completions').mock(side_effect=httpx.ReadTimeout('simulado'))
    llm=OpenAiLlm('REEMPLAZA_CLAVE_TEST_NO_REAL','gpt-5.4-mini',timeout=.1)
    with pytest.raises(LlmExhausted) as exc:await llm.complete([{'role':'user','content':'hola'}])
    assert route.call_count==3;assert len(exc.value.usage_events)==3
    assert all(e['result']=='error' and e['basis']=='unknown' for e in exc.value.usage_events)

async def test_consumo_usa_outbox_y_reintenta_sin_llamar_modelo():
    store=MemoryStore();crm=SimpleNamespace(barberia_request=AsyncMock(side_effect=[RuntimeError('offline'),{'recorded':True}]))
    ctx=SimpleNamespace(store=store,crm=crm);r=SimpleNamespace(_crm_conv_id='cv_propietario')
    event={'operationId':str(uuid.uuid4()),'provider':'simulator','model':'test','inputTokens':1,'outputTokens':1,'result':'success','basis':'simulated'}
    await record(ctx,r,[event]);assert len(await store.pending_barber_usage())==1
    await record(ctx,r,[]);assert await store.pending_barber_usage()==[]
    assert crm.barberia_request.call_count==2
    assert crm.barberia_request.call_args_list[0].args==crm.barberia_request.call_args_list[1].args

@pytest.mark.parametrize('database,crm',[('postgresql://u:p@postgres/barberia_dev','http://barberia-dev-qa-fase5:3000'),('postgresql://u:p@otro/barberia_fase5_test','http://barberia-dev-qa-fase5:3000'),('postgresql://u:p@postgres/barberia_fase5_test','http://externo.test')])
def test_proveedor_simulado_bloqueado_fuera_de_qa(database,crm):
    s=Settings(barberia_simulator=True,database_url=database,crm_base_url=crm)
    with pytest.raises(ValueError):_llm_del_arranque(s,None)
async def test_simulador_nombre_ana_no_coincide_con_manana():
    import json
    from app.barberia_simulator import BarberiaSimulatorLlm
    llm=BarberiaSimulatorLlm()
    catalog={'services':[{'id':'s','name':'Corte'}],'professionals':[{'id':'ana','name':'Ana','serviceIds':['s']},{'id':'carlos','name':'Carlos','serviceIds':['s']}]}
    messages=[{'role':'user','content':'Quiero corte mañana a las 15:00 con Carlos'},{'role':'assistant','tool_calls':[{'id':'call1','function':{'name':'barberia_catalog','arguments':'{}'}}]},{'role':'tool','tool_call_id':'call1','content':json.dumps(catalog)}]
    reply=await llm.complete(messages)
    assert reply.tool_calls[0].name=='barberia_availability'
    assert reply.tool_calls[0].arguments['professionalId']=='carlos'

# ---------- Parte 5: plan Medio (barberia_menu_v1) ----------

def runtime_menu():
    r=runtime();r._profile=SimpleNamespace(barberia=True,barberia_menu=True);return r

def test_perfil_medio_es_menu_y_profesional_agenda():
    medio=profile_from_payload({'profile':{},'capabilities':['barberia_menu_v1']},'Nea')
    assert medio.barberia and medio.barberia_menu
    pro=profile_from_payload({'profile':{},'capabilities':['barberia_agenda_v1']},'Nea')
    assert pro.barberia and not pro.barberia_menu
    menu={s['function']['name'] for s in schemas(menu=True)}
    assert menu=={'barberia_catalog','barberia_professionals','barberia_hours','barberia_menu','barberia_say','handoff'}
    assert 'barberia_menu' not in {s['function']['name'] for s in schemas()}

@pytest.mark.parametrize('name,args',[('barberia_availability',{'serviceId':'s','day':'tomorrow'}),('barberia_bookings',{}),('barberia_prepare',{'purpose':'cancel','bookingId':'b','expectedVersion':1})])
async def test_medio_no_agenda_en_el_chat(name,args):
    r=runtime_menu();r._ctx.crm.barberia_request=AsyncMock()
    assert (await execute(r,name,args))=={'ok':False,'error':'forbidden_tool'}
    r._ctx.crm.barberia_request.assert_not_called()

async def test_profesional_no_usa_el_menu():
    r=runtime();r._profile=SimpleNamespace(barberia=True,barberia_menu=False);r._ctx.crm.barberia_request=AsyncMock()
    assert not (await execute(r,'barberia_menu',{}))['ok']
    r._ctx.crm.barberia_request.assert_not_called()

async def test_menu_lo_manda_el_crm(respx_mock):
    route=respx_mock.post(BASE+'menu').mock(return_value=httpx.Response(201,json={'sent':True,'messageIds':['m1','m2']}))
    r=runtime_menu()
    assert (await execute(r,'barberia_menu',{}))['ok']
    assert json.loads(route.calls[0].request.content)=={'conversationId':'cv_propietario'}
    assert r.barberia_menu_sent is True

async def test_menu_sin_envio_verificado_no_se_da_por_mandado(respx_mock):
    respx_mock.post(BASE+'menu').mock(return_value=httpx.Response(409,json={'error':{'code':'booking_page_unavailable'}}))
    r=runtime_menu()
    assert not (await execute(r,'barberia_menu',{}))['ok']
    assert not getattr(r,'barberia_menu_sent',False)

async def test_catalogo_en_medio_invita_al_enlace(respx_mock):
    respx_mock.get(url__startswith=BASE+'catalog').mock(return_value=httpx.Response(200,json={'services':[{'name':'Corte','priceAmount':'40000','durationMinutes':30}],'professionals':[],'hours':{'shop':[]}}))
    r=runtime_menu()
    assert (await execute(r,'barberia_catalog',{}))['ok']
    assert 'Gs. 40.000' in r.barberia_reply and 'enlace' in r.barberia_reply and '¿Cuál preferís?' not in r.barberia_reply


async def test_say_deja_conversar_pero_no_afirmar_datos():
    r=runtime()
    assert (await execute(r,'barberia_say',{'text':'¡Hola! ¿Cómo estás? Contame qué te querés hacer.'}))['said'] is True
    assert r.barberia_reply=='¡Hola! ¿Cómo estás? Contame qué te querés hacer.'
    for inventado in ('Te reservé para las 15:00','Sale Gs. 30.000','El viernes hay lugar','Listo, quedó confirmado'):
        r=runtime();result=await execute(r,'barberia_say',{'text':inventado})
        assert result['said'] is False and r.barberia_reply=='Contame qué te querés hacer y para qué día, y te busco horario.'
