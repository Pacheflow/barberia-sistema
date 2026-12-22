import { getEnv } from "@/lib/env";
import { isValidSignature, isValidWebhookToken } from "@/server/inbox/webhook";
import { recibirEvento } from "@/server/webhooks/recibir";
import { cargaMeta, destinoMeta, sobreMeta } from "@/server/whatsapp/entrada-segura";

/**
 * Webhook público de WhatsApp (contrato webhook.md).
 * Capa 1: el segmento [webhookToken] debe coincidir (si no → 404 sin efectos).
 * Capa 2: firma x-hub-signature-256 obligatoria sobre bytes originales.
 * 047: tras validar, el evento se guarda ANTES de responder 200 y se procesa
 * fuera de la ruta; si falla, el barrido lo reintenta. Si no se pudo guardar,
 * 503 para que Meta reintente (`src/server/webhooks/recibir.ts`).
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ webhookToken: string }> };

export async function GET(req: Request, { params }: Params) {
  const { webhookToken } = await params;
  const env = getEnv();
  if (!isValidWebhookToken(webhookToken, env.META_WEBHOOK_VERIFY_TOKEN)) {
    return new Response(null, { status: 404 });
  }

  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token !== null && isValidWebhookToken(token, env.META_WEBHOOK_VERIFY_TOKEN) && challenge !== null && challenge.length <= 1000) {
    return new Response(challenge ?? "", { status: 200 });
  }
  return new Response(null, { status: 403 });
}

export async function POST(req: Request, { params }: Params) {
  const { webhookToken } = await params;
  const env = getEnv();
  if (!isValidWebhookToken(webhookToken, env.META_WEBHOOK_VERIFY_TOKEN)) {
    return new Response(null, { status: 404 });
  }

  if (!env.META_APP_SECRET) return Response.json({ error: "webhook_no_configurado" }, { status: 503 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > 1024 * 1024) return new Response(null, { status: 413 });
  const rawBody = new TextDecoder("utf-8", { fatal: true });
  const signature = req.headers.get("x-hub-signature-256");
  if (!isValidSignature(bytes, signature, env.META_APP_SECRET, true)) {
    return new Response(null, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = cargaMeta.parse(JSON.parse(rawBody.decode(bytes)));
  } catch {
    return Response.json({ received: false }, { status: 400 });
  }

  try {
    const organizationId = await destinoMeta(cargaMeta.parse(payload));
    if (!organizationId) return new Response(null, { status: 404 });
    const text = new TextDecoder().decode(bytes);
    return recibirEvento("whatsapp", payload, text, "webhook", sobreMeta(text, signature!, organizationId));
  } catch {
    return Response.json({ received: false }, { status: 503 });
  }
}
