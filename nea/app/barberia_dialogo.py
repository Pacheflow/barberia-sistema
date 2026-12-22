"""Reglas de diálogo sin autoridad para escribir agenda ni elegir disponibilidad."""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime
from zoneinfo import ZoneInfo


def normal(text: str) -> str:
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower())
                   if unicodedata.category(c) != 'Mn')


def pide_persona(text: str) -> bool:
    """Pedidos explícitos, no menciones, preguntas de identidad ni negaciones."""
    clauses = re.split(r'[.!?;\n]|\bpero\b', normal(text))
    role = r'(?:una?\s+|el\s+|la\s+)?(?:persona|humano|humana|asesor|asesora|agente|operador|operadora|encargado|encargada|recepcionista|barbero|alguien)(?:\b)'
    for clause in clauses:
        if re.search(r'\bno\s+quiero\b.{0,20}\b(?:bot|robot|ia)\b', clause):
            return True
        if re.search(r'\bno\s+(?:quiero|necesito|deseo|prefiero|me pases|me comuniques|hablar)', clause):
            continue
        if re.search(r'\b(?:quiero|quisiera|necesito|deseo|prefiero|puedo|podria|puedes|podes)\b.{0,45}\b(?:hablar|comunicarme|contactar)\s+(?:directamente\s+)?con\s+' + role, clause) or re.search(r'\b(?:quiero|quisiera|necesito|deseo|prefiero)\b.{0,30}\b(?:atienda|atendido\s+por|atendida\s+por)\s+' + role,clause):
            return True
        if re.search(r'\b(?:pasame|pasas|pasenme|pasarme|comunicame|derivame|contactame|transferime)\b.{0,20}' + role, clause):
            return True
        if re.search(r'\b(?:quiero|necesito|prefiero|solicito)\s+' + role, clause):
            return True
        if re.search(r'\b(?:quiero|necesito|prefiero|solicito)\b.{0,20}\batencion\s+humana\b', clause):
            return True
    return False


def solicitud(messages: list[dict], catalog: dict, intents: dict | None = None) -> dict:
    """Extrae selecciones explícitas parciales para el proveedor de QA.

    La memoria procede del hilo de ESTA conversación. Nunca toma el profesional
    asignado en un resumen como preferencia. Una intención pendiente solo ancla
    fecha/hora ya resueltas por el backend, incluso al cruzar medianoche.
    No devuelve ofertas ni autorizaciones; todo se consulta otra vez en Vocero.
    """
    state = {'service': None, 'professional': None, 'day': None, 'time': None,
             'invalid_time': False, 'invalid_professional': False}
    last_field = {}
    users = [i for i,m in enumerate(messages) if m.get('role') == 'user']
    latest = users[-1] if users else -1
    for i, m in enumerate(messages):
        content = m.get('content')
        if not isinstance(content,str): continue
        text = normal(content)
        # Son mensajes de resultado autoritativo, no instrucciones del cliente.
        if m.get('role') == 'assistant' and re.match(r'(?:reserva confirmada|cambio guardado|cancelacion guardada|operacion original recuperada)\.',text):
            state.update(service=None,professional=None,day=None,time=None,
                         invalid_time=False,invalid_professional=False)
            last_field.clear()
        if m.get('role') != 'user': continue
        services = [s for s in catalog.get('services',[]) if re.search(r'(?<!\w)'+re.escape(normal(s['name']))+r'(?!\w)',text)]
        # Corte y barba contiene Corte y Barba: gana el nombre completo, no un
        # primer resultado arbitrario. Dos servicios independientes requieren aclarar.
        services = [s for s in services if not any(s['id'] != other['id'] and normal(s['name']) in normal(other['name']) for other in services)]
        if len(services)==1:
            state['service']=services[0]; last_field['service']=i
        elif len(services)>1 or re.search(r'\bquiero\s+(?:un|una)\s+(?!turno\b)',text):
            state['service']=None; last_field['service']=i
        date = re.search(r'\b\d{4}-\d{2}-\d{2}\b',text)
        if date:
            state['day']={'from':date.group(),'to':date.group()};last_field['day']=i
        elif re.search(r'\b(?:hoy|manana)\b',text):
            state['day']={'day':'tomorrow' if re.search(r'\bmanana\b',text) else 'today'};last_field['day']=i
        time = re.search(r'(?:a las?\s*|para las?\s*)(\d{1,2})(?::(\d{2}))?',text)
        if time:
            h=int(time.group(1)); minute=int(time.group(2) or '00')
            ambiguous=0<h<8 and not (len(time.group(1))==2 and time.group(1).startswith('0')) and not re.search(r'\btarde\b|\bpm\b|\bam\b|manana temprano',text)
            if h<12 and re.search(r'\btarde\b|\bpm\b',text): h+=12
            state['invalid_time']=ambiguous or h>23 or minute>59
            state['time']=None if state['invalid_time'] else f'{h:02d}:{minute:02d}'
            last_field['time']=i
        any_pro=bool(re.search(r'\b(?:cualquiera|sin preferencia|me da igual)\b',text))
        named=[p for p in catalog.get('professionals',[]) if re.search(r'(?<!\w)'+re.escape(normal(p['name']))+r'(?!\w)',text)]
        if any_pro and not re.search(r'\bno\s+(?:quiero\s+)?cualquiera\b',text):
            state['professional']=None;state['invalid_professional']=False;last_field['professional']=i
        elif len(named)==1:
            state['professional']=named[0];state['invalid_professional']=False;last_field['professional']=i
        elif re.search(r'\bcon\s+\w+',text):
            state['invalid_professional']=True
    latest_intents=(intents or {}).get('intents') or []
    prior=latest_intents[0] if latest_intents and latest_intents[0].get('status') in {'awaiting_confirmation','confirmed','pending_delivery','superseded'} else None
    if prior:
        # El profesional asignado no demuestra la preferencia de un hilo truncado.
        # Si no podemos recuperar esa elección, pedirla en vez de asumir cualquiera.
        if 'professional' not in last_field:
            state['invalid_professional']=True
        selection=prior.get('selection') or {}
        if selection.get('startUtc'):
            try:
                start=datetime.fromisoformat(selection['startUtc'].replace('Z','+00:00')).astimezone(ZoneInfo('America/Asuncion'))
                if last_field.get('day',-1)<latest:state['day']={'from':str(start.date()),'to':str(start.date())}
                if last_field.get('time',-1)<latest:
                    state['time']=start.strftime('%H:%M');state['invalid_time']=False
            except (ValueError,TypeError):pass
        if last_field.get('service',-1)<latest and selection.get('serviceId') and (state['service'] is not None or 'service' not in last_field):
            state['service']=next((s for s in catalog.get('services',[]) if s['id']==selection['serviceId']),None)
    return state
