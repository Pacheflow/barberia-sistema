import { entregarPropuestaWhatsapp } from "./whatsapp-entrega";
import { eq, desc, inArray, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { randomBytes } from "node:crypto";
import { CatalogoError } from "@/lib/barberia-error";
import { consultaReserva, ofertaInput } from "@/lib/barberia-reservas";
import { intencionCanal, consumoCanal } from "@/lib/barberia-agent";
import { listarCatalogo } from "./catalogo";
import { leerHorarios, type Tx } from "./horarios";
import { actorDelCanal, lockNegocio, hash, disponibilidadReserva, crearOferta, crearReserva, moverReserva, accionReserva, type Reserva, type GuardiaComando } from "./reservas";
import { diaLocal, siguienteDia } from "./disponibilidad";
export function agenteHabilitado() { return process.env.BARBERIA_AGENT === "on" && process.env.BARBERIA_CATALOGO === "on"; }
export function simuladorHabilitado() { try {
    const u = new URL(process.env.DATABASE_URL ?? ""), app = new URL(process.env.APP_BASE_URL ?? "");
    return process.env.BARBERIA_SIMULATOR === "on" && agenteHabilitado() && u.hostname === "postgres" && /^barberia_fase5_[a-z0-9_]+$/.test(u.pathname.slice(1)) && ["127.0.0.1", "localhost"].includes(app.hostname);
}
catch {
    return false;
} }
export async function principalTx(tx: Tx, org: string, conversationId: string, lock = false, allowPaused = false) {
    const c = schema.conversation, p = schema.barberChannelPrincipal, ct = schema.contact;
    const query = tx.select({ conversation: c, principal: p, contact: ct }).from(c).innerJoin(p, sql `${p.organizationId}=${c.organizationId} and ${p.conversationId}=${c.id}`).innerJoin(ct, sql `${ct.organizationId}=${c.organizationId} and ${ct.id}=${c.contactId}`).where(scoped(c.organizationId, org, eq(c.id, conversationId))).limit(1);
    const [row] = await (lock ? query.for("update") : query);
    if (!row || row.principal.contactId !== row.contact.id || row.principal.identity !== row.contact.waIdentity || row.contact.archivedAt)
        throw new CatalogoError(404, "unverified_identity", "No se pudo verificar la identidad del canal. Solicita atención humana.");
    if (row.principal.source === "simulator" && (!simuladorHabilitado() || !row.conversation.isTest))
        throw new CatalogoError(403, "simulation_unavailable", "El simulador no está habilitado en esta instalación");
    if (row.principal.source === "whatsapp" && (row.conversation.channel !== "whatsapp" || row.conversation.isTest))
        throw new CatalogoError(403, "unverified_identity", "Canal WhatsApp incoherente");
    if (!allowPaused && (!row.conversation.aiEnabled || row.conversation.handoffAt))
        throw new CatalogoError(409, "ai_paused", "La conversación está con atención humana");
    return row;
}
export async function principal(org: string, id: string, allowPaused = false) { return getDb().transaction(tx => principalTx(tx, org, id, false, allowPaused), { isolationLevel: "repeatable read", accessMode: "read only" }); }
export async function reservaPropia(tx: Tx, org: string, conversationId: string, id: string) { const identity = await principalTx(tx, org, conversationId), b = schema.booking; const [row] = await tx.select().from(b).where(scoped(b.organizationId, org, eq(b.id, id), eq(b.contactId, identity.contact.id), eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.entryKind, "scheduled"), eq(b.isTest, false))); if (!row)
    throw new CatalogoError(404, "not_found", "Reserva no encontrada en esta conversación"); return row; }
export function canonico(b: Reserva) { return { id: b.id, version: b.version, status: b.status, entryKind: b.entryKind, service: { id: b.serviceId, name: b.serviceNameSnapshot, durationMinutes: b.durationMinutes }, professional: { id: b.professionalId, name: b.professionalNameSnapshot }, startUtc: b.scheduledAt.toISOString(), endUtc: b.endsAtUtc?.toISOString(), timezone: "America/Asuncion", price: { amount: b.priceAmountSnapshot, currency: b.currencySnapshot } }; }
const ZONA_NEGOCIO = "America/Asuncion";
const partesLocales = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat("es-PY", { timeZone: ZONA_NEGOCIO, year: "numeric", month: "long", day: "numeric", weekday: "long", hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map(p => [p.type, p.value]));
/** «hoy a las 9:00», «mañana viernes a las 9:00», «el viernes 1 de enero a las 9:00». */
export function cuandoNatural(start: string, ahora = new Date()) {
    const d = partesLocales(new Date(start)), hoy = diaLocal(ahora, ZONA_NEGOCIO), fecha = diaLocal(new Date(start), ZONA_NEGOCIO);
    const dia = fecha === hoy ? "hoy" : fecha === siguienteDia(hoy) ? `mañana ${d.weekday}` : `el ${d.weekday} ${d.day} de ${d.month}`;
    return `${dia} a las ${Number(d.hour)}:${d.minute}`;
}
const formato = (start: string) => cuandoNatural(start);
const guaranies = (amount: string) => `Gs. ${new Intl.NumberFormat("es-PY").format(BigInt(amount))}`;
const servicioEn = (nombre: string) => nombre.toLocaleLowerCase("es-PY");
export function resumenTerminos(t: {
    serviceName: string;
    professionalName: string;
    startUtc: string;
    durationMinutes: number;
    priceAmount: string;
}, purpose: string) {
    const servicio = servicioEn(t.serviceName), cuando = formato(t.startUtc);
    if (purpose === "cancel") return `Cancelo tu ${servicio} con ${t.professionalName} de ${cuando}. ¿Confirmás?`;
    if (purpose === "reschedule") return `Paso tu ${servicio} con ${t.professionalName} a ${cuando}. ¿Lo confirmo?`;
    return `Te anoto un ${servicio} con ${t.professionalName} ${cuando} (${guaranies(t.priceAmount)}). ¿Lo confirmo?`;
}
/** Lo que el cliente lee al confirmar: sin identificadores; igual en un reintento. */
export function textoConfirmacion(purpose: string, serviceName: string, professionalName: string, startUtc: string) {
    const servicio = servicioEn(serviceName), cuando = formato(startUtc);
    if (purpose === "cancel") return `Listo, cancelé tu ${servicio} de ${cuando}. Cuando quieras reservar de nuevo, escribime.`;
    if (purpose === "reschedule") return `¡Listo! Pasé tu ${servicio} con ${professionalName} a ${cuando}. Si necesitás otro cambio, escribime.`;
    return `¡Listo! Te esperamos ${cuando} con ${professionalName}. Si necesitás cambiarlo, escribime.`;
}
export async function catalogoAgente(org: string, conversationId: string) { await principal(org, conversationId); const c = await listarCatalogo(org), hours = await leerHorarios(org); return { services: c.services.filter(s => s.active).map(s => ({ id: s.id, name: s.name, description: s.description, priceAmount: s.priceAmount, currency: s.currency, durationMinutes: s.durationMinutes, active: s.active, professionalIds: c.assignments.filter(a => a.serviceId === s.id && c.professionals.some(p => p.id === a.professionalId && p.active)).map(a => a.professionalId) })), professionals: c.professionals.filter(p => p.active).map(p => ({ id: p.id, name: p.name, active: p.active, serviceIds: c.assignments.filter(a => a.professionalId === p.id && c.services.some(s => s.id === a.serviceId && s.active)).map(a => a.serviceId) })), hours: { timezone: hours.policy.timezone, shop: hours.shop, professionals: hours.professionals.filter(p => c.professionals.some(x => x.id === p.id && x.active)), exceptions: hours.exceptions }, serverNow: new Date().toISOString(), today: diaLocal(new Date(), hours.policy.timezone) }; }
export async function disponibilidadAgente(org: string, body: {
    conversationId: string;
    day?: "today" | "tomorrow";
    [key: string]: unknown;
}) { await principal(org, body.conversationId); const { conversationId, day, ...raw } = body; const today = diaLocal(new Date(), "America/Asuncion"), date = day === "tomorrow" ? siguienteDia(today) : today; if (raw.bookingId)
    await getDb().transaction(tx => reservaPropia(tx, org, conversationId, String(raw.bookingId))); const query = consultaReserva.parse({ ...raw, ...(day ? { from: date, to: date } : {}) }); const result = await disponibilidadReserva(actorDelCanal(org, conversationId), query); return { ...result, serverNow: new Date().toISOString(), today }; }
export async function ofertaAgente(org: string, body: {
    conversationId: string;
    [key: string]: unknown;
}) { await principal(org, body.conversationId); const { conversationId, ...raw } = body; if (raw.bookingId)
    await getDb().transaction(tx => reservaPropia(tx, org, conversationId, String(raw.bookingId))); const query = ofertaInput.parse(raw); if (!query.professionalId)
    throw new CatalogoError(422, "professional_required", "El resumen debe identificar al profesional elegido"); return crearOferta(actorDelCanal(org, conversationId), query); }
export async function reservasPropias(org: string, conversationId: string, id?: string) { return getDb().transaction(async (tx) => { const p = await principalTx(tx, org, conversationId); if (id)
    return { booking: canonico(await reservaPropia(tx, org, conversationId, id)) }; const b = schema.booking, rows = await tx.select().from(b).where(scoped(b.organizationId, org, eq(b.contactId, p.contact.id), eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.entryKind, "scheduled"), eq(b.isTest, false), eq(b.status, "agendada"))).orderBy(b.scheduledAt, b.id).limit(51); return { bookings: rows.slice(0, 50).map(canonico), truncated: rows.length > 50 }; }, { isolationLevel: "repeatable read", accessMode: "read only" }); }
function publico(i: typeof schema.barberReservationIntent.$inferSelect) { const terms = i.terms as {
    serviceId?: string;
    professionalId?: string;
    startUtc?: string;
}; return { selection: { serviceId: terms.serviceId, professionalId: terms.professionalId, startUtc: terms.startUtc }, id: i.id, purpose: i.purpose, status: i.status, summary: i.summary, expiresAt: i.expiresAt, bookingId: i.consumedBookingId ?? i.bookingId, operationKey: i.operationKey }; }
export async function intencionAgente(org: string, input: z.infer<typeof intencionCanal>) {
    const prepared = await getDb().transaction(async (tx) => {
        const actor = actorDelCanal(org, input.conversationId);
        await lockNegocio(tx, actor, true);
        const p = await principalTx(tx, org, input.conversationId, true), i = schema.barberReservationIntent;
        await tx.execute(sql `select set_config('barberia.intent_command','on',true)`);
        const [old] = await tx.select().from(i).where(scoped(i.organizationId, org, eq(i.conversationId, input.conversationId), eq(i.operationKey, input.operationKey)));
        if (old) {
            if (old.purpose !== input.purpose || old.bookingId !== (input.bookingId ?? null) || old.bookingVersion !== (input.expectedVersion ?? null) || old.offerTokenHash !== (input.offerToken ? hash(input.offerToken) : null))
                throw new CatalogoError(409, "idempotency_conflict", "La clave ya corresponde a otra propuesta");
            return publico(old);
        }
        let terms: {
            serviceName: string;
            professionalName: string;
            startUtc: string;
            durationMinutes: number;
            priceAmount: string;
            serviceId?: string;
            professionalId?: string;
        }, expiresAt = new Date(Date.now() + 600000), offerCipher = null;
        if (input.purpose !== "create") {
            if (!input.bookingId || !input.expectedVersion)
                throw new CatalogoError(422, "booking_required", "Selecciona una reserva concreta y su versión");
            const b = await reservaPropia(tx, org, input.conversationId, input.bookingId);
            if (b.version !== input.expectedVersion || b.status !== "agendada" || b.actualStartedAt)
                throw new CatalogoError(409, "version_conflict", "La reserva cambió o ya está iniciada");
            terms = { serviceId: b.serviceId!, professionalId: b.professionalId!, serviceName: b.serviceNameSnapshot!, professionalName: b.professionalNameSnapshot!, startUtc: b.scheduledAt.toISOString(), durationMinutes: b.durationMinutes, priceAmount: b.priceAmountSnapshot! };
        }
        else if (input.bookingId || input.expectedVersion)
            throw new CatalogoError(422, "invalid_intent", "La creación no usa una reserva anterior");
        if (input.purpose !== "cancel") {
            if (!input.offerToken)
                throw new CatalogoError(422, "offer_required", "Consulta y selecciona una oferta vigente");
            const o = schema.barberSlotOffer, [offer] = await tx.select().from(o).where(scoped(o.organizationId, org, eq(o.tokenHash, hash(input.offerToken)), eq(o.actorId, actor.userId))).for("update");
            if (!offer || offer.purpose !== (input.purpose === "create" ? "create" : "reschedule") || offer.bookingId !== (input.bookingId ?? null) || offer.bookingVersion !== (input.expectedVersion ?? null) || offer.consumedBookingId || +offer.expiresAt <= Date.now())
                throw new CatalogoError(409, "offer_expired", "La oferta no está vigente para esta operación");
            const ps = await tx.select().from(schema.barberOfferProfessional).innerJoin(schema.professional, sql `${schema.professional.organizationId}=${schema.barberOfferProfessional.organizationId} and ${schema.professional.id}=${schema.barberOfferProfessional.professionalId}`).where(scoped(schema.barberOfferProfessional.organizationId, org, eq(schema.barberOfferProfessional.offerId, offer.id)));
            if (ps.length !== 1)
                throw new CatalogoError(422, "professional_required", "Selecciona un profesional concreto antes de confirmar");
            const t = offer.terms as {
                serviceName: string;
                startUtc: string;
                durationMinutes: number;
                priceAmount: string;
            };
            terms = { ...t, professionalId: ps[0]!.professional.id, professionalName: ps[0]!.professional.name };
            expiresAt = offer.expiresAt;
            offerCipher = encryptSecret(input.offerToken);
        }
        else if (input.offerToken)
            throw new CatalogoError(422, "invalid_intent", "La cancelación no usa oferta de otro horario");
        if (p.principal.source !== "whatsapp" && (!simuladorHabilitado() || p.principal.source !== "simulator"))
            throw new CatalogoError(409, "delivery_not_available", "La entrega y confirmación oficial requieren el adaptador de Fase 6");
        await tx.update(i).set({ status: "superseded", updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.conversationId, input.conversationId), inArray(i.status, ["pending_delivery", "awaiting_confirmation", "confirmed"])));
        const token = randomBytes(32).toString("hex"), id = "bi_" + newId("booking"), messageId = newId("message"), summary = resumenTerminos(terms!, input.purpose);
        await tx.insert(schema.message).values({ id: messageId, organizationId: org, conversationId: input.conversationId, direction: "out", type: "text", text: summary + (input.purpose === "cancel" ? " [Sí, cancelar] [No, dejarlo]" : " [Confirmar] [Cambiar]"), waMessageId: p.principal.source === "simulator" ? "sim-out:" + messageId : null, status: p.principal.source === "simulator" ? "sent" : "pending", aiGenerated: p.principal.source === "whatsapp", origin: p.principal.source === "simulator" ? "operator" : "ai" });
        const [row] = await tx.insert(i).values({ id, organizationId: org, conversationId: input.conversationId, contactId: p.contact.id, purpose: input.purpose, offerTokenHash: input.offerToken ? hash(input.offerToken) : null, offerCipher, bookingId: input.bookingId, bookingVersion: input.expectedVersion, status: p.principal.source === "simulator" ? "awaiting_confirmation" : "pending_delivery", summary, terms: terms!, buttonHash: hash(token), buttonCipher: encryptSecret(token), deliveryMessageId: messageId, expiresAt, operationKey: input.operationKey }).returning();
        return publico(row!);
    });
    const p = await principal(org, input.conversationId);
    if (p.principal.source === "whatsapp") {
        await entregarPropuestaWhatsapp(org, input.conversationId, prepared.id);
        const delivered = (await consultarIntenciones(org, input.conversationId, prepared.id)).intents[0]!;
        if (delivered.status === "pending_delivery") throw new CatalogoError(503, "delivery_uncertain", "Entrega del botón pendiente de verificación; no reenviar automáticamente. Solicita atención humana.");
        return delivered;
    }
    return prepared;
}
export async function consultarIntenciones(org: string, conversationId: string, id?: string) { await principal(org, conversationId); const i = schema.barberReservationIntent; const rows = await getDb().select().from(i).where(scoped(i.organizationId, org, eq(i.conversationId, conversationId), id ? eq(i.id, id) : undefined)).orderBy(desc(i.createdAt), desc(i.id)).limit(id ? 1 : 10); if (id && !rows.length)
    throw new CatalogoError(404, "not_found", "Propuesta no encontrada"); return { intents: rows.map(publico) }; }
export async function descartarIntencion(org: string, conversationId: string, id: string) { return getDb().transaction(async (tx) => { await lockNegocio(tx, actorDelCanal(org, conversationId), true); await principalTx(tx, org, conversationId, true); await tx.execute(sql `select set_config('barberia.intent_command','on',true)`); const i = schema.barberReservationIntent; const [row] = await tx.update(i).set({ status: "rejected", updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.id, id), eq(i.conversationId, conversationId), inArray(i.status, ["awaiting_confirmation", "confirmed"]))).returning(); if (!row)
    throw new CatalogoError(409, "invalid_intent", "La propuesta ya no está activa"); return publico(row); }); }
export async function ejecutarIntencion(org: string, conversationId: string, intentId: string, expectedPurpose: "create" | "reschedule" | "cancel", bookingId?: string) {
    await principal(org, conversationId);
    const i = schema.barberReservationIntent, [intent] = await getDb().select().from(i).where(scoped(i.organizationId, org, eq(i.id, intentId), eq(i.conversationId, conversationId)));
    if (!intent || intent.purpose !== expectedPurpose || intent.bookingId !== (bookingId ?? null))
        throw new CatalogoError(404, "not_found", "Propuesta no encontrada para esta acción");
    const guard: GuardiaComando = { before: async (tx) => { const p = await principalTx(tx, org, conversationId, true), [fresh] = await tx.select().from(i).where(scoped(i.organizationId, org, eq(i.id, intent.id))).for("update"); if (!fresh || fresh.contactId !== p.contact.id || fresh.status !== "confirmed" || +fresh.expiresAt <= Date.now())
            throw new CatalogoError(409, "confirmation_required", "Necesitás confirmar la propuesta vigente mediante el botón del canal"); if (fresh.bookingId)
            await reservaPropia(tx, org, conversationId, fresh.bookingId); }, after: async (tx, result) => { await tx.execute(sql `select set_config('barberia.intent_command','on',true)`); await tx.update(i).set({ status: "consumed", consumedBookingId: result.ids[0], updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.id, intent.id))); } };
    const actor = actorDelCanal(org, conversationId), body = { operationKey: intent.operationKey };
    let result;
    if (intent.purpose === "create")
        result = await crearReserva(actor, { ...body, contactId: intent.contactId, offerToken: decryptSecret(intent.offerCipher!) }, undefined, guard);
    else if (intent.purpose === "reschedule")
        result = await moverReserva(actor, intent.bookingId!, { ...body, expectedVersion: intent.bookingVersion!, offerToken: decryptSecret(intent.offerCipher!) }, undefined, guard);
    else
        result = await accionReserva(actor, intent.bookingId!, "cancel", { ...body, expectedVersion: intent.bookingVersion!, reason: "Cancelación confirmada por el titular del canal" }, undefined, guard);
    const b = result.bookings[0]!;
    if (b.contactId !== intent.contactId)
        throw new CatalogoError(404, "not_found", "Reserva no encontrada");
    const canonical = canonico(b);
    return { booking: canonical, replayed: result.replayed, operationKey: intent.operationKey, confirmationText: textoConfirmacion(intent.purpose, b.serviceNameSnapshot ?? "turno", b.professionalNameSnapshot ?? "el equipo", b.scheduledAt.toISOString()) };
}
export async function registrarConsumo(org: string, input: z.infer<typeof consumoCanal>) { await principal(org, input.conversationId, true); if (input.basis === "simulated" && !simuladorHabilitado())
    throw new CatalogoError(403, "forbidden", "Consumo simulado fuera de QA"); const t = schema.barberAiUsage; if (input.occurredAt && Date.parse(input.occurredAt) > Date.now() + 60000)
    throw new CatalogoError(422, "invalid_time", "La fecha de consumo no puede ser futura"); const row = { id: "au_" + newId("message"), organizationId: org, ...input, occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date() }; const [saved] = await getDb().insert(t).values(row).onConflictDoNothing({ target: [t.organizationId, t.operationId] }).returning(); if (!saved) {
    const [old] = await getDb().select().from(t).where(scoped(t.organizationId, org, eq(t.operationId, input.operationId)));
    if (!old || ["conversationId", "provider", "model", "inputTokens", "outputTokens", "result", "basis"].some(k => old[k as keyof typeof old] !== input[k as keyof typeof input]))
        throw new CatalogoError(409, "idempotency_conflict", "La llamada ya fue registrada con otros datos");
} return { recorded: true, replayed: !saved }; }
