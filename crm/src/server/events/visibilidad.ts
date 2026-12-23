import { puede, rolDe } from "@/lib/auth/permisos";
import type { SseEvent } from "./bus";

/**
 * Parte 3 — Qué eventos del SSE recibe cada persona. El bus es por negocio;
 * este filtro, por rol: nadie recibe lo que su rol no puede ver.
 *
 * - Bandeja (mensajes, conversaciones, notas): quien tiene `whatsapp`.
 * - Agenda: quien ve todas las agendas. Un profesional, solo sus turnos;
 *   todos si el dueño encendió «ver la grilla de los demás» (el aviso es
 *   solo un id: los datos los recorta la API).
 * - Laboratorio: quien configura.
 * - Finanzas: dueño, administración y Recepción (el aviso no trae datos).
 * - `access.changed` es interno: nunca sale.
 */
export type VisorSse = {
  userId: string;
  role: string;
  professionalId?: string | null;
  verOtros: boolean;
};

export async function eventoVisiblePara(
  visor: VisorSse,
  evento: SseEvent,
  profesionalDelTurno: (bookingId: string) => Promise<string | null>
): Promise<boolean> {
  switch (evento.type) {
    case "message.new":
    case "message.status":
    case "message.media":
    case "conversation.updated":
    case "conversation.deleted":
    case "note.new":
    case "note.deleted":
      return puede(visor.role, "whatsapp");
    case "booking.updated":
      if (puede(visor.role, "agenda.todas")) return true;
      if (!puede(visor.role, "agenda.operar") || !visor.professionalId) return false;
      if (visor.verOtros) return true;
      return (await profesionalDelTurno(evento.data.bookingId)) === visor.professionalId;
    // Parte 6 — sin datos: solo avisa que hay que volver a pedir (la API recorta por rol).
    case "finanzas.updated":
      return puede(visor.role, "finanzas.ver") || rolDe(visor.role) === "recepcion";
    case "lab.run":
      return puede(visor.role, "config");
    case "access.changed":
      return false;
    default:
      return false;
  }
}
