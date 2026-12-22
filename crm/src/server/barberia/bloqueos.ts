import {eq,sql,inArray,asc} from "drizzle-orm";
import {schema} from "@/lib/db";
import {scoped} from "@/lib/db/tenant";
import {newId} from "@/lib/db/ids";
import type {z} from "zod";
import {bloqueoInput,accionReservaInput} from "@/lib/barberia-reservas";
import {comando,evento,type Actor} from "./reservas";
import {CatalogoError} from "@/lib/barberia-error";
import type {Tx} from "./horarios";
async function hijo(tx:Tx,org:string,group:typeof schema.barberBlockGroup.$inferSelect,p:typeof schema.professional.$inferSelect,actor:Actor) {
 await tx.execute(sql`select set_config('barberia.command_v2','on',true)`);
 const duration=(+group.endUtc-+group.startUtc)/60000;
 const [b]=await tx.insert(schema.booking).values({id:newId("booking"),organizationId:org,agendaVersion:2,kind:"block",origin:"native",creationChannel:"panel_manual",professionalId:p.id,professionalNameSnapshot:p.name,blockGroupId:group.id,scheduledAt:group.startUtc,endsAtUtc:group.endUtc,occupiedUntilUtc:group.endUtc,durationMinutes:duration,notes:group.reason}).returning();
 await evento(tx,actor,"blocked",null,b!,group.reason??"");return b!.id;
}
export async function materializarBloqueosGenerales(tx:Tx,org:string,id:string) {
 const [policy]=await tx.select().from(schema.barberAgendaPolicy).where(scoped(schema.barberAgendaPolicy.organizationId,org));if(policy?.mode!=="barber")return [];
 const [p]=await tx.select().from(schema.professional).where(scoped(schema.professional.organizationId,org,eq(schema.professional.id,id)));if(!p)return [];
 const g=schema.barberBlockGroup,groups=await tx.select().from(g).where(scoped(g.organizationId,org,eq(g.target,"all"),eq(g.status,"active"),sql`${g.endUtc}>now() at time zone 'UTC'`));
 const ids:string[]=[];
 for(const group of groups){const exists=await tx.select({id:schema.booking.id}).from(schema.booking).where(scoped(schema.booking.organizationId,org,eq(schema.booking.blockGroupId,group.id),eq(schema.booking.professionalId,id))).limit(1);if(!exists.length)ids.push(await hijo(tx,org,group,p,{organizationId:org,userId:"sistema:equipo",role:"system"}));}
 return ids;
}
export async function crearBloqueo(actor:Actor,input:z.infer<typeof bloqueoInput>) {
 return comando(actor,"block",input.operationKey,input,async tx=>{
  const org=actor.organizationId,ps=await tx.select().from(schema.professional).where(scoped(schema.professional.organizationId,org,input.target==="selected"?inArray(schema.professional.id,input.professionalIds):undefined)).orderBy(asc(schema.professional.id));
  if(!ps.length||(input.target==="selected"&&ps.length!==input.professionalIds.length))throw new CatalogoError(422,"invalid_professionals","Selecciona profesionales existentes del negocio");
  const start=new Date(input.startUtc),end=new Date(input.endUtc),b=schema.booking;
  const conflicts=await tx.select({id:b.id,professionalId:b.professionalId,scheduledAt:b.scheduledAt,endsAtUtc:b.occupiedUntilUtc,kind:b.kind}).from(b).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.isTest,false),inArray(b.professionalId,ps.map(p=>p.id)),sql`${b.status} in ('agendada','realizada') and ${b.scheduledAt}<${end.toISOString()}::timestamp and ${b.occupiedUntilUtc}>${start.toISOString()}::timestamp`));
  if(conflicts.length)throw new ConflictoBloqueo(conflicts);
  const [group]=await tx.insert(schema.barberBlockGroup).values({id:newId("blockGroup"),organizationId:org,target:input.target,startUtc:start,endUtc:end,reason:input.reason||null,actorId:actor.userId}).returning();const ids:string[]=[];for(const p of ps)ids.push(await hijo(tx,org,group!,p,actor));return{ids,groupId:group!.id,changed:true};
 });
}
export class ConflictoBloqueo extends CatalogoError {constructor(readonly conflicts:unknown[]){super(409,"booking_conflict","El bloqueo cruza turnos existentes. No se modificó ninguno de los profesionales.");}}
export async function retirarBloqueo(actor:Actor,id:string,input:z.infer<typeof accionReservaInput>,now=new Date()) {
 return comando(actor,"unblock",input.operationKey,{id,...input},async tx=>{
  const g=schema.barberBlockGroup,[group]=await tx.select().from(g).where(scoped(g.organizationId,actor.organizationId,eq(g.id,id))).for("update");if(!group)throw new CatalogoError(404,"not_found","Bloqueo no encontrado");
  const b=schema.booking,rows=await tx.select().from(b).where(scoped(b.organizationId,actor.organizationId,eq(b.blockGroupId,id))).orderBy(asc(b.professionalId));
  if(group.status==="removed")return{ids:rows.map(b=>b.id),groupId:id,changed:false};
  if(group.version!==input.expectedVersion)throw new CatalogoError(409,"version_conflict","El bloqueo cambió. Actualiza el detalle.");
  for(const before of rows){const [after]=await tx.update(b).set({status:"cancelada",cancelledAt:now,version:before.version+1,updatedAt:now}).where(scoped(b.organizationId,actor.organizationId,eq(b.id,before.id))).returning();await evento(tx,actor,"unblocked",before,after!,input.reason);}
  await tx.update(g).set({status:"removed",removedAt:now,version:group.version+1}).where(scoped(g.organizationId,actor.organizationId,eq(g.id,id)));return{ids:rows.map(b=>b.id),groupId:id,changed:true};
 });
}
