"""Regresiones de A02/G04/G12/G14; dobles de proveedor, CRM real contra respx."""
import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest

from app.barberia import execute
from app.barberia_dialogo import pide_persona, solicitud
from app.barberia_simulator import BarberiaSimulatorLlm
from app.llm import LlmExhausted, LlmReply, ToolCall
from app.profile import BusinessProfile
from app.crm import CrmUnreachable
from tests.conftest import mock_crm_basics, despachar
from tests.test_barberia import runtime, BASE

CATALOG = {
    'services':[{'id':'s','name':'Corte'},{'id':'b','name':'Barba'},{'id':'c','name':'Corte y barba'}],
    'professionals':[{'id':'carlos','name':'Carlos','serviceIds':['s','b','c']},
                     {'id':'ana','name':'Ana','serviceIds':['s','b','c']}],
}
def history(*texts):return [{'role':'user','content':text} for text in texts]

def test_cualquiera_conserva_condiciones_y_elimina_preferencia():
    state=solicitud(history('Quiero un corte 2026-11-04 a las 15:00 con Carlos','Con cualquiera está bien'),CATALOG)
    assert state['service']['id']=='s'
    assert state['day']=={'from':'2026-11-04','to':'2026-11-04'}
    assert state['time']=='15:00' and state['professional'] is None

def test_campos_repartidos_y_cambio_parcial():
    state=solicitud(history('Quiero reservar','Un corte','2026-11-04','a las 15:00','Con Carlos','mejor a las 16:30'),CATALOG)
    assert state['service']['id']=='s' and state['professional']['id']=='carlos'
    assert state['day']['from']=='2026-11-04' and state['time']=='16:30'

def test_preferencia_se_mantiene_hasta_cambio_explicito():
    state=solicitud(history('Quiero corte 2026-11-04 a las 15:00 con Carlos','2026-11-05'),CATALOG)
    assert state['professional']['id']=='carlos' and state['time']=='15:00'
    state=solicitud(history('Quiero corte 2026-11-04 a las 15:00 con Carlos','Con Ana'),CATALOG)
    assert state['professional']['id']=='ana'

def test_cualquiera_no_se_convierte_en_el_asignado_del_resumen():
    data=history('Quiero corte 2026-11-04 a las 15:00 con cualquiera')
    data.append({'role':'assistant','content':'Reservar: Corte con Carlos, 04/11/2026 15:00.'})
    data.extend(history('Mejor a las 16:00'))
    assert solicitud(data,CATALOG)['professional'] is None

def test_intencion_ancla_dia_resuelto_sin_inventar_profesional():
    data=history('Quiero corte mañana a las 15:00 con cualquiera','Con cualquiera está bien')
    intents={'intents':[{'status':'superseded','selection':{'serviceId':'s','professionalId':'carlos','startUtc':'2026-11-04T18:00:00Z'}}]}
    state=solicitud(data,CATALOG,intents)
    assert state['day']['from']=='2026-11-04' and state['time']=='15:00'
    assert state['professional'] is None

def test_despues_de_resultado_no_hereda_una_reserva_vieja():
    data=history('Quiero corte 2026-11-04 a las 15:00 con Carlos')
    data.append({'role':'assistant','content':'Reserva confirmada. Referencia bk_1.'})
    data.extend(history('Con cualquiera está bien'))
    state=solicitud(data,CATALOG,{'intents':[{'status':'consumed'},{'status':'superseded','selection':{'serviceId':'s','startUtc':'2026-11-04T18:00:00Z'}}]})
    assert state['service'] is None and state['day'] is None

@pytest.mark.parametrize('text',['Quiero un masaje mañana a las 15:00','Quiero un corte y una barba mañana'])
def test_servicio_desconocido_o_multiple_requiere_aclaracion(text):
    assert solicitud(history(text),CATALOG)['service'] is None

def test_hora_ambigua_no_hereda_otra_hora_y_profesional_desconocido_no_se_sustituye():
    state=solicitud(history('Quiero corte 2026-11-04 a las 15:00 con Carlos','a las 3'),CATALOG)
    assert state['invalid_time'] and state['time'] is None
    assert solicitud(history('Quiero corte mañana a las 15:00 con Pepe'),CATALOG)['invalid_professional']

async def test_proveedor_contextual_pide_disponibilidad_real_sin_filtro_al_elegir_cualquiera():
    messages=history('Quiero corte 2026-11-04 a las 15:00 con Carlos','Con cualquiera está bien')
    messages += [{'role':'assistant','tool_calls':[{'id':'cat','function':{'name':'barberia_catalog'}}]},
                 {'role':'tool','tool_call_id':'cat','content':json.dumps(CATALOG)}]
    reply=await BarberiaSimulatorLlm().complete(messages)
    assert reply.tool_calls[0].name=='barberia_availability'
    assert reply.tool_calls[0].arguments=={'serviceId':'s','from':'2026-11-04','to':'2026-11-04'}

async def test_proveedor_nunca_sustituye_profesional_si_backend_no_lo_ofrece():
    messages=history('Quiero corte 2026-11-04 a las 15:00 con Carlos')
    for key,result in [('barberia_catalog',CATALOG),('barberia_availability',{'options':[{'startTime':'15:00','startUtc':'2026-11-04T18:00:00Z','professionals':[{'id':'ana','name':'Ana'}]}]})]:
        messages += [{'role':'assistant','tool_calls':[{'id':key,'function':{'name':key}}]},
                     {'role':'tool','tool_call_id':key,'content':json.dumps(result)}]
    reply=await BarberiaSimulatorLlm().complete(messages)
    assert not reply.tool_calls

@pytest.mark.parametrize('text',[
    'Quiero hablar con una persona','Necesito hablar con un humano',
    'Prefiero que me atienda una persona','Pasame con alguien',
    'Comunícame con el encargado','Quiero atención humana',
    'Necesito un asesor','¿Me pasás con una persona?',
    'Podés pasarme con un humano','No quiero hablar con un bot',
])
def test_variantes_humanas(text):assert pide_persona(text)

@pytest.mark.parametrize('text',[
    'No quiero hablar con una persona','¿Sos una persona?',
    'Quiero reservar con Carlos','Una persona me recomendó esta barbería',
    'No necesito atención humana','Quiero hablar sobre una persona','Quiero hablar como una persona',
])
def test_menciones_y_negaciones_no_derivan(text):assert not pide_persona(text)

def barberia_profile(monkeypatch):
    monkeypatch.setattr('app.turn.resolve_profile',AsyncMock(return_value=BusinessProfile(barberia=True)))
    monkeypatch.setattr('app.turn.agenda_vigente',AsyncMock(return_value=True))

async def test_pedido_humano_es_politica_comun_sin_llamar_modelo(ctx,client,respx_mock,monkeypatch):
    barberia_profile(monkeypatch);routes=mock_crm_basics(respx_mock)
    ctx.llm.raise_exc=LlmExhausted('no debería llamarse')
    await despachar(client,ctx,text='Quiero hablar con una persona',esperar=True)
    assert not ctx.llm.calls
    assert routes['messages'].call_count==routes['handoff'].call_count==1
    assert json.loads(routes['handoff'].calls[0].request.content)['reason']=='cliente'
    conv=next(iter(ctx.store.conversations.values()))
    saved=await ctx.store.recent_messages(conv.id,10)
    assert any(m.role=='user' and 'persona' in m.content for m in saved)
    paths=[c.request.url.path for c in respx_mock.calls]
    assert paths.index('/api/bot/messages')<paths.index('/api/bot/handoff')

async def test_caida_antes_de_herramientas_envia_acuse_sin_confirmar(ctx,client,respx_mock,monkeypatch):
    barberia_profile(monkeypatch);routes=mock_crm_basics(respx_mock)
    ctx.llm.raise_exc=LlmExhausted('error interno privado')
    await despachar(client,ctx,text='Quiero un corte mañana',esperar=True)
    assert routes['messages'].call_count==routes['handoff'].call_count==1
    text=json.loads(routes['messages'].calls[0].request.content)['text']
    assert text.startswith('Perdón, ahora no puedo responderte bien') and 'equipo' in text and 'error interno' not in text
    assert json.loads(routes['handoff'].calls[0].request.content)['reason']=='error'

BOOKING={'id':'b','status':'agendada','service':{'name':'Corte'},'professional':{'name':'Carlos'},'startUtc':'2026-11-04T18:00:00Z'}

async def test_respuesta_perdida_consulta_y_recupera_sin_segundo_post(respx_mock):
    respx_mock.get(BASE+'intents/i').mock(side_effect=[
        httpx.Response(200,json={'intents':[{'id':'i','status':'confirmed','purpose':'create'}]}),
        httpx.Response(200,json={'intents':[{'id':'i','status':'consumed','purpose':'create','bookingId':'b'}]})])
    post=respx_mock.post(BASE+'bookings').mock(side_effect=httpx.ReadTimeout('respuesta perdida tras commit'))
    respx_mock.get(BASE+'bookings/b').respond(200,json={'booking':BOOKING})
    r=runtime();result=await execute(r,'barberia_execute',{'intentId':'i'})
    assert result['ok'] and result['replayed'] and r.barberia_mutated
    assert post.call_count==1 and r.barberia_reply.startswith('¡Listo! Tu corte con Carlos quedó para') and 'Referencia' not in r.barberia_reply

async def test_estado_incierto_no_repite_escritura_si_no_puede_consultar(respx_mock):
    respx_mock.get(BASE+'intents/i').mock(side_effect=[
        httpx.Response(200,json={'intents':[{'id':'i','status':'confirmed','purpose':'create'}]}),
        httpx.ReadTimeout('no se puede verificar')])
    post=respx_mock.post(BASE+'bookings').mock(side_effect=httpx.ReadTimeout('incierto'))
    r=runtime();result=await execute(r,'barberia_execute',{'intentId':'i'})
    assert not result['ok'] and post.call_count==1 and r.handoff_reason=='error'
    assert not getattr(r,'barberia_mutated',False)

async def test_llm_cae_despues_de_commit_recupera_mismo_id_y_deriva(ctx,client,respx_mock,monkeypatch):
    barberia_profile(monkeypatch);routes=mock_crm_basics(respx_mock)
    # Ya no se consulta al proveedor tras una operación verificada. Se mantiene
    # la recuperación si un fallo posterior al commit llega al manejador.
    async def fallo_posterior(ctx_turno,messages,runtime):
        assert (await runtime.execute('barberia_execute',{'intentId':'i'}))['ok']
        raise LlmExhausted('fallo inyectado posterior al commit')
    monkeypatch.setattr('app.turn._tool_loop',fallo_posterior)
    respx_mock.get(BASE+'intents/i').mock(side_effect=[
        httpx.Response(200,json={'intents':[{'id':'i','status':'confirmed','purpose':'create'}]}),
        httpx.Response(200,json={'intents':[{'id':'i','status':'consumed','purpose':'create','bookingId':'b'}]})])
    post=respx_mock.post(BASE+'bookings').respond(201,json={'booking':BOOKING,'confirmationText':'Reserva confirmada por backend'})
    respx_mock.get(BASE+'bookings/b').respond(200,json={'booking':BOOKING})
    await despachar(client,ctx,text='Confirmación de canal',esperar=True)
    assert post.call_count==1 and routes['messages'].call_count==1 and routes['handoff'].call_count==1
    text=json.loads(routes['messages'].calls[0].request.content)['text']
    assert text.startswith('¡Listo! Tu corte con Carlos') and 'equipo' in text and 'Referencia' not in text

async def test_pausa_crm_impide_modelo_y_operaciones(ctx,client,respx_mock,monkeypatch):
    barberia_profile(monkeypatch);routes=mock_crm_basics(respx_mock,ai_enabled=False)
    await despachar(client,ctx,text='Quiero reservar un corte mañana',esperar=True)
    assert not ctx.llm.calls and not routes['messages'].called

@pytest.mark.parametrize('time',['00:45','03:00','3:00 am'])
def test_hora_explicita_de_madrugada(time):
    state=solicitud(history('Quiero corte 2026-11-04 a las '+time+' con Carlos'),CATALOG)
    assert not state['invalid_time']
    assert state['time'] in {'00:45','03:00'}

def test_hilo_truncado_no_inventa_cualquiera_desde_profesional_asignado():
    state=solicitud(history('Mejor a las 16:00'),CATALOG,{'intents':[{'status':'superseded','selection':{'serviceId':'s','professionalId':'carlos','startUtc':'2026-11-04T18:00:00Z'}}]})
    assert state['invalid_professional']
