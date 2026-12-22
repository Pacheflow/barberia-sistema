import { z } from "zod";
import { getCredentialsByPhoneNumberId, getCredentialsByWabaId } from "./credentials";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { isValidSignature } from "@/server/inbox/webhook";

const id = z.string().min(1).max(200);
const mensaje = z.object({ id, type: id, timestamp: z.string().regex(/^\d{1,12}$/), from: id.optional(), from_user_id: id.optional(), text: z.object({ body: z.string().max(10000) }).optional(), context: z.object({ id: id.optional(), from: id.optional() }).passthrough().optional(), interactive: z.object({ type: id.optional(), button_reply: z.object({ id, title: z.string().max(100) }).optional() }).passthrough().optional() }).passthrough();
export const cargaMeta = z.object({ object: z.literal("whatsapp_business_account"), entry: z.array(z.object({ id, changes: z.array(z.object({ field: id, value: z.object({ metadata: z.object({ phone_number_id: id }).passthrough().optional(), contacts: z.array(z.object({ wa_id: id.optional(), user_id: id.optional(), profile: z.object({ name: z.string().max(500).optional() }).passthrough().optional() }).passthrough()).max(100).optional(), messages: z.array(mensaje).max(100).optional(), statuses: z.array(z.object({ id, status: id, timestamp: z.string().regex(/^\d{1,12}$/) }).passthrough()).max(100).optional() }).passthrough() })).max(100) })).min(1).max(100) }).passthrough();

/** No elegir el primer tenant de un lote mixto. El WABA también debe coincidir. */
export async function destinoMeta(payload: z.infer<typeof cargaMeta>): Promise<string | null> {
  const orgs = new Set<string>();
  for (const e of payload.entry) for (const c of e.changes) {
    const phone = c.value.metadata?.phone_number_id;
    const cred = phone ? await getCredentialsByPhoneNumberId(phone) : await getCredentialsByWabaId(e.id);
    if (!cred || cred.wabaId !== e.id || (c.field === "messages" && !phone)) return null;
    orgs.add(cred.organizationId);
  }
  return orgs.size === 1 ? [...orgs][0]! : null;
}

/** El token del botón no queda en claro dentro del payload durable. */
export function sobreMeta(rawBody: string, signature: string, organizationId: string) {
  return { metaFirmadoV1: encryptSecret(JSON.stringify({ rawBody, signature, organizationId })) };
}
export function abrirSobreMeta(value: unknown, organizationId?: string) {
  const s = z.object({ metaFirmadoV1: z.object({ cipher: z.string(), iv: z.string(), tag: z.string() }).strict() }).strict().parse(value);
  const inner = z.object({ rawBody: z.string(), signature: z.string(), organizationId: id }).strict().parse(JSON.parse(decryptSecret(s.metaFirmadoV1)));
  if ((organizationId && inner.organizationId !== organizationId) || !isValidSignature(inner.rawBody, inner.signature, process.env.META_APP_SECRET, true)) throw Error("Evento Meta no autenticado");
  return { payload: cargaMeta.parse(JSON.parse(inner.rawBody)), organizationId: inner.organizationId };
}
