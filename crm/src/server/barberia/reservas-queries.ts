import {asc,eq,sql} from "drizzle-orm";
import {getDb,schema} from "@/lib/db";
import {scoped} from "@/lib/db/tenant";
import {newId} from "@/lib/db/ids";
import type {z} from "zod";
import {clienteInput,rangoReservas} from "@/lib/barberia-reservas";
import {instante,siguienteDia} from "./disponibilidad";
import {leerHorariosTx} from "./horarios";
import {CatalogoError} from "@/lib/barberia-error";
import {esperandoRespuesta} from "@/lib/barberia-confirmacion";
/** Parte 5 — El pedido de confirmación del horario actual del turno, si salió uno. */
const pedidoJoin=(b:typeof schema.booking)=>sql`${schema.barberConfirmationRequest.organizationId}=${b.organizationId} and ${schema.barberConfirmationRequest.bookingId}=${b.id} and ${schema.barberConfirmationRequest.scheduledAt}=${b.scheduledAt}`;
const pedidoCols={status:schema.barberConfirmationRequest.status,response:schema.barberConfirmationRequest.response,scheduledAt:schema.barberConfirmationRequest.scheduledAt};
type PedidoFila={status:string|null;response:string|null;scheduledAt:Date|null}|null;
const esperando=(p:PedidoFila,booking:typeof schema.booking.$inferSelect)=>Boolean(p?.status&&p.scheduledAt&&esperandoRespuesta({status:p.status,response:p.response,scheduledAt:p.scheduledAt},booking,new Date()));
export async function listarReservas(org:string,input:z.infer<typeof rangoReservas>) {
 return getDb().transaction(async tx=>{
  const h=await leerHorariosTx(tx,org),start=instante(input.from,0,h.policy.timezone),end=instante(siguienteDia(input.to),0,h.policy.timezone),b=schema.booking;
  const rows=await tx.select({booking:b,contactName:schema.contact.name,contactPhone:schema.contact.phone,groupVersion:schema.barberBlockGroup.version,groupTarget:schema.barberBlockGroup.target,pedido:pedidoCols}).from(b).leftJoin(schema.barberConfirmationRequest,pedidoJoin(b)).leftJoin(schema.contact,sql`${schema.contact.organizationId}=${b.organizationId} and ${schema.contact.id}=${b.contactId}`).leftJoin(schema.barberBlockGroup,sql`${schema.barberBlockGroup.organizationId}=${b.organizationId} and ${schema.barberBlockGroup.id}=${b.blockGroupId}`).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.isTest,false),sql`((${b.scheduledAt}<${end.toISOString()}::timestamp and ${b.occupiedUntilUtc}>${start.toISOString()}::timestamp) or (${b.status}='agendada' and ${b.actualStartedAt} is not null and ${b.actualEndedAt} is null and ${b.scheduledAt}<${end.toISOString()}::timestamp))`,input.professionalId?eq(b.professionalId,input.professionalId):undefined)).orderBy(asc(b.scheduledAt),asc(b.id)).limit(3001);
  if(rows.length>3000)throw new CatalogoError(422,"range_too_large","Hay demasiados turnos. Filtra por profesional o consulta un rango menor.");
  return{bookings:rows.map(r=>({...r.booking,contactName:r.contactName,contactPhone:r.contactPhone,groupVersion:r.groupVersion,groupTarget:r.groupTarget,esperandoRespuesta:esperando(r.pedido,r.booking)})),range:{...input,complete:true,truncated:false},timezone:h.policy.timezone,policy:h.policy};
 },{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function detalleReserva(org:string,id:string) {
 const b=schema.booking,[row]=await getDb().select({booking:b,contactName:schema.contact.name,contactPhone:schema.contact.phone,pedido:pedidoCols}).from(b).leftJoin(schema.barberConfirmationRequest,pedidoJoin(b)).leftJoin(schema.contact,sql`${schema.contact.organizationId}=${b.organizationId} and ${schema.contact.id}=${b.contactId}`).where(scoped(b.organizationId,org,eq(b.id,id),eq(b.agendaVersion,2),eq(b.isTest,false)));
 if(!row)throw new CatalogoError(404,"not_found","Turno no encontrado");
 const e=schema.barberBookingEvent,history=await getDb().select().from(e).where(scoped(e.organizationId,org,eq(e.bookingId,id))).orderBy(asc(e.version));
 let group=null;if(row.booking.blockGroupId){const [g]=await getDb().select().from(schema.barberBlockGroup).where(scoped(schema.barberBlockGroup.organizationId,org,eq(schema.barberBlockGroup.id,row.booking.blockGroupId)));group=g??null;}
 const p=schema.servicePayment;const [payment]=await getDb().select().from(p).where(scoped(p.organizationId,org,eq(p.bookingId,id)));
 return{payment:payment??null,booking:{...row.booking,contactName:row.contactName,contactPhone:row.contactPhone,esperandoRespuesta:esperando(row.pedido,row.booking)},history,group};
}
/**
 * Parte 3 — Búsqueda para reservar. Un profesional busca en todo el negocio
 * para no duplicar clientes, pero sin ver la lista: hace falta escribir al
 * menos 3 caracteres, llegan como mucho 10 y solo nombre y teléfono.
 */
export const BUSQUEDA_PROFESIONAL={minimo:3,maximo:10} as const;
export async function clientesAgenda(org:string,q:string,modo:"completo"|"profesional"="completo") {
 const c=schema.contact,pattern="%"+q.replace(/[\\%_]/g,"\\$&")+"%";
 const tope=modo==="profesional"?BUSQUEDA_PROFESIONAL.maximo:50;
 // El teléfono se guarda como se escribió («0981 234 567»): se busca también por sus dígitos.
 const digitos=/^[\d\s()+.-]+$/.test(q.trim())?q.replace(/\D/g,""):"";
 if(modo==="profesional"&&q.trim().length<BUSQUEDA_PROFESIONAL.minimo)return{contacts:[],truncated:false,minimo:BUSQUEDA_PROFESIONAL.minimo};
 const contacts=await getDb().select({id:c.id,name:c.name,phone:c.phone}).from(c).where(scoped(c.organizationId,org,sql`${c.archivedAt} is null`,q?(digitos.length>=3?sql`(${c.name} ilike ${pattern} or ${c.phone} ilike ${pattern} or regexp_replace(coalesce(${c.phone},''),'[^0-9]','','g') like ${"%"+digitos+"%"})`:sql`(${c.name} ilike ${pattern} or ${c.phone} ilike ${pattern})`):undefined)).orderBy(asc(c.name),asc(c.id)).limit(tope+1);
 return{contacts:contacts.slice(0,tope),truncated:contacts.length>tope};
}
type Fila=Awaited<ReturnType<typeof listarReservas>>["bookings"][number];
/**
 * Parte 3 — La grilla de los demás, para un profesional con «ver la grilla
 * de los demás» encendido: cada turno ajeno queda como un bloque «Ocupado»
 * con su horario y su profesional, sin cliente, servicio, precio ni notas.
 */
export function comoOcupado(b:Fila,i:number):Fila {
 // Lista blanca: todo lo demás queda en null (cliente, servicio, precio, notas, conversación…).
 const vacio=Object.fromEntries(Object.keys(b).map(k=>[k,null])) as unknown as Fila;
 return{...vacio,id:"oculto_"+i,organizationId:b.organizationId,kind:"block",status:b.status,agendaVersion:b.agendaVersion,entryKind:b.entryKind,origin:b.origin,professionalId:b.professionalId,professionalNameSnapshot:b.professionalNameSnapshot,scheduledAt:b.scheduledAt,endsAtUtc:b.endsAtUtc,occupiedUntilUtc:b.occupiedUntilUtc,extendedUntilUtc:b.extendedUntilUtc,actualStartedAt:b.actualStartedAt,actualEndedAt:b.actualEndedAt,durationMinutes:b.durationMinutes,bufferAfterMinutes:0,version:1,isTest:false,notes:"Ocupado",createdAt:b.createdAt,updatedAt:b.updatedAt};
}
export async function crearClienteAgenda(org:string,input:z.infer<typeof clienteInput>) {
 const id=newId("contact");const [contact]=await getDb().insert(schema.contact).values({id,organizationId:org,waIdentity:"local:"+id,phone:input.phone||null,name:input.name,nameSource:"manual"}).returning({id:schema.contact.id,name:schema.contact.name,phone:schema.contact.phone});return{contact};
}
