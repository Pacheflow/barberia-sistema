import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { decryptSecret } from "@/lib/crypto";
import { botonesBarberia } from "@/lib/barberia-whatsapp";
import { prepareSend, callGraphSend } from "@/server/inbox/send";
import { publish } from "@/server/events/bus";
import { CatalogoError } from "@/lib/barberia-error";
import { actorDelCanal, lockNegocio } from "./reservas";

/** Una sola reclamación durable. No existe reintento ciego del POST a Meta. */
export async function entregarPropuestaWhatsapp(org: string, conversationId: string, intentId: string) {
  const claimed = await getDb().transaction(async tx => {
    await lockNegocio(tx, actorDelCanal(org, conversationId), true);
    const i = schema.barberReservationIntent, m = schema.message;
    const [intent] = await tx.select().from(i).where(scoped(i.organizationId, org, eq(i.id, intentId), eq(i.conversationId, conversationId))).for("update");
    if (!intent || intent.status !== "pending_delivery" || !intent.deliveryMessageId) return null;
    const [message] = await tx.select().from(m).where(scoped(m.organizationId, org, eq(m.id, intent.deliveryMessageId))).for("update");
    if (!message || message.interactivePayload || +intent.expiresAt <= Date.now()) return null;
    await tx.update(m).set({ interactivePayload: { sendState: "claimed" } }).where(scoped(m.organizationId, org, eq(m.id, message.id)));
    return { intent, message };
  });
  if (!claimed) return; // Ya reclamado, enviado, vencido o sustituido.
  try {
    const target = await prepareSend(conversationId, org, true);
    if (target.conversation.channel !== "whatsapp" || !target.conversation.aiEnabled || target.conversation.handoffAt) throw Error("Automatización pausada");
    const interactive = botonesBarberia(intentId, decryptSecret(claimed.intent.buttonCipher), claimed.intent.summary, claimed.intent.purpose);
    const wamid = await callGraphSend(target.credentials!, { messaging_product: "whatsapp", ...target.destinatario, type: "interactive", interactive });
    await getDb().transaction(async tx => {
      await lockNegocio(tx, actorDelCanal(org, conversationId), true);
      await tx.execute(sql`select set_config('barberia.intent_command','on',true)`);
      await tx.update(schema.message).set({ waMessageId: wamid }).where(scoped(schema.message.organizationId, org, eq(schema.message.id, claimed.message.id), sql`${schema.message.waMessageId} is null`));
      // Si llegó antes el botón firmado, ya recuperó esta correlación y avanzó.
      await tx.update(schema.barberReservationIntent).set({ status: "awaiting_confirmation", updatedAt: new Date() }).where(scoped(schema.barberReservationIntent.organizationId, org, eq(schema.barberReservationIntent.id, intentId), eq(schema.barberReservationIntent.status, "pending_delivery")));
      await tx.update(schema.conversation).set({ lastMessageAt: new Date(), updatedAt: new Date() }).where(scoped(schema.conversation.organizationId, org, eq(schema.conversation.id, conversationId)));
    });
    publish(org, { type: "conversation.updated", data: { conversation: { id: conversationId } } });
  } catch {
    // No se sabe si Meta recibió el POST. Conservar capacidad y mensaje para
    // consultar/recuperar; no reenviar ni anunciar éxito. Ningún secreto al log.
    await getDb().update(schema.message).set({ status: "failed", error: "Entrega no verificada. No reenviar automáticamente; revisar la conversación." }).where(scoped(schema.message.organizationId, org, eq(schema.message.id, claimed.message.id), sql`${schema.message.waMessageId} is null`));
    throw new CatalogoError(503, "delivery_uncertain", "No se pudo verificar la entrega del botón. No confirmes por texto ni repitas la reserva; solicita atención humana.");
  }
}
