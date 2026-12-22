import {checkRateLimit} from "@/lib/rate-limit";
import {ZodError} from "zod";
import {apiError,withAuth} from "@/lib/api";
import {puede} from "@/lib/auth/permisos";
import {contextoAlcance,recortarAgenda} from "./alcance-http";
import {rangoReservas,consultaReserva,ofertaInput,crearReservaInput,moverReservaInput,accionReservaInput,finalizarReservaInput,bloqueoInput,clienteInput,activacionInput} from "@/lib/barberia-reservas";
import {CatalogoError} from "@/lib/barberia-error";
import {catalogoEnabled} from "./http";
import {crearReserva,crearOferta,moverReserva,accionReserva,disponibilidadReserva,activarAgenda,verificarAlcance} from "./reservas";
import {crearBloqueo,retirarBloqueo,ConflictoBloqueo} from "./bloqueos";
import {clientesAgenda,crearClienteAgenda,listarReservas,detalleReserva} from "./reservas-queries";
export type RutaReserva="bookings"|"detail"|"history"|"reschedule"|"cancel"|"attendance"|"complete"|"no-show"|"offers"|"availability"|"blocks"|"remove-block"|"clients"|"activate";
export function reservasHandler(route:RutaReserva,id?:string) {
 return async(req:Request):Promise<Response>=>{
  if(!catalogoEnabled())return new Response(null,{status:404});
  return withAuth(async(actor)=>{
   // Parte 3 — todo el equipo opera la agenda; cada quien en su alcance (ver alcance-http.ts y reservas.ts).
   if(!puede(actor.role,"agenda.operar"))return apiError(403,"forbidden","Tu rol no tiene acceso a la agenda");
   const origin=req.headers.get("origin");if(req.method!=="GET"&&origin&&origin!==new URL(process.env.APP_BASE_URL||req.url).origin)return apiError(403,"forbidden","Origen de solicitud no permitido");
   if(req.method!=="GET"&&!checkRateLimit("barberia:"+actor.organizationId+":"+actor.userId,{windowMs:60000,max:120}).allowed)return apiError(429,"rate_limited","Demasiadas operaciones. Espera un minuto y conserva la clave para reintentar.");
   let body:unknown;
   try{
    if(req.method==="GET"){
     const url=new URL(req.url);
     if(route==="bookings"){
      const ctx=await contextoAlcance(actor),rango=rangoReservas.parse(Object.fromEntries(url.searchParams));
      // Un profesional sin «ver a los demás» pide solo lo suyo (sin perfil: nada).
      const pedido=ctx.alcance.tipo==="profesional"&&!ctx.verOtros?{...rango,professionalId:ctx.alcance.professionalId??"sin_perfil"}:rango;
      return Response.json(recortarAgenda(await listarReservas(actor.organizationId,pedido),ctx));
     }
     if(route==="clients"){const q=url.searchParams.get("q")??"";if(q.length>120)return apiError(422,"invalid_query","Busca hasta 120 caracteres");return Response.json(await clientesAgenda(actor.organizationId,q,puede(actor.role,"clientes.todos")?"completo":"profesional"));}
     if(!id||id.length>100)return apiError(404,"not_found","Turno no encontrado");const detail=await detalleReserva(actor.organizationId,id);verificarAlcance(actor,detail.booking.professionalId);return Response.json(route==="history"?{history:detail.history}:detail);
    }
    // El permiso va antes que la validación: un rol sin permiso recibe 403 mande lo que mande.
    if((route==="blocks"||route==="remove-block")&&!puede(actor.role,"agenda.bloquear"))return apiError(403,"forbidden","Tu rol no puede bloquear horarios");
    if(route==="activate"&&!puede(actor.role,"config"))return apiError(403,"forbidden","Tu rol no puede activar la agenda");
    try{body=await req.json();}catch{return apiError(422,"invalid_body","Envía JSON válido");}
    if(id&&id.length>100)return apiError(404,"not_found","Referencia no encontrada");
    if(route==="availability")return Response.json(await disponibilidadReserva(actor,consultaReserva.parse(body)));
    if(route==="offers")return Response.json(await crearOferta(actor,ofertaInput.parse(body)),{status:201});
    if(route==="activate")return Response.json({policy:await activarAgenda(actor,activacionInput.parse(body).expectedRevision)});
    if(route==="clients")return Response.json(await crearClienteAgenda(actor.organizationId,clienteInput.parse(body)),{status:201});
    if(route==="bookings")return Response.json(await crearReserva(actor,crearReservaInput.parse(body)),{status:201});
    if(route==="blocks")return Response.json(await crearBloqueo(actor,bloqueoInput.parse(body)),{status:201});
    if(route==="remove-block")return Response.json(await retirarBloqueo(actor,id!,accionReservaInput.parse(body)));
    if(route==="reschedule")return Response.json(await moverReserva(actor,id!,moverReservaInput.parse(body)));
    if(route==="complete")return Response.json(await accionReserva(actor,id!,"complete",finalizarReservaInput.parse(body)));
    if(route==="cancel"||route==="attendance"||route==="no-show")return Response.json(await accionReserva(actor,id!,route,accionReservaInput.parse(body)));
    return apiError(405,"method_not_allowed","Operación no admitida");
   }catch(e){
    if(e instanceof ZodError)return apiError(422,"invalid_body",e.issues.map(i=>i.message).join("; "));
    if(e instanceof CatalogoError){
     let alternatives:unknown;let alternativesFailed=false;
     if(["slot_taken","offer_changed","offer_expired"].includes(e.code)&&body&&typeof body==="object"&&("offerToken" in body||"startUtc" in body)){
      try{
       // Releer la oferta sin exponer su token, después del rollback.
       const {getDb,schema}=await import("@/lib/db"),{scoped}=await import("@/lib/db/tenant"),{eq}=await import("drizzle-orm"),{hash}=await import("./reservas"),{diaLocal}=await import("./disponibilidad");
       const o=schema.barberSlotOffer;const [offer]="offerToken" in body?await getDb().select().from(o).where(scoped(o.organizationId,actor.organizationId,eq(o.tokenHash,hash(String(body.offerToken))),eq(o.actorId,actor.userId))):[];
       if(offer){const day=diaLocal(offer.startUtc,"America/Asuncion");const current=offer.bookingId?(await detalleReserva(actor.organizationId,offer.bookingId)).booking:null;alternatives=await disponibilidadReserva(actor,{serviceId:offer.serviceId,from:day,to:day,...(current?{bookingId:current.id,expectedVersion:current.version}:{})});}
       else if("startUtc" in body){const input=ofertaInput.parse(body),day=diaLocal(new Date(input.startUtc),"America/Asuncion");alternatives=await disponibilidadReserva(actor,{...input,from:day,to:day});}
      }catch{alternativesFailed=true;}
     }
     return Response.json({error:{code:e.code,message:e.message},...(e instanceof ConflictoBloqueo?{conflicts:e.conflicts}:{}),...(alternatives?{alternatives}:{}),...(alternativesFailed?{alternativesFailed:true}:{})},{status:e.status});
    }throw e;
   }
  })();
 };
}
