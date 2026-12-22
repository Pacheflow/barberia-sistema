import { eq, sql, asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { resolvePeriod } from "@/server/analytics/period";
import { addDaysISO } from "@/lib/time/slots";
import { diaLocal } from "./disponibilidad";
import type { z } from "zod";
import { resumenInput } from "@/lib/barberia-gestion";
export function periodoGestion(input: z.infer<typeof resumenInput>, now: Date) {
    const timezone = "America/Asuncion", date = input.date ?? diaLocal(now, timezone);
    let from = date, to = date;
    if (input.period === "week") {
        const weekday = new Date(date + "T12:00:00Z").getUTCDay();
        from = addDaysISO(date, -((weekday + 6) % 7));
        to = addDaysISO(from, 6);
    }
    if (input.period === "month") {
        from = date.slice(0, 8) + "01";
        const d = new Date(from + "T12:00:00Z");
        d.setUTCMonth(d.getUTCMonth() + 1);
        to = addDaysISO(d.toISOString().slice(0, 10), -1);
    }
    const p = resolvePeriod({ from, to, timezone, now });
    return { from, to, timezone, start: p.start, end: p.end, effectiveEnd: new Date(Math.max(+p.start, Math.min(+p.end, +now))), asOf: now, partial: +now < +p.end };
}
/**
 * Parte 3 — Con `professionalId`, los números de ese profesional solamente
 * (el Inicio de un profesional: «sus turnos y sus números»).
 */
export async function resumenGestion(org: string, input: z.infer<typeof resumenInput>, now = new Date(), professionalId?: string) {
    const period = periodoGestion(input, now);
    return getDb().transaction(async (tx) => {
        const b = schema.booking, p = schema.servicePayment, filtroPro = professionalId ? eq(b.professionalId, professionalId) : undefined, range = (column: unknown) => sql `${column}>=${period.start.toISOString()}::timestamp and ${column}<${period.effectiveEnd.toISOString()}::timestamp`;
        const done = sql `${b.status}='realizada' and ${b.actualEndedAt} is not null and (${range(b.actualEndedAt)})`;
        const absent = sql `${b.entryKind}='scheduled' and ${b.status}='no_show' and (${range(b.scheduledAt)})`;
        const cancelled = sql `${b.entryKind}='scheduled' and ${b.status}='cancelada' and (${range(b.cancelledAt)})`;
        const received = sql `${b.entryKind}='scheduled' and (${range(b.createdAt)})`;
        const unpaid = sql `${b.priceAmountSnapshot}>0 and not exists(select 1 from service_payment sp where sp.organization_id=${b.organizationId} and sp.booking_id=${b.id} and sp.status='valid')`;
        const byProfessional = await tx.select({ professionalId: b.professionalId, name: sql<string> `max(${b.professionalNameSnapshot})`, services: sql<number> `count(*) filter(where ${done})::int`, haircuts: sql<number> `count(*) filter(where ${done} and ${b.countsAsHaircutSnapshot}=true)::int`, scheduledServices: sql<number> `count(*) filter(where ${done} and ${b.entryKind}='scheduled')::int`, walkInServices: sql<number> `count(*) filter(where ${done} and ${b.entryKind}='walk_in')::int`, unpaid: sql<number> `count(*) filter(where ${done} and ${unpaid})::int`, absences: sql<number> `count(*) filter(where ${absent})::int`, cancelled: sql<number> `count(*) filter(where ${cancelled})::int`, received: sql<number> `count(*) filter(where ${received})::int` }).from(b).where(scoped(b.organizationId, org, filtroPro, eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.isTest, false), sql `((${done}) or (${absent}) or (${cancelled}) or (${received}))`)).groupBy(b.professionalId);
        const payments = await tx.select({ professionalId: b.professionalId, name: sql<string> `max(${b.professionalNameSnapshot})`, income: sql<string> `coalesce(sum(${p.amount}),0)::text`, payments: sql<number> `count(*)::int` }).from(p).innerJoin(b, sql `${b.organizationId}=${p.organizationId} and ${b.id}=${p.bookingId}`).where(scoped(p.organizationId, org, filtroPro, eq(p.status, "valid"), eq(b.kind, "session"), eq(b.agendaVersion, 2), eq(b.status, "realizada"), eq(b.isTest, false), range(p.paidAt))).groupBy(b.professionalId);
        const origins = await tx.select({ channel: b.creationChannel, count: sql<number> `count(*)::int` }).from(b).where(scoped(b.organizationId, org, filtroPro, eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.isTest, false), received)).groupBy(b.creationChannel);
        const services = await tx.select({ serviceId: b.serviceId, name: sql<string> `max(${b.serviceNameSnapshot})`, count: sql<number> `count(*)::int` }).from(b).where(scoped(b.organizationId, org, filtroPro, eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.isTest, false), done)).groupBy(b.serviceId).orderBy(sql `count(*) desc`, b.serviceId);
        const professionals = [...new Set([...byProfessional.map(x => x.professionalId), ...payments.map(x => x.professionalId)])].sort().map(id => { const a = byProfessional.find(x => x.professionalId === id), pay = payments.find(x => x.professionalId === id); return { professionalId: id, name: a?.name ?? pay?.name ?? "No informado", services: a?.services ?? 0, haircuts: a?.haircuts ?? 0, scheduledServices: a?.scheduledServices ?? 0, walkInServices: a?.walkInServices ?? 0, received: a?.received ?? 0, cancelled: a?.cancelled ?? 0, absences: a?.absences ?? 0, unpaid: a?.unpaid ?? 0, income: pay?.income ?? "0", payments: pay?.payments ?? 0 }; });
        const totals = professionals.reduce((a, x) => ({ services: a.services + x.services, haircuts: a.haircuts + x.haircuts, scheduledServices: a.scheduledServices + x.scheduledServices, walkInServices: a.walkInServices + x.walkInServices, received: a.received + x.received, cancelled: a.cancelled + x.cancelled, absences: a.absences + x.absences, unpaid: a.unpaid + x.unpaid, income: (BigInt(a.income) + BigInt(x.income)).toString(), payments: a.payments + x.payments }), { services: 0, haircuts: 0, scheduledServices: 0, walkInServices: 0, received: 0, cancelled: 0, absences: 0, unpaid: 0, income: "0", payments: 0 });
        const turnsByStatus=await tx.select({status:b.status,count:sql<number>`count(*)::int`}).from(b).where(scoped(b.organizationId,org,filtroPro,eq(b.agendaVersion,2),eq(b.kind,"session"),eq(b.entryKind,"scheduled"),eq(b.isTest,false),sql`${b.scheduledAt}>=${period.start.toISOString()}::timestamp and ${b.scheduledAt}<${period.end.toISOString()}::timestamp`)).groupBy(b.status);
        const upcoming = await tx.select({ id: b.id, scheduledAt: b.scheduledAt, professionalName: b.professionalNameSnapshot, serviceName: b.serviceNameSnapshot }).from(b).where(scoped(b.organizationId, org, filtroPro, eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.entryKind, "scheduled"), eq(b.status, "agendada"), eq(b.isTest, false), sql `${b.scheduledAt}>=${now.toISOString()}::timestamp and ${b.scheduledAt}<${period.end.toISOString()}::timestamp`)).orderBy(asc(b.scheduledAt)).limit(5);
        return { period, totals, professionals, services, origins, turnsByStatus, upcoming, semantics: { services: "Fin real de la atención", received: "Fecha de creación de reservas anticipadas", income: "Fecha efectiva del cobro válido; ingresos registrados", unpaid: "Realizadas en el período sin cobro válido a la consulta, salvo cortesías", absences: "Inicio programado", cancelled: "Fecha de cancelación" } };
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
