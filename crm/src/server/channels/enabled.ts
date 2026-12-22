import type { Channel } from "@/lib/channels";

/**
 * Qué canales están encendidos. El sistema es solo de WhatsApp: Instagram,
 * Messenger y TikTok se podaron (el tipo `Channel` los conserva solo porque
 * la columna de la base los admite y puede haber filas viejas).
 */
const SOLO_WHATSAPP: ReadonlySet<Channel> = new Set<Channel>(["whatsapp"]);

export function enabledChannels(): Set<Channel> {
  return new Set(SOLO_WHATSAPP);
}

export function isChannelEnabled(channel: Channel): boolean {
  return enabledChannels().has(channel);
}

/**
 * Respuesta para una superficie de un canal apagado. 404 y no 403 a
 * propósito: si el canal no está encendido, ese endpoint no existe en esta
 * instancia — no hay nada que revelar sobre él.
 */
export function channelDisabledResponse(): Response {
  return new Response(null, { status: 404 });
}
