import { apiError } from "@/lib/api";
import { requireBotKey } from "@/server/bot/auth";
import { agendaDisabledResponse, agendaEnabled } from "@/server/agenda/flag";

export const dynamic = "force-dynamic";

/**
 * Sonda de agenda para Nea. El motor de agenda viejo de Vocero se podó; la
 * agenda es la de la barbería (`/api/bot/barberia/v1`). Nea igual pregunta
 * aquí si «hay agenda» (`sondear_agenda` en nea/app/crm.py):
 *
 * - modo agendamiento apagado → 404 VACÍO: Nea entiende «este CRM no agenda»;
 * - encendido → 409 con el sobre de error del CRM: la agenda existe, pero se
 *   opera por el contrato `barberia_agenda_v1`, nunca por esta ruta.
 *
 * Si esta ruta desaparece, Nea deja de ofrecer reservas: no borrarla mientras
 * Nea sondee así.
 */
export async function GET(req: Request) {
  if (!agendaEnabled()) return agendaDisabledResponse();
  const denied = requireBotKey(req);
  if (denied) return denied;
  return apiError(
    409,
    "barber_agenda_pending",
    "La agenda se opera por el contrato barberia_agenda_v1 (/api/bot/barberia/v1)."
  );
}
