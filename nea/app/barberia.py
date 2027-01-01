"""Contrato barberia_agenda_v1: autoridad y titularidad siempre en Vocero."""
from __future__ import annotations
import json
import uuid
from typing import Any
from urllib.parse import quote
from datetime import datetime
from zoneinfo import ZoneInfo
from app.crm import CrmError, CrmUnreachable

# Parte 5 — Plan Medio (`barberia_menu_v1`): la IA consulta y, para reservar,
# pide al CRM el menú de dos mensajes con el enlace a la página de reservas.
# No agenda dentro del chat: eso es de Profesional (`barberia_agenda_v1`).
CONSULTA={"barberia_catalog","barberia_professionals","barberia_hours","barberia_clarify","barberia_say","handoff"}
MENU={"barberia_catalog","barberia_professionals","barberia_hours","barberia_menu","barberia_say","handoff"}

def schemas(enabled:bool=True,menu:bool=False) -> list[dict[str, Any]]:
    text={"type":"string","minLength":1,"maxLength":100}
    version={"type":"integer","minimum":1}
    definitions=[
      ("barberia_say","Contestar con tus palabras, como una persona del local: saludos, agradecimientos, charla corta o una pregunta para entender qué necesita. Prohibido escribir horarios, precios, fechas o decir que algo quedó reservado: eso sale solo de las otras herramientas.",{"text":{"type":"string","minLength":1,"maxLength":600}},["text"]),
      ("barberia_clarify","Pedir aclaración sin afirmar datos ni modificar agenda",{"reason":{"type":"string","enum":["time","service","professional","booking","date"]}},["reason"]),
      ("barberia_catalog","Consultar servicios y precios reales",{},[]),
      ("barberia_professionals","Consultar profesionales habilitados",{},[]),
      ("barberia_hours","Consultar horario habitual; fechas concretas requieren disponibilidad",{},[]),
      ("barberia_availability","Opciones reales. day=today/tomorrow usa reloj del backend. from y to son fechas YYYY-MM-DD, nunca horas. Para reprogramar consultar primero barberia_bookings y enviar bookingId junto con expectedVersion vigente. Para crear, enviar serviceId. Omitir professionalId significa cualquiera disponible. Aclarar AM/PM.",{"serviceId":text,"professionalId":text,"from":text,"to":text,"day":{"type":"string","enum":["today","tomorrow"]},"bookingId":text,"expectedVersion":version},[]),
      ("barberia_offer","Seleccionar opción exacta devuelta por disponibilidad y profesional autorizado; aún no reserva. Creación: enviar serviceId. Reprogramación: enviar bookingId y expectedVersion obtenidos por barberia_bookings; no omitir la versión ni convertir el cambio en reserva nueva.",{"serviceId":text,"professionalId":text,"startUtc":text,"bookingId":text,"expectedVersion":version},["professionalId","startUtc"]),
      ("barberia_bookings","Consultar reservas propias e identificadores y versiones vigentes antes de reprogramar o cancelar. Si hay varias pedir selección explícita.",{},[]),
      ("barberia_prepare","Preparar resumen y botón sin modificar agenda. create requiere offerToken. reschedule requiere offerToken, bookingId y expectedVersion vigente. cancel requiere bookingId y expectedVersion. Obtener identidad y versión exclusivamente de herramientas, nunca inventarlas.",{"purpose":{"type":"string","enum":["create","reschedule","cancel"]},"offerToken":{"type":"string"},"bookingId":text,"expectedVersion":version},["purpose"]),
      ("barberia_intents","Consultar confirmaciones verificadas de esta conversación",{},[]),
      ("barberia_execute","Ejecutar intención confirmada por canal; un sí del modelo no autoriza",{"intentId":text},["intentId"]),
      ("barberia_discard","Descartar propuesta sin modificar reserva",{"intentId":text},["intentId"]),
      ("barberia_menu","Mandar al cliente el enlace a la página de reservas y el menú (Mis reservas, Hablar con alguien). Usar al saludar por primera vez y siempre que quiera reservar, cambiar, cancelar o ver sus turnos: en el chat no se agenda.",{},[]),
      ("handoff","Solicitar una persona y detener herramientas",{"reason":{"type":"string","enum":["lead_request","error","outside_scope"]}},["reason"]),
    ]
    return [{"type":"function","function":{"name":n,"description":d,"parameters":{"type":"object","properties":p,"required":r,"additionalProperties":False}}} for n,d,p,r in definitions if (n in MENU if menu else n!="barberia_menu" and (enabled or n in CONSULTA))]

def money(value:str)->str:return "Gs. "+f"{int(value):,}".replace(",",".")

# 6B — Las fechas como las dice una persona del local: «mañana viernes a las
# 9:00», «el lunes 5 de enero a las 15:30». Sin zona horaria ni formato de
# sistema: el negocio y el cliente están en Asunción.
ZONA=ZoneInfo("America/Asuncion")
DIAS=["lunes","martes","miércoles","jueves","viernes","sábado","domingo"]
MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"]
def _local(value:str)->datetime:return datetime.fromisoformat(value.replace("Z","+00:00")).astimezone(ZONA)
def hora(value:str)->str:
    d=_local(value);return f"{d.hour}:{d.minute:02d}"
def dia(value:str,hoy:datetime|None=None)->str:
    d=_local(value).date();h=(hoy or datetime.now(ZONA)).astimezone(ZONA).date()
    if d==h:return "hoy"
    if (d-h).days==1:return f"mañana {DIAS[d.weekday()]}"
    return f"el {DIAS[d.weekday()]} {d.day} de {MESES[d.month-1]}"
def label(value:str,hoy:datetime|None=None)->str:return f"{dia(value,hoy)} a las {hora(value)}"
def _lista(items:list[str])->str:return items[0] if len(items)==1 else ", ".join(items[:-1])+" o "+items[-1]
def _y(items:list[str])->str:return items[0] if len(items)==1 else ", ".join(items[:-1])+" y "+items[-1]

def opciones_texto(options:list[dict[str,Any]],hoy:datetime|None=None)->str:
    """«Mañana viernes tengo con Kurepa a las 9:00, 9:15 o 9:30. ¿Cuál te queda mejor?»"""
    o=options[:3]
    if not o:return "Para ese día no me quedan horarios libres. ¿Querés que mire otro día?"
    dias={dia(x["startUtc"],hoy) for x in o}
    profes={", ".join(p["name"] for p in x["professionals"]) for x in o}
    if len(dias)==1 and len(profes)==1:
        d=next(iter(dias));quien=next(iter(profes))
        return f"{d[0].upper()+d[1:]} tengo{(' con '+quien) if quien else ''} a las {_lista([hora(x['startUtc']) for x in o])}. ¿Cuál te queda mejor?"
    lineas="\n".join(f"• {label(x['startUtc'],hoy)}"+(" con "+", ".join(p["name"] for p in x["professionals"]) if x["professionals"] else "") for x in o)
    return f"Tengo estos horarios:\n{lineas}\n¿Cuál te queda mejor?"

def servicios_texto(services:list[dict[str,Any]],menu:bool)->str:
    items=[s["name"]+" ("+money(s["priceAmount"])+")" for s in services]
    if not items:return "Ahora no tengo servicios para ofrecerte por acá. Ya le aviso a alguien del equipo."
    cola=" Si querés reservar, te paso el enlace." if menu else (" ¿Para qué día lo querés?" if len(items)==1 else " ¿Qué te querés hacer?")
    return ("Hacemos "+items[0]+"." if len(items)==1 else "Tenemos "+_y(items)+".")+cola

# 6B — Texto libre del modelo (saludos, dudas, preguntas): se manda tal cual
# solo si no afirma datos de agenda. Un horario, un precio, una fecha o un
# «te reservé» tienen que salir de una herramienta, nunca de la prosa.
import re as _re
_DATO=_re.compile(r"\d|gs\.?\s|₲|guaran|\b(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b|reserv[eéó]|confirm[eéó]|agend[eéó]|anot[eéó]|cancel[eéó]|cobr[eéó]|qued[oó] (reservad|confirmad|agendad|cancelad)",_re.I)
def texto_libre_seguro(text:str|None)->bool:
    t=(text or "").strip()
    return 0<len(t)<=600 and not _DATO.search(t)

def validate(name:str,args:dict[str,Any])->bool:
    s=next((x["function"]["parameters"] for x in schemas()+schemas(menu=True) if x["function"]["name"]==name),None)
    if not s or set(args)-set(s["properties"]) or any(k not in args for k in s["required"]):return False
    for k,v in args.items():
        p=s["properties"][k]
        if p["type"]=="string" and (not isinstance(v,str) or not v.strip() or len(v)>p.get("maxLength",200)):return False
        if p["type"]=="integer" and (type(v) is not int or v<1):return False
        if "enum" in p and v not in p["enum"]:return False
    return True

async def recuperar_ejecucion(runtime:Any,intent_id:str)->dict[str,Any]|None:
    """Solo lectura: la intención consumida y su reserva propia son la autoridad."""
    crm=runtime._ctx.crm;conv=runtime._crm_conv_id
    data=await crm.barberia_request('GET','intents/'+quote(intent_id,safe=''),conv)
    items=data.get('intents') or []
    if len(items)!=1 or items[0].get('id')!=intent_id:raise CrmError('invalid_intent_dto')
    intent=items[0]
    if intent.get('status')!='consumed':
        if intent.get('status')!='confirmed':raise CrmError('intent_not_confirmed')
        return None
    if not intent.get('bookingId'):raise CrmError('invalid_consumed_intent')
    data=await crm.barberia_request('GET','bookings/'+quote(intent['bookingId'],safe=''),conv)
    b=data.get('booking')
    if not isinstance(b,dict) or b.get('id')!=intent['bookingId']:raise CrmError('invalid_booking_dto')
    text=f"¡Listo! Tu {b['service']['name'].lower()} con {b['professional']['name']} quedó para {label(b['startUtc'])}."
    return {'booking':b,'confirmationText':text,'replayed':True}


def _descartada(intent:dict[str,Any])->str:
    return "Dale, ¿qué querés cambiar? ¿Otro día, otra hora u otro profesional?" if intent.get("purpose")=="create" else "Dale, tu turno queda como estaba."


async def execute(runtime:Any,name:str,args:dict[str,Any])->dict[str,Any]:
    if not validate(name,args):return {"ok":False,"error":"forbidden_tool_or_arguments"}
    menu=bool(getattr(getattr(runtime,"_profile",None),"barberia_menu",False))
    if (name in MENU)!=menu and name not in {"barberia_catalog","barberia_professionals","barberia_hours","barberia_say","handoff"}:return {"ok":False,"error":"forbidden_tool"}
    if getattr(runtime,"barberia_confirmation_event",False) and name not in {"barberia_intents","barberia_execute","barberia_discard","handoff"}:
        return {"ok":False,"error":"confirmation_event_requires_existing_intent","nextTool":"barberia_intents"}
    if name in {"barberia_availability","barberia_offer","barberia_prepare"}:
        target=getattr(runtime,"barberia_booking_target",None)
        if target and (name in {"barberia_availability","barberia_offer"} or args.get("purpose") in {"create","reschedule","cancel"}) and args.get("bookingId")!=target:
            return {"ok":False,"error":"booking_context_required","bookingId":target,"nextTool":"barberia_bookings","instruction":"El turno ya seleccionó esta reserva para un cambio. Conservar bookingId y consultar su versión vigente; no convertirlo en una creación."}
        if args.get("bookingId"):
            runtime.barberia_booking_target=args["bookingId"]
    if name in {"barberia_availability","barberia_offer","barberia_prepare"} and args.get("bookingId") and not args.get("expectedVersion"):
        return {"ok":False,"error":"booking_version_required","nextTool":"barberia_bookings","required":["bookingId","expectedVersion"],"instruction":"Consultar la versión vigente de la reserva propia. No omitir bookingId ni inventar la versión."}
    if name in {"barberia_availability","barberia_offer"} and not args.get("bookingId") and not args.get("serviceId"):
        return {"ok":False,"error":"service_required","nextTool":"barberia_catalog"}
    if name=="barberia_availability" and any(k in args and not __import__('re').fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}",args[k]) for k in ("from","to")):
        return {"ok":False,"error":"date_range_required","instruction":"from y to son fechas YYYY-MM-DD de días completos, nunca horas; o usar day=today/tomorrow sin from/to."}
    if not runtime._ctx.agenda_enabled and name not in CONSULTA|MENU:return {"ok":False,"error":"agenda_disabled"}
    if runtime.handoff_reason is not None:return {"ok":False,"error":"ai_paused"}
    try:
        if name=="barberia_say":
            # La prosa propia solo pasa si no afirma datos de agenda.
            seguro=texto_libre_seguro(args["text"])
            runtime.barberia_reply=args["text"].strip() if seguro else "Contame qué te querés hacer y para qué día, y te busco horario."
            return {"ok":True,"said":seguro}
        if name=="barberia_clarify":
            runtime.barberia_reply={"time":"¿Más o menos a qué hora te queda bien? ¿A la mañana o a la tarde?","service":"¿Qué te querés hacer?","professional":"¿Con quién preferís? Si te da igual, te busco el primero libre.","booking":"¿Cuál de tus turnos? Decime el día o la hora.","date":"¿Para qué día lo querés?"}[args["reason"]]
            return {"ok":True,"clarification":args["reason"]}
        if name=="handoff":
            runtime.handoff_reason=str(args["reason"]);runtime.barberia_reply="Dale, ya le aviso a alguien del equipo para que te escriba por acá."
            return {"ok":True,"handoff":"requested"}
        crm=runtime._ctx.crm;conv=runtime._crm_conv_id
        async def call(method:str,path:str,data:dict[str,Any]|None=None)->dict[str,Any]:return await crm.barberia_request(method,path,conv,data)
        if name in {"barberia_catalog","barberia_professionals","barberia_hours"}:
            result=await call("GET","catalog")
            if name=="barberia_hours":
                days=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"]
                fmt=lambda m:f"{m//60:02d}:{m%60:02d}"
                runtime.barberia_reply="Nuestro horario:\n"+"\n".join("• "+days[i]+": "+(", ".join(fmt(t["start"])+" a "+fmt(t["end"]) for t in spans) or "cerrado") for i,spans in enumerate(result["hours"]["shop"]))+("\nSi querés reservar, te paso el enlace." if menu else "\n¿Para qué día querés el turno?")
            elif name=="barberia_professionals":
                nombres=[p["name"] for p in result["professionals"]]
                if not nombres:runtime.barberia_reply="Ahora no tengo profesionales disponibles por acá. Ya le aviso a alguien del equipo."
                else:runtime.barberia_reply=("Atiende " if len(nombres)==1 else "Atienden ")+_y(nombres)+"."+(" Si querés reservar, te paso el enlace." if menu else (" ¿Para qué día querés el turno?" if len(nombres)==1 else " ¿Con quién preferís, o te da igual?"))
            else:runtime.barberia_reply=servicios_texto(result["services"],menu)
        elif name=="barberia_menu":
            result=await call("POST","menu")
            if result.get("sent") is not True:raise CrmError("invalid_menu_dto")
            # Los mensajes ya salieron por el CRM; esto queda solo en el historial.
            runtime.barberia_reply="(Te mandé el enlace para reservar y el menú.)";runtime.barberia_menu_sent=True
        elif name=="barberia_availability":
            result=await call("POST","availability",args)
            if not isinstance(result.get("options"),list):raise CrmError("invalid_availability_dto")
            options=result["options"]
            runtime.barberia_reply=opciones_texto(options)
        elif name=="barberia_offer":
            result=await call("POST","offers",args);runtime.barberia_reply="Ese horario está libre."
        elif name=="barberia_bookings":
            result=await call("GET","bookings");rows=result.get("bookings")
            if not isinstance(rows,list):raise CrmError("invalid_bookings_dto")
            if not rows:runtime.barberia_reply="No tenés turnos por delante. ¿Querés reservar uno?"
            elif len(rows)==1:b=rows[0];runtime.barberia_reply=f"Tenés {b['service']['name'].lower()} con {b['professional']['name']} {label(b['startUtc'])}. ¿Qué querés hacer con ese turno?"
            else:runtime.barberia_reply="Tenés estos turnos:\n"+"\n".join(f"• {b['service']['name']} con {b['professional']['name']}, {label(b['startUtc'])}" for b in rows)+"\n¿Cuál querés cambiar?"
        elif name=="barberia_prepare":
            if getattr(runtime,"barberia_mutated",False):return {"ok":False,"error":"one_mutation_per_turn"}
            dispatch=getattr(crm,"_barberia_dispatches",{}).get(conv,"")
            op=str(uuid.uuid5(uuid.NAMESPACE_URL,conv+":"+dispatch+":"+json.dumps(args,sort_keys=True,separators=(",",":"))))
            result=await call("POST","intents",{**args,"operationKey":op})
            # La propuesta con sus botones ya la mandó el CRM: no se repite.
            runtime.barberia_reply=result["summary"];runtime.barberia_proposal_sent=True
        elif name=="barberia_intents":
            result=await call("GET","intents");latest=(result.get("intents") or [{}])[0];runtime.barberia_reply="Esa propuesta ya no vale. ¿Querés que busquemos otro horario?" if latest.get("status") in {"rejected","superseded"} else "Para reservarlo tocá *Confirmar* en el mensaje de arriba."
        elif name=="barberia_discard":
            data=await call("GET","intents/"+quote(args["intentId"],safe=""));items=data.get("intents") or []
            if len(items)!=1 or items[0].get("id")!=args["intentId"]:raise CrmError("invalid_intent_dto")
            intent=items[0]
            if intent.get("status") in {"rejected","superseded","expired"}:
                runtime.barberia_reply=_descartada(intent)
                return {"ok":True,"intent":intent,"alreadyDiscarded":True}
            if intent.get("status") in {"confirmed","consumed"}:
                runtime.barberia_reply="Ese turno ya quedó confirmado. Si querés cambiarlo o cancelarlo, decime y lo vemos."
                return {"ok":False,"error":"intent_already_confirmed","nextTool":"barberia_intents"}
            result=await call("POST","intents",{"action":"discard",**args});runtime.barberia_reply=_descartada(intent)
        elif name=="barberia_execute":
            if getattr(runtime,"barberia_mutated",False):return {"ok":False,"error":"one_mutation_per_turn"}
            data=await call("GET","intents/"+quote(args["intentId"],safe=""));items=data.get("intents") or []
            if len(items)!=1 or items[0].get("status") not in {"confirmed","consumed"}:
                runtime.barberia_reply="Para reservarlo tocá *Confirmar* en el mensaje de arriba."
                return {"ok":False,"error":"confirmation_required"}
            intent=items[0];purpose=intent.get("purpose")
            if purpose not in {"create","reschedule","cancel"}:raise CrmError("invalid_intent_dto")
            path="bookings" if purpose=="create" else "bookings/"+quote(str(intent.get("bookingId")),safe="")+"/"+purpose
            runtime.barberia_intent_id=intent['id']
            # No repetir una escritura incierta antes de leer su resultado.
            if intent['status']=='consumed':
                result=await recuperar_ejecucion(runtime,intent['id'])
                if result is None:raise CrmError('intent_state_changed')
            else:
                try:result=await call("POST",path,{"intentId":intent["id"]})
                except CrmUnreachable:
                    result=await recuperar_ejecucion(runtime,intent['id'])
                    if result is None:
                        # El mismo intentId conserva la idempotencia aunque el
                        # primer comando termine después de esta lectura.
                        result=await call("POST",path,{"intentId":intent["id"]})
            if not isinstance(result.get("booking"),dict) or not isinstance(result.get("confirmationText"),str):raise CrmError("invalid_booking_dto")
            runtime.barberia_reply=result["confirmationText"];runtime.barberia_mutated=True
        else:return {"ok":False,"error":"forbidden_tool"}
        return {"ok":True,**result}
    except (ValueError,KeyError,TypeError):
        runtime.barberia_reply="Perdón, no te entendí bien. ¿Me decís de nuevo qué te querés hacer y para qué día?"
        return {"ok":False,"error":"invalid_arguments_or_dto"}
    except CrmError as e:
        code=getattr(e,"code","crm_unavailable")
        runtime.barberia_reply={"slot_taken":"Uy, ese horario se acaba de ocupar. ¿Te busco otro?","offer_expired":"Pasó un rato y ese horario se liberó. ¿Te lo busco de nuevo?","version_conflict":"Tu turno cambió mientras tanto. ¿Lo vemos de nuevo?","confirmation_required":"Para reservarlo tocá *Confirmar* en el mensaje de arriba.","ai_paused":"Ya te está atendiendo una persona del equipo."}.get(code,"Perdón, no pude completar eso. ¿Probamos de nuevo o preferís que te escriba alguien del equipo?")
        if code in {"slot_taken","offer_expired"} and name=="barberia_execute" and "intent" in locals():
            selection=intent.get("selection") or {}
            if selection.get("serviceId") and selection.get("startUtc"):
                try:
                    day=datetime.fromisoformat(selection["startUtc"].replace("Z","+00:00")).astimezone(ZoneInfo("America/Asuncion")).date().isoformat()
                    query={"serviceId":selection["serviceId"],"from":day,"to":day}
                    if selection.get("professionalId"):query["professionalId"]=selection["professionalId"]
                    if intent["purpose"]=="reschedule":
                        own=await call("GET","bookings/"+quote(str(intent["bookingId"]),safe=""))
                        query.update(bookingId=own["booking"]["id"],expectedVersion=own["booking"]["version"])
                    fresh=await call("POST","availability",query)
                    alternatives=fresh.get("options") or []
                    runtime.barberia_reply="Uy, ese horario se acaba de ocupar y no quedó reservado. "+(opciones_texto(alternatives) if alternatives else "Ese día ya no me quedan horarios. ¿Querés que mire otro día?")
                    return {"ok":False,"error":code,"alternatives":alternatives,"range":fresh.get("range")}
                except CrmError:
                    runtime.barberia_reply="Uy, ese horario se acaba de ocupar y no quedó reservado. ¿Te busco otro día?"
        if isinstance(e,CrmUnreachable) or code in {"unverified_identity","simulation_unavailable","forbidden"}:runtime.handoff_reason="error"
        return {"ok":False,"error":code}