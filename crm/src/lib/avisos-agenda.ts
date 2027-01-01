/**
 * Fase 6 — El aviso flotante de cada operación de la agenda, según la ruta
 * que se llamó. Frases sin género (sirven para «turno» y para «cita»).
 */
const POR_SUFIJO: [RegExp, string][] = [
  [/^\/bookings$/, "Reserva confirmada"],
  [/\/reschedule$/, "Cambio de horario guardado"],
  [/\/attendance$/, "Asistencia confirmada"],
  [/\/no-show$/, "Ausencia registrada"],
  [/\/cancel$/, "Cancelación registrada"],
  [/\/start$/, "Atención en curso"],
  [/\/extend$/, "Atención extendida"],
  [/\/complete$/, "Atención terminada"],
  [/\/correct-outcome$/, "Resultado corregido"],
  [/^\/bookings\/[^/]+\/payment$/, "Cobro registrado"],
  [/^\/payments\/[^/]+\/void$/, "Cobro anulado"],
  [/^\/payments\/[^/]+$/, "Cobro corregido"],
  [/^\/walk-ins$/, "Atención sin turno registrada"],
  [/^\/blocks$/, "Horario bloqueado"],
  [/^\/blocks\/[^/]+\/remove$/, "Bloqueo quitado"],
];

export function avisoDeOperacion(ruta: string): string {
  const limpia = ruta.split("?")[0] ?? ruta;
  return POR_SUFIJO.find(([r]) => r.test(limpia))?.[1] ?? "Listo, quedó guardado.";
}
