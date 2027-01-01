from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import pytest
from app.barberia import execute

@pytest.mark.parametrize('status',['rejected','superseded','expired'])
async def test_descartar_propuesta_ya_inactiva_solo_lee_su_estado(status):
    crm=NS(barberia_request=AsyncMock(return_value={'intents':[{'id':'propia','status':status}]}))
    runtime=NS(_ctx=NS(crm=crm,agenda_enabled=True),_crm_conv_id='qa',handoff_reason=None)
    result=await execute(runtime,'barberia_discard',{'intentId':'propia'})
    assert result['ok'] and result['alreadyDiscarded']
    assert runtime.barberia_reply=='Dale, tu turno queda como estaba.'
    crm.barberia_request.assert_awaited_once_with('GET','intents/propia','qa',None)

@pytest.mark.parametrize('status',['confirmed','consumed'])
async def test_descartar_no_revierte_una_confirmacion_o_ejecucion(status):
    crm=NS(barberia_request=AsyncMock(return_value={'intents':[{'id':'propia','status':status}]}))
    runtime=NS(_ctx=NS(crm=crm,agenda_enabled=True),_crm_conv_id='qa',handoff_reason=None)
    assert (await execute(runtime,'barberia_discard',{'intentId':'propia'}))['error']=='intent_already_confirmed'
    assert crm.barberia_request.await_count==1

async def test_descartar_ajena_no_es_un_exito_idempotente():
    crm=NS(barberia_request=AsyncMock(return_value={'intents':[]}))
    runtime=NS(_ctx=NS(crm=crm,agenda_enabled=True),_crm_conv_id='qa',handoff_reason=None)
    assert not (await execute(runtime,'barberia_discard',{'intentId':'ajena'}))['ok']
    assert crm.barberia_request.await_count==1

async def test_descartar_vigente_conserva_comando_y_autorizacion_backend():
    crm=NS(barberia_request=AsyncMock(side_effect=[{'intents':[{'id':'propia','status':'awaiting_confirmation'}]},{'intent':{'id':'propia','status':'rejected'}}]))
    runtime=NS(_ctx=NS(crm=crm,agenda_enabled=True),_crm_conv_id='qa',handoff_reason=None)
    assert (await execute(runtime,'barberia_discard',{'intentId':'propia'}))['ok']
    crm.barberia_request.assert_any_await('POST','intents','qa',{'action':'discard','intentId':'propia'})
