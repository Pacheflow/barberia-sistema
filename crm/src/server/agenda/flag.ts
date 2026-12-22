/**
 * Si esta instalación tiene agenda.
 *
 * Antes era la bandera `AGENDA` del motor de agenda de Vocero (Google y Zoom),
 * que se podó. La agenda que queda es la del modo agendamiento (barbería y
 * demás rubros), así que existe si y solo si `BARBERIA_CATALOGO=on`.
 */

/** Valores que cuentan como "encendida". Cualquier otra cosa, apagada. */
const ON_VALUES = new Set(["on", "1", "true", "si", "sí", "yes"]);

export function parseAgendaFlag(raw: string | undefined): boolean {
  return ON_VALUES.has((raw ?? "").trim().toLowerCase());
}

/** Misma regla que `catalogoEnabled()` en `server/barberia/http.ts`. */
export function agendaEnabled(): boolean {
  return process.env.BARBERIA_CATALOGO === "on";
}

/**
 * Respuesta para una superficie de agenda apagada. 404 y no 403 a propósito:
 * si la agenda no está encendida, ese endpoint no existe en esta instancia.
 */
export function agendaDisabledResponse(): Response {
  return new Response(null, { status: 404 });
}
