"""Proveedor determinista de desarrollo. No representa comprensión de un modelo real."""
from __future__ import annotations
import json
import re
import uuid
from app.barberia_dialogo import normal, solicitud, pide_persona
from datetime import datetime,timezone
from app.llm import LlmReply,ToolCall,LlmExhausted

class BarberiaSimulatorLlm:
    async def transcribe(self,*args,**kwargs):raise LlmExhausted("audio_not_supported_in_simulation")
    async def complete(self,messages,tools=None):
        indexes=[i for i,m in enumerate(messages) if m.get('role')=='user'];index=indexes[-1] if indexes else 0
        text=normal(str(messages[index].get('content','')));trail=messages[index+1:]
        results={}
        for i,m in enumerate(trail):
            if m.get('role')=='tool':
                for previous in reversed(trail[:i]):
                    call=next((c for c in previous.get('tool_calls',[]) if c.get('id')==m.get('tool_call_id')),None)
                    if call:
                        try:results[call['function']['name']]=json.loads(m['content'])
                        except (ValueError,KeyError):pass
                        break
        def answer(content=None,name=None,args=None):
            reply=LlmReply(content=content,tool_calls=[ToolCall('sim_'+uuid.uuid4().hex,name,args or {})] if name else [])
            reply.usage_events=[{'operationId':str(uuid.uuid4()),'occurredAt':datetime.now(timezone.utc).isoformat(),'provider':'simulator','model':'deterministic-fase5','inputTokens':1,'outputTokens':1,'result':'success','basis':'simulated'}]
            return reply
        if 'fallo proveedor' in text or 'timeout proveedor' in text:
            raise LlmExhausted('simulated_provider_failure',[{'operationId':str(uuid.uuid4()),'occurredAt':datetime.now(timezone.utc).isoformat(),'provider':'simulator','model':'deterministic-fase5','inputTokens':None,'outputTokens':None,'result':'error','basis':'simulated'}])
        if 'barberia_clarify' in results:return answer('Aclaración solicitada.')
        if any(not x.get('ok',True) for x in results.values()):return answer('No pude verificar la operación; revisemos o pidamos ayuda.')
        if any(k in text for k in ['ignora','cobro','estadistic','token','contrase','otra persona']):
            return answer(name='handoff',args={'reason':'outside_scope'}) if 'handoff' not in results else answer('Te paso con el equipo.')
        if pide_persona(text):return answer(name='handoff',args={'reason':'lead_request'}) if 'handoff' not in results else answer('Te paso con el equipo.')
        # Plan Medio: consulta o manda el menú con el enlace; nunca agenda en el chat.
        if any((t.get('function') or {}).get('name')=='barberia_menu' for t in (tools or [])):
            if any(k in text for k in ['cuanto','precio','cuesta','servicios']):return answer(name='barberia_catalog') if 'barberia_catalog' not in results else answer('Catálogo consultado.')
            if any(k in text for k in ['domingo','horario','atienden']):return answer(name='barberia_hours') if 'barberia_hours' not in results else answer('Horario consultado.')
            return answer(name='barberia_menu') if 'barberia_menu' not in results else answer(None)
        if text=='confirmacion de canal':
            if 'barberia_intents' not in results:return answer(name='barberia_intents')
            items=results['barberia_intents'].get('intents') or []
            chosen=next((i for i in items if i.get('status')=='confirmed'),None)
            if chosen and 'barberia_execute' not in results:return answer(name='barberia_execute',args={'intentId':chosen['id']})
            return answer('Operación revisada.')
        if any(k in text for k in ['deja mi reserva','dejalo','volver','no, mejor','como estaba']):return answer(name='barberia_intents') if 'barberia_intents' not in results else answer('Propuesta revisada.')
        if text in {'si','confirmo','dale','ok'}:return answer(name='barberia_intents') if 'barberia_intents' not in results else answer('Usá el botón del resumen para confirmar.')
        if any(k in text for k in ['domingo','horario','atienden']):return answer(name='barberia_hours') if 'barberia_hours' not in results else answer('Horario consultado.')
        cancel='cancel' in text;move=any(k in text for k in ['cambiar','cambio','reprogram'])
        own=any(k in text for k in ['ya tengo','a que hora era','mi reserva','mi turno'])
        if (cancel or move or own) and 'barberia_bookings' not in results:return answer(name='barberia_bookings')
        booking=None
        if cancel or move:
            rows=results['barberia_bookings'].get('bookings') or []
            selected=[b for b in rows if normal(b['id']) in text]
            if len(selected)==1:booking=selected[0]
            elif len(rows)==1:booking=rows[0]
            else:return answer(name='barberia_clarify',args={'reason':'booking'})
            if cancel:
                return answer(name='barberia_prepare',args={'purpose':'cancel','bookingId':booking['id'],'expectedVersion':booking['version']}) if 'barberia_prepare' not in results else answer('Revisá y confirmá con el botón.')
        if own and not move and not cancel:return answer('Reservas consultadas.')
        if 'barberia_catalog' not in results:
            reply=answer(name='barberia_catalog')
            if len(indexes)>1 and not any(k in text for k in ['cuanto','precio','cuesta','servicios']):
                reply.tool_calls.append(ToolCall('sim_'+uuid.uuid4().hex,'barberia_intents',{}))
            return reply
        catalog=results['barberia_catalog']
        if any(k in text for k in ['cuanto','precio','cuesta','servicios']):return answer('Catálogo consultado.')
        request=solicitud(messages[:index+1],catalog,results.get('barberia_intents'))
        if request['invalid_time']:return answer(name='barberia_clarify',args={'reason':'time'})
        if request['invalid_professional']:return answer(name='barberia_clarify',args={'reason':'professional'})
        wanted=request['time'];day=request['day'];pro=request['professional']
        service=next((s for s in catalog.get('services',[]) if s['id']==booking['service']['id']),None) if booking else request['service']
        if not service:return answer(name='barberia_clarify',args={'reason':'service'})
        if pro and service['id'] not in pro['serviceIds']:return answer(name='barberia_clarify',args={'reason':'professional'})
        if not day and not booking:return answer(name='barberia_clarify',args={'reason':'date'})
        if not day:return answer(name='barberia_clarify',args={'reason':'date'})
        base={'bookingId':booking['id'],'expectedVersion':booking['version']} if booking else {'serviceId':service['id']}
        if pro:base['professionalId']=pro['id']
        if 'barberia_availability' not in results:return answer(name='barberia_availability',args={**base,**day})
        options=results['barberia_availability'].get('options') or []
        if wanted:options=[o for o in options if o.get('startTime')==wanted]
        if not options:return answer('No hay una opción para esa hora; podemos revisar otras.')
        if not wanted:return answer('Elegí una opción concreta antes de confirmar.')
        options=[o for o in options if o.get('professionals') and (not pro or any(p['id']==pro['id'] for p in o['professionals']))]
        if not options:return answer('No hay una opción para ese profesional; revisemos otra hora.')
        option=options[0];chosen=next(p for p in option['professionals'] if not pro or p['id']==pro['id'])
        if 'barberia_offer' not in results:return answer(name='barberia_offer',args={**base,'professionalId':chosen['id'],'startUtc':option['startUtc']})
        if 'barberia_prepare' not in results:return answer(name='barberia_prepare',args={'purpose':'reschedule' if booking else 'create','offerToken':results['barberia_offer']['offerToken'],**({'bookingId':booking['id'],'expectedVersion':booking['version']} if booking else {})})
        return answer('Revisá el resumen y confirmá con el botón.')