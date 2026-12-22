"""Regresiones de metadata opaca; no red ni credenciales reales."""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import json
import pytest
from app.llm import OpenAiLlm, ToolCall, LlmReply
from app.profile import BusinessProfile
from app.turn import _tool_loop

def response(extra=None):
    tc=NS(id='tc1',function=NS(name='barberia_catalog',arguments='{}'))
    if extra is not None:tc.extra_content=extra
    return NS(choices=[NS(message=NS(content=None,tool_calls=[tc]))])

def test_metadata_opaca_sobrevive_parse_y_serializacion_sin_aliases():
    extra={'google':{'thought_signature':'firma-ficticia-opaca'}}
    parsed=OpenAiLlm._parse(response(extra))
    tc=parsed.tool_calls[0]
    extra['google']['thought_signature']='cambio-externo'
    payload=tc.to_openai()
    assert payload['extra_content']['google']['thought_signature']=='firma-ficticia-opaca'
    assert json.loads(payload['function']['arguments'])=={}
    payload['extra_content']['google']['thought_signature']='cambio-payload'
    assert tc.extra_content['google']['thought_signature']=='firma-ficticia-opaca'
    assert 'firma-ficticia' not in repr(tc)

def test_sin_metadata_conserva_payload_legacy():
    tc=OpenAiLlm._parse(response()).tool_calls[0]
    assert tc.to_openai()=={'id':'tc1','type':'function','function':{'name':'barberia_catalog','arguments':'{}'}}

@pytest.mark.parametrize('extra',['no-es-un-objeto',42,False])
def test_metadata_malformada_no_se_interpreta_como_argumentos(extra):
    tc=OpenAiLlm._parse(response(extra)).tool_calls[0]
    assert 'extra_content' not in tc.to_openai()
    assert tc.arguments=={}

async def test_loop_envia_firma_original_y_runtime_solo_recibe_argumentos():
    tc=OpenAiLlm._parse(response({'google':{'thought_signature':'firma-ficticia'}})).tool_calls[0]
    llm=NS(complete=AsyncMock(side_effect=[LlmReply(None,[tc]),LlmReply('Respuesta')]))
    # Perfil legacy para aislar el loop de la entrega de usage; misma
    # serialización assistant para todos los perfiles y proveedores.
    ctx=NS(llm=llm,agenda_enabled=True,crm=NS())
    runtime=NS(_profile=BusinessProfile(),etapas=[],execute=AsyncMock(return_value={'ok':True}))
    messages=[{'role':'user','content':'Consulta sintética'}]
    result=await _tool_loop(ctx,messages,runtime)
    assert result=='Respuesta'
    runtime.execute.assert_awaited_once_with('barberia_catalog',{})
    sent=llm.complete.await_args_list[1].args[0]
    assistant=next(m for m in sent if m['role']=='assistant')
    assert assistant['tool_calls'][0]['extra_content']=={'google':{'thought_signature':'firma-ficticia'}}
    assert assistant['tool_calls'][0]['function']['arguments']=='{}'

def test_metadata_no_reemplaza_identidad_nombre_o_argumentos():
    tc=ToolCall('id-real','barberia_catalog',{},extra_content={'id':'otro','function':{'name':'barberia_execute'}})
    payload=tc.to_openai()
    assert payload['id']=='id-real' and payload['function']['name']=='barberia_catalog'
    assert json.loads(payload['function']['arguments'])=={}
