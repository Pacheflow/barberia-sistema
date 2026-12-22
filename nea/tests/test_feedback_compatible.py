import json
import pytest
from app.llm import LlmReply,ToolCall,LlmExhausted
from tests.conftest import FakeLLM,mock_crm_basics,despachar

@pytest.mark.parametrize('with_tool',[False,True])
async def test_correccion_no_termina_en_model_turn_y_no_publica_texto_descartado(ctx,client,respx_mock,with_tool):
    routes=mock_crm_basics(respx_mock)
    class ProviderCompatible(FakeLLM):
        async def complete(self,messages,tools=None):
            dialogue=[m for m in messages if m['role'] not in {'system','developer'}]
            if dialogue[-1]['role']=='assistant':raise LlmExhausted('Requests ending with a model turn are not supported.')
            return await super().complete(messages,tools)
    llm=ProviderCompatible()
    llm.replies=([LlmReply(None,[ToolCall('t','update_ficha',{'rubro':'barberia'})])] if with_tool else [])+[LlmReply('(nota interna descartada)'),LlmReply('Puedo ayudarte con los datos verificados.')]
    ctx.llm=llm
    await despachar(client,ctx,text='Consulta del cliente real del canal',esperar=True)
    assert routes['handoff'].call_count==0
    assert [json.loads(c.request.content)['text'] for c in routes['messages'].calls]==['Puedo ayudarte con los datos verificados.']
    messages=llm.calls[-1]['messages']
    assert messages[-1]['role']=='user' and 'NO se le envió' in messages[-1]['content']
    assert any(m['role']=='user' and m['content']=='Consulta del cliente real del canal' for m in messages)
    assert any(m['role']=='system' for m in messages)
