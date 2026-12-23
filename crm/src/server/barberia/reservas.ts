import {createHash,randomBytes} from "node:crypto";
import {eq,inArray,sql} from "drizzle-orm";
import {getDb,schema} from "@/lib/db";
import {scoped} from "@/lib/db/tenant";
import {newId} from "@/lib/db/ids";
import {puede,alcanceDe,dentroDelAlcance,type Capacidad} from "@/lib/auth/permisos";
import type {SessionContext} from "@/lib/auth/session";
import type {z} from "zod";
import {accionReservaInput,crearReservaInput,finalizarReservaInput,moverReservaInput,ofertaInput,consultaReserva,jsonCanonico,type TerminosOferta} from "@/lib/barberia-reservas";
import {CatalogoError} from "@/lib/barberia-error";
import {datosMotorTx,leerHorariosTx,type Tx} from "./horarios";
import {calcularDisponibilidad,diaLocal,instante,siguienteDia} from "./disponibilidad";
import {publish} from "@/server/events/bus";
export type Reserva=typeof schema.booking.$inferSelect;
const capacidadCanal=Symbol("barberia-canal-verificado");
/** Por dónde entra un cliente sin cuenta: Nea en WhatsApp o la página pública de reservas (Parte 5). */
export type Canal="whatsapp_ai"|"web"|"confirmacion";
export type Actor=SessionContext & {readonly [capacidadCanal]?:Canal};
export function actorDelCanal(organizationId:string,conversationId:string):Actor{return{organizationId,userId:"nea:"+conversationId,role:"agent",[capacidadCanal]:"whatsapp_ai"};}
/**
 * Parte 5 — El cliente en la página de reservas. `visitante` es la llave del
 * navegador: ata ofertas y recibos de idempotencia a quien los pidió. Sin rol
 * del equipo: solo crea, mueve y cancela, y siempre con guardia.
 */
export function actorWeb(organizationId:string,visitante:string):Actor{return{organizationId,userId:"web:"+visitante,role:"cliente_web",[capacidadCanal]:"web"};}
/**
 * Parte 5 — El cliente que toca «Confirmo» en el pedido de confirmación por
 * WhatsApp. Solo marca la asistencia de su turno, y siempre con guardia.
 */
export function actorConfirmacion(organizationId:string,contactId:string):Actor{return{organizationId,userId:"whatsapp:"+contactId,role:"cliente_whatsapp",[capacidadCanal]:"confirmacion"};}
export function esActorCanal(actor:Actor){return actor[capacidadCanal]!==undefined;}
export function canalDe(actor:Actor):Canal|undefined{return actor[capacidadCanal];}
export type GuardiaComando={before:(tx:Tx)=>Promise<void>;after:(tx:Tx,result:{ids:string[]})=>Promise<void>};
export const hash=(text:string)=>createHash("sha256").update(text).digest("hex");
/**
 * Parte 3 — Operar la agenda es de todo el equipo (`agenda.operar`); cada
 * quien dentro de su alcance (`verificarAlcance`). Activar la agenda pide
 * `config`. El canal (Nea) entra solo donde se permite explícitamente.
 */
export async function lockNegocio(tx:Tx,actor:Actor,allowChannel=false,capacidad:Capacidad="agenda.operar") {
 if(!puede(actor.role,capacidad)&&!(allowChannel&&esActorCanal(actor)))throw new CatalogoError(403,"forbidden","Tu rol no tiene permiso para esta operación de la agenda");
 const [org]=await tx.select().from(schema.organization).where(scoped(schema.organization.id,actor.organizationId)).for("update");
 if(!org)throw new CatalogoError(404,"not_found","Negocio no encontrado");
}
export async function reservaTx(tx:Tx,org:string,id:string,lock=false) {
 const b=schema.booking,q=tx.select().from(b).where(scoped(b.organizationId,org,eq(b.id,id),eq(b.agendaVersion,2),eq(b.isTest,false))).limit(1);
 const [row]=await(lock?q.for("update"):q);if(!row)throw new CatalogoError(404,"not_found","Turno no encontrado");return row;
}
/**
 * Parte 3 — Un profesional solo actúa sobre sus turnos. Fuera de su alcance
 * el turno «no existe» (404): no se confirma que exista.
 */
export function verificarAlcance(actor:Actor,professionalId:string|null|undefined) {
 if(esActorCanal(actor)||["system","agent"].includes(actor.role))return;
 if(!dentroDelAlcance(alcanceDe(actor),professionalId))throw new CatalogoError(404,"not_found","Turno no encontrado");
}
/** El turno, verificado contra el alcance de quien actúa. */
export async function reservaDe(tx:Tx,actor:Actor,id:string,lock=false) {const row=await reservaTx(tx,actor.organizationId,id,lock);verificarAlcance(actor,row.professionalId);return row;}
/**
 * Parte 3 — Consultas y ofertas de un profesional: siempre con su propio
 * perfil. Pedir otro es 404; sin perfil vinculado no puede reservar.
 */
export function conAlcance<T extends {professionalId?:string}>(actor:Actor,input:T):T {
 if(esActorCanal(actor))return input;
 const a=alcanceDe(actor);if(a.tipo==="negocio")return input;
 if(!a.professionalId)throw new CatalogoError(403,"no_professional","Tu cuenta no está vinculada a un perfil de profesional");
 if(input.professionalId&&input.professionalId!==a.professionalId)throw new CatalogoError(404,"not_found","Profesional no encontrado");
 return{...input,professionalId:a.professionalId};
}
export function versionActual(b:Reserva,version:number) {if(b.version!==version)throw new CatalogoError(409,"version_conflict","Otra persona cambió este turno. Actualiza el detalle antes de continuar.");}
export async function evento(tx:Tx,actor:Actor,action:string,before:Reserva|null,after:Reserva,reason="") {
 await tx.insert(schema.barberBookingEvent).values({id:newId("bookingEvent"),organizationId:actor.organizationId,bookingId:after.id,version:after.version,action,actorId:actor.userId,actorRole:actor.role,reason:reason||null,before,after});
}
export function errorSql(e:unknown):{code?:string;constraint?:string} {let v=e as {code?:string;constraint_name?:string;cause?:unknown};for(let i=0;i<4&&v;i++){if(v.code)return{code:v.code,constraint:v.constraint_name};v=v.cause as typeof v;}return{};}
export async function comando(actor:Actor,type:string,key:string,payload:unknown,fn:(tx:Tx)=>Promise<{ids:string[];groupId?:string;changed:boolean}>,guard?:GuardiaComando) {
 if(esActorCanal(actor)&&(!guard||!(canalDe(actor)==="confirmacion"?["attendance"]:["create","reschedule","cancel"]).includes(type)))throw new CatalogoError(403,"forbidden","El agente no puede ejecutar esta operación");
 if(["block","unblock"].includes(type)&&!esActorCanal(actor)&&!puede(actor.role,"agenda.bloquear"))throw new CatalogoError(403,"forbidden","Tu rol no puede bloquear horarios");
 const org=actor.organizationId,requestHash=hash(jsonCanonico(payload));
 for(let attempt=0;attempt<3;attempt++)try{
  const result=await getDb().transaction(async tx=>{
   await lockNegocio(tx,actor,true);
   const o=schema.barberAgendaOperation;
   const [receipt]=await tx.select().from(o).where(scoped(o.organizationId,org,eq(o.actorId,actor.userId),eq(o.operationType,type),eq(o.key,key)));
   if(receipt){if(receipt.requestHash!==requestHash)throw new CatalogoError(409,"idempotency_conflict","Esta operación ya se utilizó con otros datos. Revisa el turno antes de volver a confirmar.");return{...receipt.result,replayed:true,changed:false};}
   const h=await leerHorariosTx(tx,org);if(h.policy.mode!=="barber")throw new CatalogoError(409,"agenda_not_active","Activa primero la agenda multibarbero después de revisar la configuración");
   await tx.execute(sql`select set_config('barberia.command_v2','on',true)`);
   if(guard)await guard.before(tx);
   const r=await fn(tx),ref={ids:r.ids,...(r.groupId?{groupId:r.groupId}:{})};
   if(guard)await guard.after(tx,ref);
   await tx.insert(o).values({id:newId("agendaOperation"),organizationId:org,actorId:actor.userId,operationType:type,key,requestHash,result:ref});
   return{...ref,replayed:false,changed:r.changed};
  });
  if(result.changed)for(const bookingId of result.ids){try{publish(org,{type:"booking.updated",data:{bookingId}});}catch{console.error("[barberia] no se pudo emitir invalidación de agenda");}}
  const bookings=result.ids.length?await getDb().select().from(schema.booking).where(scoped(schema.booking.organizationId,org,inArray(schema.booking.id,result.ids))):[];
  return{...result,bookings};
 }catch(e){if(e instanceof CatalogoError)throw e;const info=errorSql(e);if(["40001","40P01"].includes(info.code??"")&&attempt<2)continue;
  if(info.code==="23P01"&&info.constraint==="booking_v2_no_overlap")throw new CatalogoError(409,"slot_taken","El intervalo ya está ocupado. Revisa las alternativas disponibles.");
  if(info.code==="23503")throw new CatalogoError(422,"invalid_reference","Alguna referencia no pertenece al negocio o ya no existe");
  if(["40001","40P01","57014","08006","08001","ECONNREFUSED","CONNECTION_CLOSED","CONNECT_TIMEOUT"].includes(info.code??""))throw new CatalogoError(503,"temporarily_unavailable","La agenda no respondió. Reintenta la misma operación para comprobar su resultado.");throw e;
 }
 throw new CatalogoError(503,"temporarily_unavailable","No se pudo completar la operación");
}
async function preparar(tx:Tx,org:string,input:z.infer<typeof consultaReserva>,now:Date) {
 let booking:Reserva|undefined,serviceId=input.serviceId;
 if(input.bookingId){booking=await reservaTx(tx,org,input.bookingId);versionActual(booking,input.expectedVersion!);if(booking.actualStartedAt||booking.entryKind==="walk_in"||booking.kind!=="session"||booking.status!=="agendada"||!booking.serviceId||!booking.serviceNameSnapshot||!booking.professionalNameSnapshot||booking.countsAsHaircutSnapshot===null||booking.currencySnapshot!=="PYG"||booking.priceAmountSnapshot===null)throw new CatalogoError(409,"invalid_state","Este turno no admite reprogramación ordinaria");if(serviceId&&serviceId!==booking.serviceId)throw new CatalogoError(422,"service_change","Reprogramar no cambia el servicio");serviceId=booking.serviceId;}
 const s=schema.service;const [service]=await tx.select().from(s).where(scoped(s.organizationId,org,eq(s.id,serviceId!)));
 if(!service)throw new CatalogoError(422,"inactive_service","Servicio no encontrado");
 const historic=booking?{...service,name:booking.serviceNameSnapshot!,priceAmount:booking.priceAmountSnapshot!,durationMinutes:booking.durationMinutes,bufferAfterMinutes:booking.bufferAfterMinutes,countsAsHaircut:booking.countsAsHaircutSnapshot!}:undefined;
 const data=await datosMotorTx(tx,org,input,booking?.id,historic);
 return{booking,service,data,availability:calcularDisponibilidad(data,{...input,serviceId:service.id},now)};
}
export async function disponibilidadReserva(actor:Actor,input:z.infer<typeof consultaReserva>,now=new Date()) {
 if(!puede(actor.role,"agenda.operar")&&!esActorCanal(actor))throw new CatalogoError(403,"forbidden","Sin permiso para consultar la agenda");
 const q=conAlcance(actor,input);
 return getDb().transaction(async tx=>{const p=await preparar(tx,actor.organizationId,q,now);if(p.booking)verificarAlcance(actor,p.booking.professionalId);return p.availability;},{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function crearOferta(actor:Actor,ofertaPedida:z.infer<typeof ofertaInput>,now?:Date) {
 const input=conAlcance(actor,ofertaPedida);
 return getDb().transaction(async tx=>{
  await lockNegocio(tx,actor,true);const clock=now??new Date();const org=actor.organizationId,h=await leerHorariosTx(tx,org);if(h.policy.mode!=="barber")throw new CatalogoError(409,"agenda_not_active","La agenda multibarbero no está activada");
  const day=diaLocal(new Date(input.startUtc),h.policy.timezone),p=await preparar(tx,org,{...input,from:day,to:day},clock);if(p.booking)verificarAlcance(actor,p.booking.professionalId);
  const option=p.availability.options.find(o=>o.startUtc===new Date(input.startUtc).toISOString());if(!option)throw new CatalogoError(409,"slot_taken","Ese horario dejó de estar disponible. Consulta nuevamente.");
  const token=randomBytes(32).toString("hex"),id=newId("slotOffer"),expiresAt=new Date(+clock+600000),terms:TerminosOferta={serviceId:p.service.id,serviceName:option.serviceName,durationMinutes:option.durationMinutes,bufferAfterMinutes:option.bufferAfterMinutes,priceAmount:option.priceAmount,currency:option.currency,countsAsHaircut:(p.data.catalog.services.find(s=>s.id===p.service.id))!.countsAsHaircut,startUtc:option.startUtc,endUtc:option.endUtc,occupiedUntilUtc:option.occupiedUntilUtc};
  await tx.insert(schema.barberSlotOffer).values({id,organizationId:org,tokenHash:hash(token),actorId:actor.userId,purpose:p.booking?"reschedule":"create",serviceId:p.service.id,bookingId:p.booking?.id,bookingVersion:p.booking?.version,policyRevision:h.policy.revision,serviceVersion:p.service.version,startUtc:new Date(option.startUtc),expiresAt,terms});
  await tx.insert(schema.barberOfferProfessional).values(option.professionals.map(p=>({organizationId:org,offerId:id,professionalId:p.id,professionalVersion:h.professionals.length?pVersion(p.id):1})));
  function pVersion(id:string){return p.data.catalog.professionals.find(pro=>pro.id===id)!.version;}
  return{offerToken:token,expiresAt:expiresAt.toISOString(),terms,professionals:option.professionals};
 });
}
async function aceptar(tx:Tx,actor:Actor,token:string,purpose:"create"|"reschedule",booking:Reserva|undefined,clock:Date) {
 const org=actor.organizationId,o=schema.barberSlotOffer;const [offer]=await tx.select().from(o).where(scoped(o.organizationId,org,eq(o.tokenHash,hash(token)),eq(o.actorId,actor.userId))).for("update");
 if(!offer||offer.purpose!==purpose||offer.bookingId!==(booking?.id??null))throw new CatalogoError(409,"invalid_offer","La oferta no corresponde a esta operación");
 if(offer.consumedBookingId)throw new CatalogoError(409,"offer_consumed","Esta oferta ya se utilizó. Consulta el turno existente antes de reservar de nuevo.");
 if(+offer.expiresAt<=+clock)throw new CatalogoError(409,"offer_expired","La opción venció. Consulta opciones actuales y confirma nuevamente.");
 if(booking)versionActual(booking,offer.bookingVersion!);
 const h=await leerHorariosTx(tx,org),day=diaLocal(offer.startUtc,h.policy.timezone),p=await preparar(tx,org,{serviceId:offer.serviceId,from:day,to:day,...(booking?{bookingId:booking.id,expectedVersion:booking.version}:{})},clock);
 if(h.policy.revision!==offer.policyRevision||p.service.version!==offer.serviceVersion)throw new CatalogoError(409,"offer_changed","La configuración o el servicio cambió. Revisa una nueva opción antes de confirmar.");
 const terms=offer.terms as TerminosOferta;
 const option=p.availability.options.find(o=>o.startUtc===offer.startUtc.toISOString());if(!option)throw new CatalogoError(409,"slot_taken","El horario fue ocupado. Elige una alternativa actualizada.");
 const allowed=await tx.select().from(schema.barberOfferProfessional).where(scoped(schema.barberOfferProfessional.organizationId,org,eq(schema.barberOfferProfessional.offerId,offer.id)));
 const alcance=esActorCanal(actor)?null:alcanceDe(actor);
 const ids=option.professionals.filter(pro=>(!alcance||dentroDelAlcance(alcance,pro.id))&&allowed.some(a=>a.professionalId===pro.id&&a.professionalVersion===p.data.catalog.professionals.find(x=>x.id===pro.id)!.version)).map(p=>p.id);
 if(!ids.length)throw new CatalogoError(409,"slot_taken","Los profesionales autorizados ya no están disponibles");
 const b=schema.booking,counts=await tx.select({id:b.professionalId,n:sql<number>`count(*)::int`}).from(b).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.kind,"session"),eq(b.isTest,false),sql`${b.status} in ('agendada','realizada')`,sql`${b.scheduledAt}>=${instante(day,0,h.policy.timezone).toISOString()}::timestamp and ${b.scheduledAt}<${instante(siguienteDia(day),0,h.policy.timezone).toISOString()}::timestamp`,booking?sql`${b.id}<>${booking.id}`:undefined)).groupBy(b.professionalId);
 ids.sort((a,b)=>(counts.find(c=>c.id===a)?.n??0)-(counts.find(c=>c.id===b)?.n??0)||a.localeCompare(b));
 const professional=p.data.catalog.professionals.find(p=>p.id===ids[0])!;return{offer,terms,professional};
}
export async function crearReserva(actor:Actor,input:z.infer<typeof crearReservaInput>,now?:Date,guard?:GuardiaComando) {
 return comando(actor,"create",input.operationKey,input,async tx=>{
  const clock=now??new Date();
  const [contact]=await tx.select().from(schema.contact).where(scoped(schema.contact.organizationId,actor.organizationId,eq(schema.contact.id,input.contactId)));if(!contact||contact.archivedAt)throw new CatalogoError(422,"invalid_contact","Selecciona un cliente vigente del negocio");
  const {offer,terms,professional}=await aceptar(tx,actor,input.offerToken,"create",undefined,clock),id=newId("booking");
  const [b]=await tx.insert(schema.booking).values({id,organizationId:actor.organizationId,agendaVersion:2,kind:"session",status:"agendada",source:canalDe(actor)==="whatsapp_ai"?"ai":"manual",creationChannel:canalDe(actor)??"panel_manual",origin:"native",contactId:contact.id,professionalId:professional.id,serviceId:terms.serviceId,professionalNameSnapshot:professional.name,serviceNameSnapshot:terms.serviceName,priceAmountSnapshot:terms.priceAmount,currencySnapshot:"PYG",countsAsHaircutSnapshot:terms.countsAsHaircut,scheduledAt:new Date(terms.startUtc),durationMinutes:terms.durationMinutes,bufferAfterMinutes:terms.bufferAfterMinutes,endsAtUtc:new Date(terms.endUtc),occupiedUntilUtc:new Date(terms.occupiedUntilUtc),createdAt:clock,updatedAt:clock}).returning();
  await evento(tx,actor,"created",null,b!);await tx.update(schema.barberSlotOffer).set({consumedBookingId:id,consumedAt:clock}).where(scoped(schema.barberSlotOffer.organizationId,actor.organizationId,eq(schema.barberSlotOffer.id,offer.id)));return{ids:[id],changed:true};
 },guard);
}
export async function moverReserva(actor:Actor,id:string,input:z.infer<typeof moverReservaInput>,now?:Date,guard?:GuardiaComando) {
 return comando(actor,"reschedule",input.operationKey,{id,...input},async tx=>{
  const clock=now??new Date();
  const before=await reservaDe(tx,actor,id,true);versionActual(before,input.expectedVersion);
  if(before.actualStartedAt||before.entryKind==="walk_in")throw new CatalogoError(409,"in_progress","No se reprograma una atención iniciada");
  const {offer,terms,professional}=await aceptar(tx,actor,input.offerToken,"reschedule",before,clock);
  const [b]=await tx.update(schema.booking).set({scheduledAt:new Date(terms.startUtc),endsAtUtc:new Date(terms.endUtc),occupiedUntilUtc:new Date(terms.occupiedUntilUtc),professionalId:professional.id,professionalNameSnapshot:professional.name,version:before.version+1,updatedAt:clock}).where(scoped(schema.booking.organizationId,actor.organizationId,eq(schema.booking.id,id))).returning();
  await evento(tx,actor,"rescheduled",before,b!);await tx.update(schema.barberSlotOffer).set({consumedBookingId:id,consumedAt:clock}).where(scoped(schema.barberSlotOffer.organizationId,actor.organizationId,eq(schema.barberSlotOffer.id,offer.id)));return{ids:[id],changed:true};
 },guard);
}
export async function accionReserva(actor:Actor,id:string,action:"cancel"|"attendance"|"no-show"|"complete",input:z.infer<typeof accionReservaInput>|z.infer<typeof finalizarReservaInput>,now?:Date,guard?:GuardiaComando) {
 try{return await comando(actor,action,input.operationKey,{id,...input},async tx=>{
  const clock=now??new Date();
  const b=await reservaDe(tx,actor,id,true);if(b.kind!=="session")throw new CatalogoError(409,"invalid_state","Los bloqueos se retiran desde su grupo");
  if((action==="cancel"&&b.status==="cancelada")||(action==="attendance"&&b.attendanceConfirmedAt))return{ids:[id],changed:false};
  versionActual(b,input.expectedVersion);if(b.status!=="agendada")throw new CatalogoError(409,"invalid_state","El turno ya tiene un resultado terminal");
  const values:Partial<typeof schema.booking.$inferInsert>={version:b.version+1,updatedAt:clock};
  if(action==="cancel"){if(+clock>=+b.scheduledAt&&!input.reason)throw new CatalogoError(422,"reason_required","Indica el motivo de la cancelación tardía");Object.assign(values,{status:"cancelada",cancelledAt:clock});}
  if(action==="attendance")Object.assign(values,{attendanceConfirmedAt:clock,attendanceActor:actor.userId});
  if(action==="no-show"){if(b.entryKind==="walk_in"||b.actualStartedAt)throw new CatalogoError(409,"invalid_state","Una atención iniciada no puede ser ausencia");const h=await leerHorariosTx(tx,actor.organizationId);if(+clock<+b.endsAtUtc!+(h.policy.noShowGraceMinutes??10)*60000)throw new CatalogoError(422,"too_early","La ausencia solo se registra después del fin y su tolerancia");Object.assign(values,{status:"no_show",noShowMarkedAt:clock});}
  if(action==="complete"){
   if(!("actualStartedAt" in input))throw new CatalogoError(422,"actual_times_required","Indica las horas reales de atención");
   const start=new Date(input.actualStartedAt),end=new Date(input.actualEndedAt);
   if(b.actualStartedAt&&+start!==+b.actualStartedAt)throw new CatalogoError(422,"start_changed","Conserva el inicio real registrado");
   if(+start<+b.scheduledAt||+end<=+start||+end>+clock)throw new CatalogoError(422,"invalid_actual_times","Las horas reales deben ser posteriores al inicio reservado, estar ordenadas y no ser futuras");
   Object.assign(values,{status:"realizada",actualStartedAt:start,actualEndedAt:end,completedRecordedAt:clock,occupiedUntilUtc:new Date(Math.max(+b.endsAtUtc!,+end,+(b.extendedUntilUtc??b.endsAtUtc!))+b.bufferAfterMinutes*60000)});
  }
  const [after]=await tx.update(schema.booking).set(values).where(scoped(schema.booking.organizationId,actor.organizationId,eq(schema.booking.id,id))).returning();await evento(tx,actor,action,b,after!,input.reason);if(action==="complete"&&"payment" in input&&input.payment){const {crearCobroTx}=await import("./cobros");await crearCobroTx(tx,actor,after!,input.payment,clock);}return{ids:[id],changed:true};
 },guard);}catch(e){if(e instanceof CatalogoError&&e.code==="slot_taken"&&action==="complete"){const {registrarIncidencia}=await import("./atenciones");await registrarIncidencia(actor,id,input.operationKey,"finalización");}throw e;}}
export async function activarAgenda(actor:Actor,revision:number) {
 return getDb().transaction(async tx=>{await lockNegocio(tx,actor,false,"config");const h=await leerHorariosTx(tx,actor.organizationId);if(h.policy.mode==="barber")return h.policy;if(h.policy.revision!==revision)throw new CatalogoError(409,"version_conflict","La configuración cambió. Actualiza antes de activar.");
 const old=await tx.select({id:schema.booking.id}).from(schema.booking).where(scoped(schema.booking.organizationId,actor.organizationId,eq(schema.booking.agendaVersion,1))).limit(1);if(h.policy.mode!=="transition"||old.length)throw new CatalogoError(409,"legacy_transition_required","Existen datos legacy: se necesita una transición revisada, sin convertirlos automáticamente");
 const ps=await tx.select().from(schema.professionalService).innerJoin(schema.professional,sql`${schema.professional.organizationId}=${schema.professionalService.organizationId} and ${schema.professional.id}=${schema.professionalService.professionalId}`).innerJoin(schema.service,sql`${schema.service.organizationId}=${schema.professionalService.organizationId} and ${schema.service.id}=${schema.professionalService.serviceId}`).where(scoped(schema.professionalService.organizationId,actor.organizationId,eq(schema.professionalService.active,true),eq(schema.professional.active,true),eq(schema.service.active,true))).limit(1);
 if(!ps.length||!h.shop.some(d=>d.length))throw new CatalogoError(422,"setup_required","Configura horarios y al menos un barbero activo con servicio habilitado");
 const [p]=await tx.update(schema.barberAgendaPolicy).set({mode:"barber",revision:h.policy.revision+1}).where(scoped(schema.barberAgendaPolicy.organizationId,actor.organizationId)).returning();return p;
 });
}
