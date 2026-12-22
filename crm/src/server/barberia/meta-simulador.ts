/** Arnés visible local. No es una entrada alternativa habilitable en un negocio real. */
import { createHmac } from "node:crypto";
import { z } from "zod";
import { eq, asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { decryptSecret } from "@/lib/crypto";
import { CatalogoError } from "@/lib/barberia-error";
import { leerSimulacion } from "./simulador";
import { principal } from "./agente";
export function metaSimuladorHabilitado() {
  try {
    const db = new URL(process.env.DATABASE_URL ?? ""), app = new URL(process.env.APP_BASE_URL ?? ""), graph = new URL(process.env.META_GRAPH_BASE_URL ?? "");
    return process.env.NODE_ENV !== "production" && process.env.WA_MOCK_ENABLED === "true" && process.env.BARBERIA_META_SIMULATOR === "on" && process.env.BARBERIA_AGENT === "on" && process.env.BARBERIA_CATALOGO === "on" && db.hostname === "postgres" && db.pathname === "/barberia_fase5_meta_http_test" && ["localhost", "127.0.0.1"].includes(app.hostname) && graph.origin === "http://meta-mock:3100" && process.env.META_APP_SECRET?.startsWith("qa-meta-only-") === true;
  } catch { return false; }
}
export const metaSimInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new"), client: z.enum(["A", "B", "C"]), operationKey: z.string().uuid() }).strict(),
  z.object({ action: z.literal("message"), conversationId: z.string().min(1).max(100), text: z.string().trim().min(1).max(1000), operationKey: z.string().uuid() }).strict(),
  z.object({ action: z.enum(["confirm", "back"]), conversationId: z.string().min(1).max(100), intentId: z.string().min(1).max(100), operationKey: z.string().uuid() }).strict(),
]);
export async function estadoMetaSimulado(org: string, id: string) {
  const p = await principal(org, id, true);
  if (p.principal.source !== "whatsapp" || !p.contact.waIdentity.startsWith("bsuid:qa-meta-")) throw new CatalogoError(404, "not_found", "Conversación QA no encontrada");
  const s = await leerSimulacion(org, id);
  return { ...s, contactId: p.contact.id, buttons: s.buttons.map(b => ({ intentId: b.intentId, summary: b.summary, expiresAt: b.expiresAt })), simulation: true, provider: "Meta simulado / Nea determinista" };
}
export async function entradaMetaSimulada(org: string, input: z.infer<typeof metaSimInput>) {
  if (!metaSimuladorHabilitado()) throw new CatalogoError(404, "not_found", "QA Meta deshabilitado");
  let identity = input.action === "new" ? "qa-meta-" + input.client.toLowerCase() : "", text = "Hola, quiero consultar los servicios", extra = {};
  if (input.action === "new") {
    const c = schema.conversation, ct = schema.contact;
    const [existing] = await getDb().select({ id: c.id }).from(c).innerJoin(ct, eq(ct.id, c.contactId)).where(scoped(c.organizationId, org, eq(ct.waIdentity, "bsuid:" + identity))).limit(1);
    if (existing) { await estadoMetaSimulado(org, existing.id); return { conversationId: existing.id, received: false, reopened: true }; }
  }
  if (input.action !== "new") {
    const p = await principal(org, input.conversationId, true);
    await estadoMetaSimulado(org, input.conversationId);
    identity = p.contact.waIdentity.slice("bsuid:".length);
    if (input.action === "message") text = input.text;
    else {
      const i = schema.barberReservationIntent, m = schema.message;
      const [intent] = await getDb().select().from(i).where(scoped(i.organizationId, org, eq(i.id, input.intentId), eq(i.conversationId, input.conversationId)));
      if (!intent?.deliveryMessageId) throw new CatalogoError(409, "not_delivered", "Propuesta no entregada");
      const [delivery] = await getDb().select().from(m).where(scoped(m.organizationId, org, eq(m.id, intent.deliveryMessageId)));
      if (!delivery?.waMessageId) throw new CatalogoError(409, "not_delivered", "Entrega no verificada");
      text = "";
      extra = { type: "interactive", text: undefined, context: { id: delivery.waMessageId }, interactive: { type: "button_reply", button_reply: { id: `barberia:v1:${input.action}:${intent.id}:${decryptSecret(intent.buttonCipher)}`, title: input.action === "confirm" ? "Confirmar" : "Volver" } } };
    }
  }
  const [cred] = await getDb().select({ phone: schema.metaCredentials.phoneNumberId, waba: schema.metaCredentials.wabaId }).from(schema.metaCredentials).where(scoped(schema.metaCredentials.organizationId, org));
  if (!cred || !cred.phone.startsWith("qa-meta-") || !cred.waba.startsWith("qa-meta-")) throw new CatalogoError(409, "not_configured", "Solo credenciales ficticias QA");
  const payload = { object: "whatsapp_business_account", entry: [{ id: cred.waba, changes: [{ field: "messages", value: { metadata: { phone_number_id: cred.phone }, contacts: [{ user_id: identity, profile: { name: "Cliente QA Meta " + identity.slice(-4) } }], messages: [{ from_user_id: identity, id: "wamid.qa-meta:" + input.operationKey, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text }, ...extra }] } }] }] };
  const raw = JSON.stringify(payload), signature = "sha256=" + createHmac("sha256", process.env.META_APP_SECRET!).update(raw).digest("hex");
  // Solo loopback del MISMO proceso; no acepta URL/destino del navegador.
  const base = process.env.BARBERIA_META_CORE_URL === "http://barberia-meta-core:3000" ? "http://barberia-meta-core:3000" : "http://127.0.0.1:3000";
  const url = `${base}/api/webhooks/wa/${encodeURIComponent(process.env.META_WEBHOOK_VERIFY_TOKEN!)}`;
  let r: Response;
  try {
    r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": signature }, body: raw, signal: AbortSignal.timeout(45000) });
  } catch {
    throw new CatalogoError(503, "processing_pending", "No se verificó la recepción del evento QA. Revisá el hilo antes de repetir; todavía no se confirma ninguna reserva.");
  }
  if (!r.ok) throw new CatalogoError(503, "webhook_rejected", "El webhook QA rechazó el evento firmado");
  if (input.action !== "new") return { conversationId: input.conversationId, received: true };
  for (let n = 0; n < 30; n++) {
    const c = schema.conversation, ct = schema.contact;
    const [found] = await getDb().select({ id: c.id }).from(c).innerJoin(ct, eq(ct.id, c.contactId)).where(scoped(c.organizationId, org, eq(ct.waIdentity, "bsuid:" + identity))).orderBy(asc(c.createdAt)).limit(1);
    if (found) return { conversationId: found.id, received: true };
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new CatalogoError(503, "processing_pending", "Evento guardado; procesamiento pendiente. No repetir con otra clave.");
}
