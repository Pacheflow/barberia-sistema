import { eq, asc, desc, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { decryptSecret } from "@/lib/crypto";
import { CatalogoError } from "@/lib/barberia-error";
import { principalTx, simuladorHabilitado } from "./agente";
import { actorDelCanal, lockNegocio, hash } from "./reservas";
import { armarEvento, firmarCuerpo, CABECERA_FIRMA, CABECERA_DISPATCH, CABECERA_ORG } from "@/server/brains/contract";
import { z } from "zod";
export const simuladorInput = z.discriminatedUnion("action", [
    z.object({ action: z.literal("new"), client: z.enum(["A", "B", "C"]), operationKey: z.string().uuid() }).strict(),
    z.object({ action: z.literal("message"), conversationId: z.string().min(1).max(100), text: z.string().trim().min(1).max(1000), operationKey: z.string().uuid() }).strict(),
    z.object({ action: z.enum(["confirm", "back"]), conversationId: z.string().min(1).max(100), intentId: z.string().min(1).max(100), buttonToken: z.string().regex(/^[a-f0-9]{64}$/), replyToMessageId: z.string().min(1).max(150), operationKey: z.string().uuid() }).strict(),
]);
export async function nuevaSimulacion(org: string, client: string, key: string) { if (!simuladorHabilitado())
    throw new CatalogoError(404, "not_found", "Simulador no habilitado"); return getDb().transaction(async (tx) => { await lockNegocio(tx, { organizationId: org, userId: "simulator", role: "owner" }); const id = "simcv_" + key.replace(/-/g, ""); const [old] = await tx.select().from(schema.conversation).where(scoped(schema.conversation.organizationId, org, eq(schema.conversation.id, id))); if (old)
    return { conversationId: id }; const contactId = newId("contact"), identity = "sim:" + key; await tx.insert(schema.contact).values({ id: contactId, organizationId: org, name: "Cliente simulado " + client, waIdentity: identity, phone: null, nameSource: "manual" }); await tx.insert(schema.conversation).values({ id, organizationId: org, contactId, isTest: true, aiEnabled: true, lastInboundAt: new Date() }); await tx.execute(sql `select set_config('barberia.verified_channel','simulator',true)`); await tx.insert(schema.barberChannelPrincipal).values({ organizationId: org, conversationId: id, contactId, identity, source: "simulator" }); return { conversationId: id }; }); }
export async function leerSimulacion(org: string, id: string) { const p = await getDb().transaction(tx => principalTx(tx, org, id, false, true)), i = schema.barberReservationIntent, m = schema.message; const messages = await getDb().select({ id: m.id, direction: m.direction, text: m.text, type: m.type, createdAt: m.createdAt }).from(m).where(scoped(m.organizationId, org, eq(m.conversationId, id))).orderBy(asc(m.createdAt), asc(m.id)).limit(201); const intents = await getDb().select().from(i).where(scoped(i.organizationId, org, eq(i.conversationId, id))).orderBy(desc(i.createdAt)).limit(10); const buttons = intents.filter(i => i.status === "awaiting_confirmation" && +i.expiresAt > Date.now()).map(i => ({ intentId: i.id, summary: i.summary, expiresAt: i.expiresAt, buttonToken: decryptSecret(i.buttonCipher), replyToMessageId: i.deliveryMessageId })); return { simulation: true, conversationId: id, aiEnabled: p.conversation.aiEnabled, handoff: p.conversation.handoffReason, messages: messages.slice(0, 200), truncated: messages.length > 200, buttons, intents: intents.map(i => ({ id: i.id, status: i.status, purpose: i.purpose, summary: i.summary, consumedBookingId: i.consumedBookingId })) }; }
export async function entradaSimulada(org: string, input: Exclude<z.infer<typeof simuladorInput>, {
    action: "new";
}>) {
    if (!simuladorHabilitado())
        throw new CatalogoError(404, "not_found", "Simulador no habilitado");
    const result = await getDb().transaction(async (tx) => {
        await lockNegocio(tx, actorDelCanal(org, input.conversationId), true);
        const p = await principalTx(tx, org, input.conversationId, true), m = schema.message, i = schema.barberReservationIntent, waId = "sim-in:" + input.operationKey;
        const [old] = await tx.select().from(m).where(scoped(m.organizationId, org, eq(m.waMessageId, waId)));
        if (old) {
            if (old.conversationId !== input.conversationId || old.text !== (input.action === "message" ? input.text : input.action === "confirm" ? "Confirmación de canal" : "Volver sin confirmar"))
                throw new CatalogoError(409, "idempotency_conflict", "El evento ya se utilizó para otro mensaje");
            if (input.action !== "message") {
                const proof = old.interactivePayload as { intentId?: string; tokenHash?: string; action?: string } | null;
                const [intent] = await tx.select({ deliveryMessageId: i.deliveryMessageId }).from(i).where(scoped(i.organizationId, org, eq(i.id, input.intentId), eq(i.conversationId, input.conversationId)));
                if (!proof || proof.intentId !== input.intentId || proof.tokenHash !== hash(input.buttonToken) || proof.action !== input.action || intent?.deliveryMessageId !== input.replyToMessageId)
                    throw new CatalogoError(409, "idempotency_conflict", "El evento ya se utilizó para otra confirmación");
            }
            return { p, message: old };
        }
        await tx.execute(sql `select set_config('barberia.intent_command','on',true)`);
        const id = newId("message");
        let payload: Record<string, string> | null = null;
        const text = input.action === "message" ? input.text : input.action === "confirm" ? "Confirmación de canal" : "Volver sin confirmar";
        let replyTo: string | null = null;
        if (input.action !== "message") {
            const [intent] = await tx.select().from(i).where(scoped(i.organizationId, org, eq(i.id, input.intentId), eq(i.conversationId, input.conversationId))).for("update");
            if (!intent || intent.buttonHash !== hash(input.buttonToken) || intent.deliveryMessageId !== input.replyToMessageId || intent.contactId !== p.contact.id || +intent.expiresAt <= Date.now())
                throw new CatalogoError(409, "invalid_confirmation", "El botón no corresponde a esta propuesta vigente");
            if (["confirmed", "consumed"].includes(intent.status) && input.action === "confirm") {
                const [previous] = await tx.select().from(m).where(scoped(m.organizationId, org, eq(m.id, intent.confirmedMessageId!)));
                return { p, message: previous! };
            }
            if (intent.status !== "awaiting_confirmation")
                throw new CatalogoError(409, "invalid_confirmation", "Esta propuesta ya no acepta confirmaciones");
            const [delivery] = await tx.select().from(m).where(scoped(m.organizationId, org, eq(m.id, intent.deliveryMessageId!)));
            replyTo = delivery!.waMessageId;
            payload = { source: "simulator", intentId: intent.id, tokenHash: hash(input.buttonToken), action: input.action === "confirm" ? "confirm" : "back" };
        }
        const [message] = await tx.insert(m).values({ id, organizationId: org, conversationId: input.conversationId, waMessageId: waId, direction: "in", type: payload ? "interactive" : "text", text, status: "delivered", interactivePayload: payload, replyToWaMessageId: replyTo, createdAt: new Date() }).returning();
        if (input.action === "message")
            await tx.update(i).set({ status: "superseded", updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.conversationId, input.conversationId), inArray(i.status, ["pending_delivery", "awaiting_confirmation", "confirmed"])));
        else
            await tx.update(i).set({ status: input.action === "confirm" ? "confirmed" : "rejected", confirmedMessageId: input.action === "confirm" ? message!.id : null, updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.id, input.intentId)));
        await tx.update(schema.conversation).set({ lastInboundAt: new Date(), lastMessageAt: new Date() }).where(scoped(schema.conversation.organizationId, org, eq(schema.conversation.id, input.conversationId)));
        return { p, message: message! };
    });
    const p = result.p, msg = result.message, [organization] = await getDb().select({ id: schema.organization.id, slug: schema.organization.slug }).from(schema.organization).where(scoped(schema.organization.id, org));
    const dispatchId = "sim-" + msg.id, event = armarEvento({ dispatchId, organization: organization!, conversation: { id: p.conversation.id, channel: "whatsapp", aiEnabled: p.conversation.aiEnabled, windowOpen: true, windowExpiresAt: new Date(Date.now() + 86400000), test: true }, contact: { id: p.contact.id, displayName: p.contact.name, identity: p.contact.waIdentity }, messages: [{ id: msg.id, createdAt: msg.createdAt, type: msg.type, text: msg.text, media: null }], firstMessageAt: msg.createdAt, lastMessageAt: msg.createdAt });
    const url = new URL(process.env.BRAIN_DISPATCH_URL ?? "");
    if (!["nea", "barberia-dev-nea-qa-fase5"].includes(url.hostname) || url.protocol !== "http:" || url.pathname !== "/vocero/dispatch")
        throw new CatalogoError(503, "simulation_dispatch_unavailable", "El destino de Nea no es el entorno de desarrollo permitido");
    const body = JSON.stringify(event);
    try {
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", [CABECERA_FIRMA]: firmarCuerpo(body, process.env.BOT_API_KEY!), [CABECERA_DISPATCH]: dispatchId, [CABECERA_ORG]: org }, body, signal: AbortSignal.timeout(5000) });
        if (!r.ok)
            throw Error("dispatch_rejected");
    }
    catch {
        throw new CatalogoError(503, "simulation_dispatch_unavailable", "El mensaje está guardado pero Nea no confirmó recepción. Reintenta con la misma clave.");
    }
    return { queued: true, messageId: msg.id, dispatchId };
}
