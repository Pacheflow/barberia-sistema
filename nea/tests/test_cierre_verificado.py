from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import pytest
from app.turn import _tool_loop
from app.llm import LlmReply,ToolCall
from app.profile import BusinessProfile

@pytest.mark.parametrize('tool',['barberia_prepare','barberia_execute','barberia_discard','barberia_clarify','handoff'])
async def test_resultado_terminal_verificado_no_vuelve_al_proveedor(tool):
    llm=NS(complete=AsyncMock(side_effect=[LlmReply(None,[ToolCall('t',tool,{})]),RuntimeError('No debe consultarse después del resultado verificado')]))
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply=None)
    async def execute(name,args):runtime.barberia_reply='Texto autorizado actual';return {'ok':True}
    runtime.execute=execute
    ctx=NS(llm=llm,agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    assert await _tool_loop(ctx,[{'role':'user','content':'Consulta del canal'}],runtime)=='Texto autorizado actual'
    assert llm.complete.await_count==1 and runtime.barberia_terminal_reply

async def test_error_de_confirmacion_no_se_convierte_en_exito_terminal():
    llm=NS(complete=AsyncMock(side_effect=[LlmReply(None,[ToolCall('t','barberia_execute',{})]),LlmReply('Necesitás confirmar primero')]))
    runtime=NS(_profile=BusinessProfile(barberia=True),_crm_conv_id='qa',barberia_reply='Necesitás confirmar primero',execute=AsyncMock(return_value={'ok':False,'error':'confirmation_required'}))
    ctx=NS(llm=llm,agenda_enabled=True,store=NS(pending_barber_usage=AsyncMock(return_value=[])))
    await _tool_loop(ctx,[{'role':'user','content':'Intento sin botón'}],runtime)
    assert llm.complete.await_count==2 and not getattr(runtime,'barberia_terminal_reply',False)
