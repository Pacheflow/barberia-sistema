import { eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { leerBotonBarberia, leerBotonMenu } from "@/lib/barberia-whatsapp";
import { getOrCreateContactByIdentity, type ResolvedIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation, serializeMessage } from "@/server/inbox/ingest";
import { encolarDespacho } from "@/server/dispatch/outbox";
import { iniciarWorker, programarTanda } from "@/server/dispatch/worker";
import { despachoActivo } from "@/server/brains/config";
import { publish } from "@/server/events/bus";
import { actorDelCanal, lockNegocio, hash } from "./reservas";
import { responderMenu } from "./menu-whatsapp";
import type { WebhookMessage } from "@/server/inbox/webhook";

/** Solo se llama desde el procesador del sobre cifrado y firmado, nunca desde bot/LLM. */
export async function entradaWhatsappBarberia(org: string, identity: ResolvedIdentity, msg: WebhookMessage, text: string | null, type: string) {
  const resolved = await getOrCreateContactByIdentity(org, identity);
  const conv = await getOrCreateConversation(org, resolved.contact.id, { channel: "whatsapp" });
  const time = new Date(Number(msg.timestamp) * 1000);
  // Parte 5 — «Mis reservas» / «Hablar con alguien» del menú de Medio: los
  // contesta el CRM, no la IA.
  const menu = msg.type === "interactive" && msg.interactive?.type === "button_reply" ? leerBotonMenu(msg.interactive.button_reply?.id) : null;
  if (!Number.isFinite(+time) || +time > Date.now() + 60000) throw Error("Fecha Meta inválida");
  const result = await getDb().transaction(async tx => {
    await lockNegocio(tx, actorDelCanal(org, conv.id), true);
    const c = schema.conversation, p = schema.barberChannelPrincipal, m = schema.message, i = schema.barberReservationIntent;
    const [fresh] = await tx.select().from(c).where(scoped(c.organizationId, org, eq(c.id, conv.id))).for("update");
    const [contact] = await tx.select().from(schema.contact).where(scoped(schema.contact.organizationId, org, eq(schema.contact.id, resolved.contact.id))).for("update");
    const [old] = await tx.select().from(m).where(eq(m.waMessageId, msg.id));
    if (old) {
      if (old.organizationId !== org || old.conversationId !== conv.id) throw Error("Identificador Meta en otro contexto");
      const proof = old.interactivePayload as { intentId?: string; tokenHash?: string; action?: string } | null;
      const button = msg.type === "interactive" ? leerBotonBarberia(msg.interactive?.button_reply?.id) : null;
      if (proof ? !button || proof.intentId !== button.intentId || proof.tokenHash !== hash(button.token) || proof.action !== button.action || old.replyToWaMessageId !== msg.context?.id : old.text !== text) throw Error("Mensaje Meta repetido con contenido diferente");
      return null;
    }
    if (!fresh || !contact || fresh.isTest || fresh.channel !== "whatsapp") throw Error("Canal incoherente");
    const [principal] = await tx.select().from(p).where(scoped(p.organizationId, org, eq(p.conversationId, conv.id)));
    // Una coincidencia manual de teléfono no prueba la propiedad de la historia.
    // La identidad exacta o un BSUID adquirido previamente por el canal sí son estables.
    const exact = contact.waIdentity === identity.identity || Boolean(identity.waUserId && contact.waUserId === identity.waUserId);
    const verified = exact && !contact.archivedAt && (resolved.isNew || principal?.source === "whatsapp" && principal.contactId === contact.id && principal.identity === contact.waIdentity);
    if (verified && !principal) {
      await tx.execute(sql`select set_config('barberia.verified_channel','whatsapp',true)`);
      await tx.insert(p).values({ organizationId: org, conversationId: conv.id, contactId: contact.id, identity: contact.waIdentity, source: "whatsapp" });
    }
    const reply = msg.type === "interactive" && msg.interactive?.type === "button_reply" ? leerBotonBarberia(msg.interactive.button_reply?.id) : null;
    let proof: Record<string, string> | null = null;
    let valid = false, repeated = false;
    await tx.execute(sql`select set_config('barberia.intent_command','on',true)`);
    if (verified && fresh.aiEnabled && !fresh.handoffAt && reply) {
      const [intent] = await tx.select().from(i).where(scoped(i.organizationId, org, eq(i.id, reply.intentId), eq(i.conversationId, conv.id))).for("update");
      if (intent && intent.contactId === contact.id && intent.buttonHash === hash(reply.token) && +intent.expiresAt > Date.now() && intent.deliveryMessageId && msg.context?.id) {
        const [delivery] = await tx.select().from(m).where(scoped(m.organizationId, org, eq(m.id, intent.deliveryMessageId), eq(m.conversationId, conv.id))).for("update");
        const claimed = (delivery?.interactivePayload as { sendState?: string } | null)?.sendState === "claimed";
        // Acuse perdido: el remitente auténtico y la capacidad entregada prueban
        // el wamid. Nunca se acepta solo un context.id arbitrario.
        if (delivery && (delivery.waMessageId === msg.context.id || !delivery.waMessageId && claimed) && ["pending_delivery", "awaiting_confirmation", "confirmed", "consumed"].includes(intent.status)) {
          if (!delivery.waMessageId) await tx.update(m).set({ waMessageId: msg.context.id, status: "delivered", error: null }).where(scoped(m.organizationId, org, eq(m.id, delivery.id)));
          if (intent.status === "pending_delivery") await tx.update(i).set({ status: "awaiting_confirmation", updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.id, intent.id)));
          valid = intent.status === "pending_delivery" || intent.status === "awaiting_confirmation";
          repeated = ["confirmed", "consumed"].includes(intent.status);
          proof = { source: "whatsapp", intentId: intent.id, tokenHash: intent.buttonHash, action: reply.action };
        }
      }
    }
    const id = newId("message");
    const [message] = await tx.insert(m).values({ id, organizationId: org, conversationId: conv.id, waMessageId: msg.id, direction: "in", type: proof ? "interactive" : type, text: proof ? reply!.action === "confirm" ? "Confirmación de canal" : "Volver sin confirmar" : text, status: "delivered", interactivePayload: proof, replyToWaMessageId: msg.context?.id ?? null, waTimestamp: time }).returning();
    if (valid && reply) await tx.update(i).set({ status: reply.action === "confirm" ? "confirmed" : "rejected", confirmedMessageId: reply.action === "confirm" ? id : null, updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.id, reply.intentId)));
    // Un evento viejo fuera de orden no revoca una propuesta posterior.
    if (!reply) await tx.update(i).set({ status: "superseded", updatedAt: new Date() }).where(scoped(i.organizationId, org, eq(i.conversationId, conv.id), inArray(i.status, ["pending_delivery", "awaiting_confirmation", "confirmed"]), sql`date_trunc('second',${i.createdAt}) <= ${time.toISOString()}`));
    await tx.update(c).set({ lastInboundAt: sql`greatest(${c.lastInboundAt},${time.toISOString()})`, lastMessageAt: sql`greatest(${c.lastMessageAt},${time.toISOString()})`, unreadCount: sql`${c.unreadCount}+1`, ...(!verified ? { aiEnabled: false, handoffAt: new Date(), handoffReason: "error" as const } : {}), updatedAt: new Date() }).where(scoped(c.organizationId, org, eq(c.id, conv.id)));
    const [profile] = await tx.select({ enabled: schema.agentProfile.enabled }).from(schema.agentProfile).where(scoped(schema.agentProfile.organizationId, org));
    let wake: Date | null = null;
    // Botón inválido: conservarlo en bandeja, sin presentarlo a Nea como una
    // confirmación ni permitir que el rótulo autorice otra operación.
    const invalidButton = Boolean(reply && !valid && !repeated);
    if (verified && fresh.aiEnabled && !fresh.handoffAt && profile?.enabled && despachoActivo() && !repeated && !invalidButton && !menu) wake = (await encolarDespacho({ organizationId: org, conversationId: conv.id, messageIds: [id] }, tx)).notBefore;
    return { message: message!, wake, menu: verified && fresh.aiEnabled && !fresh.handoffAt ? menu : null };
  });
  if (result) {
    publish(org, { type: "message.new", data: { conversationId: conv.id, message: serializeMessage(result.message) } });
    publish(org, { type: "conversation.updated", data: { conversation: { id: conv.id } } });
    if (result.wake) { iniciarWorker(); programarTanda(result.wake); }
    if (result.menu) await responderMenu(org, conv.id, result.menu).catch(e => console.warn(`[barberia] respuesta del menú sin enviar (${result.menu}): ${e instanceof Error ? e.message : "error"}`));
  }
}
