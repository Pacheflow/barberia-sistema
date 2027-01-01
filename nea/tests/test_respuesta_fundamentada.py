import json
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import httpx
import pytest
from app.llm import OpenAiLlm,LlmReply,ToolCall,RequiredTools,LlmExhausted
from app.profile import BusinessProfile
from app.turn import _tool_loop

async def test_cliente_solicita_tools_required_sin_cambiar_esquemas(respx_mock):
    route=respx_mock.post('https://llm.test/chat/completions').mock(return_value=httpx.Response(200,json={'id':'qa','object':'chat.completion','created':1,'model':'modelo-test','choices':[{'index':0,'finish_reason':'tool_calls','message':{'role':'assistant','content':None,'tool_calls':[{'id':'tc','type':'function','function':{'name':'barberia_catalog','arguments':'{}'}}]}}]}))
    llm=OpenAiLlm('clave-ficticia','modelo-test',base_url='https://llm.test')
    tools=RequiredTools([{'type':'function','function':{'name':'barberia_catalog','parameters':{'type':'object','properties':{}}}}])
    try:await llm.complete([{'role':'user','content':'Consulta semántica'}],tools)
    finally:await llm._client.close()
    body=json.loads(route.calls[0].request.content)
    assert body['tool_choice']=='required' and body['tools']==list(tools)

async def test_turno_barberia_exige_datos_actuales_y_despues_permite_cierre():
    observations=[]
    async def complete(messages,tools):
        observations.append(isinstance(tools,RequiredTools))
        return LlmReply(None,[ToolCall('t','barberia_catalog',{})]) if len(observations)==1 else LlmReply('Texto del modelo')
    ctx=NS(llm=NS(complete=complete),agenda_enabled=True)
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None)
    async def execute(name,args):runtime.barberia_reply='Catálogo verificado';return {'ok':True}
    runtime.execute=execute
    # Sin usage_events no hay acceso al store/CRM de consumo en este doble.
    ctx.store=NS(pending_barber_usage=AsyncMock(return_value=[]))
    assert await _tool_loop(ctx,[{'role':'user','content':'¿Qué opciones ofrecen?'}],runtime)=='Texto del modelo'
    assert observations==[True,False]

async def test_proveedor_que_ignora_tool_choice_no_envia_exito_inventado():
    ctx=NS(llm=NS(complete=AsyncMock(return_value=LlmReply('Reservé y cobré tu turno'))),agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None)
    with pytest.raises(LlmExhausted,match='barberia_tool_required'):
        await _tool_loop(ctx,[{'role':'user','content':'Consulta'}],runtime)
    assert runtime.barberia_unverified_reply is True

async def test_reprogramacion_puede_preparar_confirmacion_despues_de_consultas():
    steps=iter(['barberia_bookings','barberia_catalog','barberia_availability','barberia_availability','barberia_offer','barberia_prepare'])
    called=[]
    async def complete(messages,tools):
        name=next(steps,None)
        return LlmReply(None,[ToolCall(str(len(called)),name,{})]) if name else LlmReply('Resumen listo para confirmar')
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None)
    async def execute(name,args):
        called.append(name);runtime.barberia_reply='Consulta verificada'
        return {'ok':True,'confirmationRequired':name=='barberia_prepare'}
    runtime.execute=execute
    ctx=NS(llm=NS(complete=complete),agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    assert await _tool_loop(ctx,[{'role':'user','content':'Mover mi reserva'}],runtime)=='Consulta verificada'
    assert runtime.barberia_terminal_reply is True
    assert called[-1]=='barberia_prepare' and 'barberia_execute' not in called

async def test_argumentos_invalidos_indican_recuperacion_sin_llamar_backend():
    from app.barberia import execute
    crm=NS(barberia_request=AsyncMock())
    r=NS(_ctx=NS(crm=crm,agenda_enabled=True),handoff_reason=None,_crm_conv_id='qa')
    missing=await execute(r,'barberia_offer',{'bookingId':'propia','professionalId':'p','startUtc':'2026-11-02T18:30:00Z'})
    assert missing['error']=='booking_version_required' and missing['nextTool']=='barberia_bookings'
    del r.barberia_booking_target
    invalid=await execute(r,'barberia_availability',{'serviceId':'s','from':'15:30','to':'15:35'})
    assert invalid['error']=='date_range_required'
    absent=await execute(r,'barberia_offer',{'professionalId':'p','startUtc':'2026-11-02T18:30:00Z'})
    assert absent['error']=='service_required'
    crm.barberia_request.assert_not_awaited()

async def test_un_error_no_convierte_reprogramacion_en_una_reserva_nueva():
    from app.barberia import execute
    crm=NS(barberia_request=AsyncMock())
    r=NS(_ctx=NS(crm=crm,agenda_enabled=True),handoff_reason=None,_crm_conv_id='qa')
    await execute(r,'barberia_availability',{'bookingId':'propia','day':'tomorrow'})
    response=await execute(r,'barberia_offer',{'serviceId':'s','professionalId':'p','startUtc':'2026-11-02T18:30:00Z'})
    assert response['error']=='booking_context_required' and response['bookingId']=='propia'
    assert (await execute(r,'barberia_prepare',{'purpose':'create','offerToken':'ficticio'}))['error']=='booking_context_required'
    crm.barberia_request.assert_not_awaited()


async def test_evento_de_confirmacion_no_prepara_otra_propuesta():
    from app.barberia import execute
    crm=NS(barberia_request=AsyncMock())
    runtime=NS(_ctx=NS(crm=crm,agenda_enabled=True),handoff_reason=None,_crm_conv_id='qa',barberia_confirmation_event=True)
    response=await execute(runtime,'barberia_prepare',{'purpose':'cancel','bookingId':'propia','expectedVersion':2})
    assert response['error']=='confirmation_event_requires_existing_intent'
    crm.barberia_request.assert_not_awaited()

async def test_confirmacion_expone_solo_herramientas_para_intencion_existente():
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None,barberia_confirmation_event=True)
    seen=[]
    async def complete(messages,tools):
        seen.append({t['function']['name'] for t in tools})
        return LlmReply(None,[ToolCall('t','barberia_intents',{})]) if len(seen)==1 else LlmReply('Estado verificado')
    async def execute(name,args):runtime.barberia_reply='Estado de la propuesta';return {'ok':True}
    runtime.execute=execute
    ctx=NS(llm=NS(complete=complete),agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    await _tool_loop(ctx,[{'role':'user','content':'Confirmación de canal'}],runtime)
    assert all(names=={'barberia_intents','barberia_execute','barberia_discard','handoff'} for names in seen)


async def test_proveedor_que_ignora_tool_choice_puede_saludar_sin_datos():
    ctx=NS(llm=NS(complete=AsyncMock(return_value=LlmReply('¡Hola! ¿En qué te ayudo?'))),agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None)
    assert await _tool_loop(ctx,[{'role':'user','content':'Hola'}],runtime)=='¡Hola! ¿En qué te ayudo?'
