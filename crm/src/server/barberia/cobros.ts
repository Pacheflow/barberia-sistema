import { eq, asc } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { CatalogoError } from "@/lib/barberia-error";
import { pagoCampos, cobrarInput, corregirPagoInput, anularPagoInput, retrospectivaDias } from "@/lib/barberia-gestion";
import { comando, reservaDe, versionActual, type Actor, type Reserva } from "./reservas";
import { dentroDelAlcance, type Alcance } from "@/lib/auth/permisos";
import type { Tx } from "./horarios";
type Pago = typeof schema.servicePayment.$inferSelect;
async function revision(tx: Tx, actor: Actor, action: typeof schema.paymentRevision.$inferInsert.action, before: Pago | null, after: Pago, reason: string, clock: Date) { await tx.insert(schema.paymentRevision).values({ id: "pr_" + newId("bookingEvent"), organizationId: actor.organizationId, paymentId: after.id, version: after.version, action, actorId: actor.userId, reason, before, after, recordedAt: clock }); }
function validar(b: Reserva, input: z.infer<typeof pagoCampos>, clock: Date) {
    if (b.kind !== "session" || b.status !== "realizada" || b.isTest || !b.actualEndedAt)
        throw new CatalogoError(409, "not_completed", "Solo se cobra una atención realizada con fin real");
    const paid = new Date(input.paidAt);
    if (+paid < +b.actualEndedAt || +paid > +clock || +paid < +clock - retrospectivaDias() * 86400000)
        throw new CatalogoError(422, "invalid_payment_time", "El pago debe ser posterior al servicio, no futuro y dentro del límite retrospectivo");
    if (!b.priceAmountSnapshot || BigInt(b.priceAmountSnapshot) === 0n)
        throw new CatalogoError(422, "complimentary", "Una cortesía no necesita un pago ficticio");
    if (BigInt(input.amount) !== BigInt(b.priceAmountSnapshot) && !input.adjustmentReason)
        throw new CatalogoError(422, "adjustment_required", "Indica el motivo del descuento o ajuste frente al precio acordado");
}
export async function crearCobroTx(tx: Tx, actor: Actor, b: Reserva, input: z.infer<typeof pagoCampos>, clock: Date) {
    validar(b, input, clock);
    const p = schema.servicePayment;
    const [old] = await tx.select().from(p).where(scoped(p.organizationId, actor.organizationId, eq(p.bookingId, b.id))).for("update");
    if (old)
        throw new CatalogoError(409, "payment_exists", "Ya existe un cobro lógico. Corrígelo o revalida el anulado desde su historial.");
    const [after] = await tx.insert(p).values({ id: "sp_" + newId("booking"), organizationId: actor.organizationId, bookingId: b.id, amount: input.amount, method: input.method, adjustmentReason: input.adjustmentReason, paidAt: new Date(input.paidAt), actorId: actor.userId, createdAt: clock, updatedAt: clock }).returning();
    await revision(tx, actor, "create", null, after!, input.adjustmentReason || "Cobro registrado", clock);
    return after!;
}
export async function cobrar(actor: Actor, id: string, input: z.infer<typeof cobrarInput>, now?: Date) { return comando(actor, "payment", input.operationKey, { id, ...input }, async (tx) => { const b = await reservaDe(tx, actor, id, true); versionActual(b, input.expectedVersion); await crearCobroTx(tx, actor, b, input, now ?? new Date()); return { ids: [b.id], changed: true }; }); }
export async function editarCobro(actor: Actor, id: string, input: z.infer<typeof corregirPagoInput> | z.infer<typeof anularPagoInput>, action: "correct" | "void", now?: Date) {
    return comando(actor, "payment-" + action, input.operationKey, { id, ...input }, async (tx) => {
        const p = schema.servicePayment;
        const [ref] = await tx.select().from(p).where(scoped(p.organizationId, actor.organizationId, eq(p.id, id)));
        if (!ref)
            throw new CatalogoError(404, "not_found", "Cobro no encontrado");
        const b = await reservaDe(tx, actor, ref.bookingId, true);
        const [before] = await tx.select().from(p).where(scoped(p.organizationId, actor.organizationId, eq(p.id, id))).for("update");
        if (before!.version !== input.expectedVersion)
            throw new CatalogoError(409, "version_conflict", "El cobro cambió. Actualiza su detalle");
        const clock = now ?? new Date();
        let values: Partial<typeof p.$inferInsert> = { version: before!.version + 1, updatedAt: clock, actorId: actor.userId, correctionReason: input.reason };
        let event: typeof schema.paymentRevision.$inferInsert.action = "void";
        if (action === "void") {
            if (before!.status !== "valid")
                throw new CatalogoError(409, "already_voided", "El cobro ya está anulado");
            values.status = "voided";
        }
        else {
            if (!("amount" in input))
                throw new CatalogoError(422, "invalid_payment", "Faltan datos del cobro");
            if (before!.status === "voided" && !input.revalidate)
                throw new CatalogoError(409, "revalidation_required", "Confirma explícitamente la revalidación del mismo cobro");
            validar(b, input, clock);
            values = { ...values, amount: input.amount, method: input.method, paidAt: new Date(input.paidAt), adjustmentReason: input.adjustmentReason, status: "valid" };
            event = before!.status === "voided" ? "revalidate" : "correct";
        }
        const [after] = await tx.update(p).set(values).where(scoped(p.organizationId, actor.organizationId, eq(p.id, id))).returning();
        await revision(tx, actor, event, before!, after!, input.reason, clock);
        return { ids: [b.id], changed: true };
    });
}
/** Parte 3 — Con alcance de profesional, solo el historial de cobros de sus turnos. */
export async function historialCobro(org: string, id: string, alcance: Alcance = { tipo: "negocio" }) { return getDb().transaction(async (tx) => { const p = schema.servicePayment, r = schema.paymentRevision; const [payment] = await tx.select().from(p).where(scoped(p.organizationId, org, eq(p.id, id))); if (!payment)
    throw new CatalogoError(404, "not_found", "Cobro no encontrado");
    if (alcance.tipo === "profesional") { const [b] = await tx.select({ professionalId: schema.booking.professionalId }).from(schema.booking).where(scoped(schema.booking.organizationId, org, eq(schema.booking.id, payment.bookingId))); if (!dentroDelAlcance(alcance, b?.professionalId)) throw new CatalogoError(404, "not_found", "Cobro no encontrado"); } const history = await tx.select().from(r).where(scoped(r.organizationId, org, eq(r.paymentId, id))).orderBy(asc(r.version)); return { payment, history }; }, { isolationLevel: "repeatable read", accessMode: "read only" }); }
