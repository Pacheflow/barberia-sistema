import { eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { CatalogoError } from "@/lib/barberia-error";
import { walkInInput, inicioInput, ampliacionInput, corregirResultadoInput, retrospectivaDias } from "@/lib/barberia-gestion";
import { comando, reservaDe, versionActual, evento, verificarAlcance, type Actor } from "./reservas";
import { datosMotorTx, type Tx } from "./horarios";
import { cabeEnJornada, diaLocal } from "./disponibilidad";
export async function validarOcupacion(tx: Tx, org: string, professionalId: string, start: Date, end: Date, clock: Date, exclude?: string, retrospective = false) {
    const day = diaLocal(start, "America/Asuncion"), data = await datosMotorTx(tx, org, { from: day, to: day }, exclude);
    if (!cabeEnJornada(data, professionalId, start, end))
        throw new CatalogoError(422, "outside_hours", "La atención y su margen deben caber en el horario del barbero y del local");
    const b = schema.booking;
    const [conflict] = await tx.select({ id: b.id }).from(b).where(scoped(b.organizationId, org, eq(b.professionalId, professionalId), eq(b.agendaVersion, 2), eq(b.isTest, false), sql `${b.status} in ('agendada','realizada')`, exclude ? sql `${b.id}<>${exclude}` : undefined, sql `((${b.scheduledAt}<${end.toISOString()}::timestamp and ${b.occupiedUntilUtc}>${start.toISOString()}::timestamp) or (${retrospective}=false and ${b.status}='agendada' and ${b.actualStartedAt} is not null and ${b.actualEndedAt} is null and greatest(${b.endsAtUtc},coalesce(${b.extendedUntilUtc},${b.endsAtUtc}))<=${clock.toISOString()}::timestamp))`)).limit(1);
    if (conflict)
        throw new CatalogoError(409, "slot_taken", "El barbero tiene una ocupación incompatible o una atención vencida sin finalizar. Conserva los datos y resuelve el conflicto.");
}
export async function crearSinTurno(actor: Actor, input: z.infer<typeof walkInInput>, now?: Date) {
    return comando(actor, "walk-in", input.operationKey, input, async (tx) => {
        const clock = now ?? new Date(), org = actor.organizationId, day = diaLocal(clock, "America/Asuncion"), data = await datosMotorTx(tx, org, { from: day, to: day });
        const pro = data.catalog.professionals.find(p => p.id === input.professionalId && p.active), service = data.catalog.services.find(s => s.id === input.serviceId && s.active);
        if (!pro || !service || !data.catalog.assignments.some(a => a.professionalId === pro.id && a.serviceId === service.id))
            throw new CatalogoError(422, "invalid_assignment", "Selecciona un barbero activo habilitado para este servicio");
        // Parte 3 — un profesional solo registra atenciones propias.
        verificarAlcance(actor, pro.id);
        if (input.contactId) {
            const [contact] = await tx.select().from(schema.contact).where(scoped(schema.contact.organizationId, org, eq(schema.contact.id, input.contactId)));
            if (!contact || contact.archivedAt)
                throw new CatalogoError(422, "invalid_contact", "Cliente no disponible en este negocio");
        }
        const retrospective = input.mode === "completed", start = retrospective ? new Date(input.actualStartedAt!) : clock, end = retrospective ? new Date(input.actualEndedAt!) : new Date(+clock + service.durationMinutes * 60000);
        if (retrospective && (+end <= +start || +end > +clock || +start < +clock - retrospectivaDias() * 86400000))
            throw new CatalogoError(422, "invalid_actual_times", "Las horas reales deben estar ordenadas, no ser futuras y estar dentro del límite retrospectivo");
        const price = retrospective ? input.priceAmount! : service.priceAmount, cut = retrospective ? input.countsAsHaircut! : service.countsAsHaircut;
        if (retrospective && (price !== service.priceAmount || cut !== service.countsAsHaircut) && !input.reason)
            throw new CatalogoError(422, "historical_reason_required", "Indica por qué los términos históricos difieren del catálogo actual");
        const occupied = new Date(+end + service.bufferAfterMinutes * 60000);
        await validarOcupacion(tx, org, pro.id, start, occupied, clock, undefined, retrospective);
        const id = newId("booking"), [b] = await tx.insert(schema.booking).values({ id, organizationId: org, agendaVersion: 2, kind: "session", status: retrospective ? "realizada" : "agendada", source: "manual", entryKind: "walk_in", creationChannel: "walk_in", timeBasis: retrospective ? "actual" : "estimated", origin: "native", contactId: input.contactId, professionalId: pro.id, professionalNameSnapshot: pro.name, serviceId: service.id, serviceNameSnapshot: service.name, priceAmountSnapshot: price, currencySnapshot: "PYG", countsAsHaircutSnapshot: cut, durationMinutes: service.durationMinutes, bufferAfterMinutes: service.bufferAfterMinutes, scheduledAt: start, endsAtUtc: end, occupiedUntilUtc: occupied, actualStartedAt: start, actualEndedAt: retrospective ? end : null, completedRecordedAt: retrospective ? clock : null, historicalTermsReason: input.reason || null, createdAt: clock, updatedAt: clock }).returning();
        await evento(tx, actor, retrospective ? "walk-in-completed" : "walk-in-started", null, b!, input.reason);
        return { ids: [id], changed: true };
    });
}
export async function iniciarAtencion(actor: Actor, id: string, input: z.infer<typeof inicioInput>, now?: Date) {
    return comando(actor, "start", input.operationKey, { id, ...input }, async (tx) => {
        const b = await reservaDe(tx, actor, id, true);
        versionActual(b, input.expectedVersion);
        if (b.kind !== "session" || b.status !== "agendada" || b.actualStartedAt)
            throw new CatalogoError(409, "invalid_state", "La atención no puede iniciarse en su estado actual");
        const clock = now ?? new Date();
        if (+clock < +b.scheduledAt || +clock >= +b.endsAtUtc!)
            throw new CatalogoError(422, "outside_protected_time", "Inicia dentro del intervalo reservado; reprograma primero si es necesario");
        const [after] = await tx.update(schema.booking).set({ actualStartedAt: clock, version: b.version + 1, updatedAt: clock }).where(scoped(schema.booking.organizationId, actor.organizationId, eq(schema.booking.id, id))).returning();
        await evento(tx, actor, "started", b, after!);
        return { ids: [id], changed: true };
    });
}
export async function registrarIncidencia(actor: Actor, id: string, key: string, action: string) { return comando(actor, "incident-" + action, key, { id }, async (tx) => { const b = await reservaDe(tx, actor, id, true); if (b.status !== "agendada")
    return { ids: [id], changed: false }; const [after] = await tx.update(schema.booking).set({ version: b.version + 1, updatedAt: new Date() }).where(scoped(schema.booking.organizationId, actor.organizationId, eq(schema.booking.id, id))).returning(); await evento(tx, actor, "occupation-conflict", b, after!, "No se aplicó " + action + ": el intervalo cruza otra ocupación. Las citas se conservan."); return { ids: [id], changed: true }; }); }
export async function ampliarAtencion(actor: Actor, id: string, input: z.infer<typeof ampliacionInput>, now?: Date) {
    try {
        return await comando(actor, "extend", input.operationKey, { id, ...input }, async (tx) => {
            const b = await reservaDe(tx, actor, id, true);
            versionActual(b, input.expectedVersion);
            const clock = now ?? new Date(), end = new Date(input.until);
            if (b.kind !== "session" || b.status !== "agendada" || !b.actualStartedAt || b.actualEndedAt)
                throw new CatalogoError(409, "invalid_state", "Solo se amplía una atención en curso");
            if (+end <= Math.max(+clock, +b.endsAtUtc!, +(b.extendedUntilUtc ?? b.endsAtUtc!)) || +end > +b.scheduledAt + 86400000)
                throw new CatalogoError(422, "invalid_extension", "El nuevo fin debe ampliar la estimación, ser futuro y no superar 24 horas desde el inicio");
            const occupied = new Date(+end + b.bufferAfterMinutes * 60000);
            await validarOcupacion(tx, actor.organizationId, b.professionalId!, b.scheduledAt, occupied, clock, id);
            const [after] = await tx.update(schema.booking).set({ extendedUntilUtc: end, occupiedUntilUtc: occupied, version: b.version + 1, updatedAt: clock }).where(scoped(schema.booking.organizationId, actor.organizationId, eq(schema.booking.id, id))).returning();
            await evento(tx, actor, "extended", b, after!, input.reason);
            return { ids: [id], changed: true };
        });
    }
    catch (e) {
        if (e instanceof CatalogoError && e.code === "slot_taken")
            await registrarIncidencia(actor, id, input.operationKey, "ampliación");
        throw e;
    }
}
export async function corregirResultado(actor: Actor, id: string, input: z.infer<typeof corregirResultadoInput>, now?: Date) {
    return comando(actor, "correct-outcome", input.operationKey, { id, ...input }, async (tx) => {
        const b = await reservaDe(tx, actor, id, true);
        versionActual(b, input.expectedVersion);
        if (b.kind !== "session" || b.status !== "realizada" || input.status === "no_show" && b.entryKind === "walk_in")
            throw new CatalogoError(409, "invalid_state", "Solo se corrige una realizada; una atención sin turno no puede ser ausencia");
        const p = schema.servicePayment, [payment] = await tx.select().from(p).where(scoped(p.organizationId, actor.organizationId, eq(p.bookingId, id), eq(p.status, "valid"))).for("update");
        if (payment)
            throw new CatalogoError(409, "valid_payment", "Anula el cobro válido antes de corregir este resultado");
        const clock = now ?? new Date(), [after] = await tx.update(schema.booking).set({ status: input.status, cancelledAt: input.status === "cancelada" ? clock : null, noShowMarkedAt: input.status === "no_show" ? clock : null, version: b.version + 1, updatedAt: clock }).where(scoped(schema.booking.organizationId, actor.organizationId, eq(schema.booking.id, id))).returning();
        await evento(tx, actor, "outcome-corrected", b, after!, input.reason);
        return { ids: [id], changed: true };
    });
}
