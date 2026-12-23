/**
 * Parte 5 — La confirmación de turnos por WhatsApp: lo que no toca la base.
 *
 * Antes del turno (2, 24 o 48 horas, lo elige cada negocio) sale una
 * plantilla aprobada por Meta con dos botones: «Confirmo» y «Necesito
 * cambiar». Es plantilla porque puede salir fuera de las 24 h del último
 * mensaje del cliente.
 */

export const HORAS_CONFIRMACION = [2, 24, 48] as const;
export type HorasConfirmacion = (typeof HORAS_CONFIRMACION)[number];
export const HORAS_POR_DEFECTO: HorasConfirmacion = 24;

export function esHorasConfirmacion(n: unknown): n is HorasConfirmacion {
  return typeof n === "number" && (HORAS_CONFIRMACION as readonly number[]).includes(n);
}

export type RespuestaConfirmacion = "confirmo" | "cambiar";

export const ROTULO_CONFIRMACION: Record<RespuestaConfirmacion, string> = {
  confirmo: "Confirmo",
  cambiar: "Necesito cambiar",
};

/**
 * La plantilla que se le pide a Meta al conectar el número. Las variables:
 * {{1}} el nombre, {{2}} el negocio, {{3}} el día y la hora, {{4}} el
 * servicio y el profesional. Meta no acepta una variable al principio ni al
 * final del cuerpo.
 */
export const PLANTILLA_CONFIRMACION = {
  name: "confirmacion_turno",
  language: "es",
  category: "UTILITY",
  body: "Hola, {{1}}. Te recordamos tu turno en {{2}}:\n\n{{3}}\n{{4}}\n\n¿Venís?",
  examples: ["Juan", "Barbería La Esquina", "Mañana miércoles 23 de diciembre, 14:45", "Corte + barba con Marcos"],
  quickReplies: [ROTULO_CONFIRMACION.confirmo, ROTULO_CONFIRMACION.cambiar],
} as const;

/**
 * ¿Le toca el pedido a este turno ahora? Dentro de la anticipación elegida,
 * todavía en el futuro, y reservado con al menos esa anticipación: un turno
 * reservado más cerca ya tiene su confirmación al reservar.
 */
export function debePedirConfirmacion(
  turno: { scheduledAt: Date; createdAt: Date },
  horas: number,
  ahora: Date
): boolean {
  const ventana = horas * 3600000;
  const falta = +turno.scheduledAt - +ahora;
  return falta > 0 && falta <= ventana && +turno.createdAt <= +turno.scheduledAt - ventana;
}

/** Margen después del cual un pedido sin respuesta deja de estar «esperando». */
export const MINUTOS_SIN_RESPUESTA = 60;

/**
 * El estado de la confirmación en la agenda: «esperando» mientras el pedido
 * salió, no hubo respuesta y falta más de una hora; después, «sin confirmar».
 */
export function esperandoRespuesta(
  pedido: { status: string; response: string | null; scheduledAt: Date } | null | undefined,
  turno: { scheduledAt: Date; attendanceConfirmedAt: Date | null },
  ahora: Date
): boolean {
  if (!pedido || turno.attendanceConfirmedAt) return false;
  return (
    pedido.status === "sent" &&
    !pedido.response &&
    +pedido.scheduledAt === +turno.scheduledAt &&
    +turno.scheduledAt - +ahora > MINUTOS_SIN_RESPUESTA * 60000
  );
}

// ---------- los botones ----------
//
// El dato de cada botón: `barberia:confirmacion:v1:{respuesta}:{turno}:{firma}`.
// La firma ata el negocio, el turno, el horario del pedido y la respuesta:
// si el turno se movió, los botones del pedido viejo ya no valen.

const PREFIJO = "barberia:confirmacion:v1:";

export function payloadConfirmacion(respuesta: RespuestaConfirmacion, bookingId: string, firma: string): string {
  return `${PREFIJO}${respuesta}:${bookingId}:${firma}`;
}

export function leerBotonConfirmacion(
  payload: string | undefined | null
): { respuesta: RespuestaConfirmacion; bookingId: string; firma: string } | null {
  if (!payload || payload.length > 200 || !payload.startsWith(PREFIJO)) return null;
  const m = /^(confirmo|cambiar):([A-Za-z0-9_-]{1,80}):([A-Za-z0-9_-]{32})$/.exec(payload.slice(PREFIJO.length));
  if (!m) return null;
  return { respuesta: m[1] as RespuestaConfirmacion, bookingId: m[2]!, firma: m[3]! };
}

/** El texto que firma el servidor; la llave la pone quien llama. */
export function datoFirmado(org: string, bookingId: string, scheduledAt: Date, respuesta: RespuestaConfirmacion): string {
  return `confirmacion:${org}:${bookingId}:${+scheduledAt}:${respuesta}`;
}

// ---------- los textos ----------

const partes = (d: Date, zona: string) => {
  const f = new Intl.DateTimeFormat("es-PY", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(d);
};

/** 0 hoy, 1 mañana, 2 pasado… en la zona del negocio. */
function diasHasta(d: Date, ahora: Date, zona: string): number {
  const dia = (x: Date) => {
    const [dd, mm, yyyy] = partes(x, zona).split("/").map(Number);
    return Date.UTC(yyyy!, mm! - 1, dd!);
  };
  return Math.round((dia(d) - dia(ahora)) / 86400000);
}

const hora = (d: Date, zona: string) =>
  new Intl.DateTimeFormat("es-PY", { timeZone: zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

const diaLargo = (d: Date, zona: string) =>
  new Intl.DateTimeFormat("es-PY", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }).format(d).replace(",", "");

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Hoy, 14:45» · «Mañana miércoles 23 de diciembre, 14:45» · «Jueves 24 de diciembre, 14:45». */
export function cuandoTurno(d: Date, ahora: Date, zona: string): string {
  const dias = diasHasta(d, ahora, zona);
  if (dias === 0) return `Hoy, ${hora(d, zona)}`;
  if (dias === 1) return `Mañana ${diaLargo(d, zona)}, ${hora(d, zona)}`;
  return `${mayuscula(diaLargo(d, zona))}, ${hora(d, zona)}`;
}

/** «hoy a las 14:45» · «mañana a las 14:45» · «el jueves 24 a las 14:45». */
export function cuandoCorto(d: Date, ahora: Date, zona: string): string {
  const dias = diasHasta(d, ahora, zona);
  if (dias === 0) return `hoy a las ${hora(d, zona)}`;
  if (dias === 1) return `mañana a las ${hora(d, zona)}`;
  const dia = new Intl.DateTimeFormat("es-PY", { timeZone: zona, weekday: "long", day: "numeric" }).format(d).replace(",", "");
  return `el ${dia} a las ${hora(d, zona)}`;
}

/** El primer nombre, o «cliente» si el contacto no tiene nombre. */
export function primerNombre(nombre: string | null | undefined): string {
  const n = (nombre ?? "").trim().split(/\s+/)[0] ?? "";
  return n.slice(0, 40) || "cliente";
}

/** Meta no acepta saltos de línea, tabulaciones ni 4 espacios seguidos en una variable. */
export function variableLimpia(texto: string): string {
  return texto.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, 200);
}

export function variablesConfirmacion(t: {
  nombre: string | null;
  negocio: string;
  inicio: Date;
  servicio: string | null;
  profesional: string | null;
  zona: string;
  ahora: Date;
}): string[] {
  const servicio = `${t.servicio ?? "Turno"}${t.profesional ? ` con ${t.profesional}` : ""}`;
  return [primerNombre(t.nombre), t.negocio, cuandoTurno(t.inicio, t.ahora, t.zona), servicio].map(variableLimpia);
}

export function textoGracias(nombre: string | null, inicio: Date, ahora: Date, zona: string): string {
  return `¡Gracias, ${primerNombre(nombre)}! Te esperamos ${cuandoCorto(inicio, ahora, zona)}.`;
}

export const TEXTO_CAMBIAR =
  "Sin problema. Desde acá podés cambiar el día o la hora, o cancelarlo, hasta 2 horas antes.";
export const TEXTO_CAMBIAR_TARDE =
  "Faltan menos de 2 horas para tu turno, así que ya no se puede cambiar desde la página. Te paso con una persona del equipo.";
export const TEXTO_BOTON_VIEJO =
  "Ese turno ya cambió y ese botón dejó de valer. Si necesitás algo, escribinos por acá.";
export const TEXTO_YA_RESPONDIO = "Ya tenemos tu respuesta, ¡gracias!";
