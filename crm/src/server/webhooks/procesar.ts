import type { WebhookPayload } from "@/server/inbox/webhook";
import { processEchoesValue, processMessagesValue } from "@/server/inbox/ingest";
import { processTemplateStatusValue } from "@/server/whatsapp/template-events";
import { lanzarFalloDePrueba } from "@/server/dev/webhook-fallo";
import { abrirSobreMeta, destinoMeta } from "@/server/whatsapp/entrada-segura";
import type { FuenteWebhook } from "./eventos";

/**
 * 047 — Quién procesa cada evento guardado. Antes cada ruta llamaba a su
 * procesador dentro de un `after()`; ahora lo llaman igual la ruta (en el
 * caso normal) y el barrido (al reintentar), así que vive en un solo lugar.
 *
 * Lanza si el procesamiento falla: eso es lo que hace que se reintente. Lo
 * que la ingesta descarta a propósito (un tipo no soportado, un mensaje sin
 * identidad) no lanza y no se reintenta.
 */
export async function procesarFuente(
  fuente: FuenteWebhook,
  payload: unknown,
  organizationId?: string
): Promise<void> {
  // Solo con mocks: el arnés E2E inyecta fallos aquí (no-op en producción).
  lanzarFalloDePrueba();
  switch (fuente) {
    case "whatsapp": {
      if (payload && typeof payload === "object" && "metaFirmadoV1" in payload) {
        const s = abrirSobreMeta(payload, organizationId);
        if (await destinoMeta(s.payload) !== s.organizationId) throw Error("Receptor Meta cambió");
        return procesarWhatsapp(s.payload as WebhookPayload, true);
      }
      // Histórico: sirve para la bandeja, jamás crea autoridad Barbería.
      return procesarWhatsapp(payload as WebhookPayload);
    }
    default:
      // Instagram, Messenger y Zernio se podaron: un evento viejo de esas
      // fuentes se descarta sin reintento.
      return;
  }
}

/** El cuerpo de un webhook de WhatsApp: mensajes, echos de coexistence y estados de plantillas. */
async function procesarWhatsapp(payload: WebhookPayload, verified = false): Promise<void> {
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (!change.value) continue;
      if (change.field === "messages") {
        await processMessagesValue(change.value, verified);
      } else if (change.field === "smb_message_echoes") {
        // 008: mensajes enviados a mano desde la app del teléfono (coexistence)
        await processEchoesValue(change.value);
      } else if (change.field === "message_template_status_update") {
        await processTemplateStatusValue(entry.id ?? null, change.value);
      }
      // otros fields: ignorar sin error
    }
  }
}
