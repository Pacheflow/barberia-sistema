import { asc, eq, gte, lt, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { excepcionInput, horarioInput, retirarInput, semanaVacia, type HorariosDto } from "@/lib/barberia-horarios";
import { CatalogoError } from "@/lib/barberia-error";
import { cabeEnJornada, calcularDisponibilidad, instante, siguienteDia } from "./disponibilidad";

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export async function leerHorariosTx(tx:Tx, org:string): Promise<HorariosDto> {
  const [policy] = await tx.select().from(schema.barberAgendaPolicy).where(scoped(schema.barberAgendaPolicy.organizationId,org));
  if(!policy) throw new CatalogoError(409,"not_configured","Configura primero el horario de la barbería");
  const pros=await tx.select().from(schema.professional).where(scoped(schema.professional.organizationId,org)).orderBy(asc(schema.professional.id));
  const intervals=await tx.select().from(schema.scheduleWeeklyInterval).where(scoped(schema.scheduleWeeklyInterval.organizationId,org)).orderBy(asc(schema.scheduleWeeklyInterval.startMinute));
  const exceptions=await tx.select().from(schema.scheduleDayOverride).where(scoped(schema.scheduleDayOverride.organizationId,org)).orderBy(asc(schema.scheduleDayOverride.day));
  const weekly=(id:string|null)=>{const w=semanaVacia();for(const v of intervals.filter(i=>i.professionalId===id)) w[v.weekday]!.push({start:v.startMinute,end:v.endMinute});return w;};
  return {policy,shop:weekly(null),professionals:pros.map(p=>({id:p.id,hoursMode:p.hoursMode,weekly:weekly(p.id)})),exceptions};
}
async function asegurarPolitica(tx:Tx,org:string) {
  const [o]=await tx.select({id:schema.organization.id}).from(schema.organization).where(scoped(schema.organization.id,org)).for("update");
  if(!o) throw new CatalogoError(404,"not_found","Negocio no encontrado");
  const [p]=await tx.select().from(schema.barberAgendaPolicy).where(scoped(schema.barberAgendaPolicy.organizationId,org));
  if(!p){const rows=await tx.select({id:schema.booking.id}).from(schema.booking).where(scoped(schema.booking.organizationId,org)).limit(1);await tx.insert(schema.barberAgendaPolicy).values({organizationId:org,mode:rows.length?"legacy":"transition"});}
}
export async function leerHorarios(org:string) {return getDb().transaction(async tx=>{await asegurarPolitica(tx,org);return leerHorariosTx(tx,org);});}
async function cambiar(org:string, revision:number, professionalId:string|null, fn:(tx:Tx)=>Promise<void>) {
  return getDb().transaction(async tx=>{
    const [o]=await tx.select({id:schema.organization.id}).from(schema.organization).where(scoped(schema.organization.id,org)).for("update");
    if(!o) throw new CatalogoError(404,"not_found","Negocio no encontrado");
    await asegurarPolitica(tx,org);
    const actual=await leerHorariosTx(tx,org);
    if(actual.policy.revision!==revision) throw new CatalogoError(409,"version_conflict","Los horarios cambiaron. Actualiza antes de guardar de nuevo.");
    if(professionalId && !actual.professionals.some(p=>p.id===professionalId)) throw new CatalogoError(404,"not_found","Profesional no encontrado");
    await fn(tx);
    const nuevo=await leerHorariosTx(tx,org);
    // Reserva futura: el escritor V2 tomará el mismo lock antes de confirmar.
    const b=schema.booking;
    const citas=await tx.select().from(b).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.kind,"session"),eq(b.isTest,false),eq(b.status,"agendada"),gte(b.occupiedUntilUtc,new Date())));
    if(citas.some(b=>!b.professionalId || !b.occupiedUntilUtc || !cabeEnJornada(nuevo,b.professionalId,b.scheduledAt,b.occupiedUntilUtc))) throw new CatalogoError(409,"booking_conflict","El horario dejaría una cita confirmada fuera de jornada. Resuelve esa cita antes de cambiarlo.");
    await tx.update(schema.barberAgendaPolicy).set({revision:sql`${schema.barberAgendaPolicy.revision}+1`}).where(scoped(schema.barberAgendaPolicy.organizationId,org));
    return leerHorariosTx(tx,org);
  });
}
export async function guardarHorario(org:string,input:z.infer<typeof horarioInput>) {
  return cambiar(org,input.expectedRevision,input.professionalId,async tx=>{
    const w=schema.scheduleWeeklyInterval;
    await tx.delete(w).where(scoped(w.organizationId,org,input.professionalId ? eq(w.professionalId,input.professionalId) : sql`${w.professionalId} is null`));
    const values=input.weekly.flatMap((tramos,weekday)=>tramos.map(t=>({id:newId("weeklyInterval"),organizationId:org,scope:input.professionalId ? "professional" as const : "shop" as const,professionalId:input.professionalId,weekday,startMinute:t.start,endMinute:t.end})));
    if(values.length) await tx.insert(w).values(values);
    if(input.professionalId) await tx.update(schema.professional).set({hoursMode:input.hoursMode,version:sql`${schema.professional.version}+1`,updatedAt:new Date()}).where(scoped(schema.professional.organizationId,org,eq(schema.professional.id,input.professionalId)));
    else if(input.policy) await tx.update(schema.barberAgendaPolicy).set(input.policy).where(scoped(schema.barberAgendaPolicy.organizationId,org));
  });
}
export async function guardarExcepcion(org:string,input:z.infer<typeof excepcionInput>|z.infer<typeof retirarInput>,remove=false) {
  return cambiar(org,input.expectedRevision,input.professionalId,async tx=>{
    const e=schema.scheduleDayOverride;
    await tx.delete(e).where(scoped(e.organizationId,org,eq(e.day,input.day),input.professionalId ? eq(e.professionalId,input.professionalId):sql`${e.professionalId} is null`));
    if(!remove && "mode" in input) await tx.insert(e).values({id:newId("dayOverride"),organizationId:org,scope:input.professionalId ? "professional":"shop",professionalId:input.professionalId,day:input.day,mode:input.mode,intervals:input.intervals,reason:input.reason||null});
  });
}
export async function datosMotorTx(tx:Tx,org:string,query:{from:string;to:string},excludeId?:string,historic?:import("@/lib/barberia-catalogo").ServiceDto) {
 const horarios=await leerHorariosTx(tx,org);
 const professionals=await tx.select().from(schema.professional).where(scoped(schema.professional.organizationId,org));
 let services=await tx.select().from(schema.service).where(scoped(schema.service.organizationId,org));
 if(historic)services=services.map(s=>s.id===historic.id?{...s,...historic}:s);
 const assignments=await tx.select().from(schema.professionalService).where(scoped(schema.professionalService.organizationId,org,eq(schema.professionalService.active,true)));
 const start=instante(query.from,0,horarios.policy.timezone),end=instante(siguienteDia(query.to),0,horarios.policy.timezone),b=schema.booking;
 const occupied=await tx.select().from(b).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.isTest,false),sql`${b.status} in ('agendada','realizada')`,lt(b.scheduledAt,end),sql`${b.occupiedUntilUtc}>${start.toISOString()}::timestamp`,excludeId?sql`${b.id}<>${excludeId}`:undefined));
 const ongoing=await tx.select().from(b).where(scoped(b.organizationId,org,eq(b.agendaVersion,2),eq(b.isTest,false),eq(b.kind,"session"),eq(b.status,"agendada"),sql`${b.actualStartedAt} is not null and ${b.actualEndedAt} is null`,excludeId?sql`${b.id}<>${excludeId}`:undefined));
 return {...horarios,catalog:{professionals,services,assignments},ongoing:ongoing.map(b=>({professionalId:b.professionalId!,until:(b.extendedUntilUtc??b.endsAtUtc!).toISOString()})),occupations:occupied.map(b=>({professionalId:b.professionalId!,startUtc:b.scheduledAt.toISOString(),occupiedUntilUtc:b.occupiedUntilUtc!.toISOString()}))};
}
export async function consultarDisponibilidad(org:string,query:{serviceId:string;professionalId?:string;from:string;to:string},now=new Date()) {
 return getDb().transaction(async tx=>calcularDisponibilidad(await datosMotorTx(tx,org,query),query,now),{isolationLevel:"repeatable read",accessMode:"read only"});
}