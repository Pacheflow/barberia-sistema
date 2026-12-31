/**
 * Parte 5 — La página pública de reservas (`/reservar/{negocio}`): lo que
 * comparten el navegador y el servidor. Sin React y sin base de datos.
 *
 * Reglas acordadas (docs/planes.md):
 *  - El cliente da solo nombre y celular.
 *  - Puede cambiar o cancelar hasta 2 horas antes del turno, si el horario
 *    nuevo está libre. Con menos de 2 horas, habla con el negocio.
 *  - Mandan los horarios del negocio y su plazo máximo (`max_days_ahead`).
 */
import { z } from "zod";
import { fechaSchema } from "./barberia-horarios";
import { instanteSchema } from "./barberia-reservas";

/** Hasta cuánto antes del turno se cambia o cancela desde la página. */
export const MINUTOS_LIMITE_GESTION = 120;

/** ¿Todavía se puede cambiar o cancelar desde la página? */
export function puedeGestionar(turno: { status: string; scheduledAt: string | Date }, ahora: Date = new Date()): boolean {
  return turno.status === "agendada" && +new Date(turno.scheduledAt) - +ahora >= MINUTOS_LIMITE_GESTION * 60000;
}

/**
 * El celular como lo guarda WhatsApp: solo dígitos y con código de país.
 * Acepta «0981 123 456», «981123456», «+595 981 123456» y «595981123456».
 * Devuelve null si no parece un celular.
 */
export function normalizarCelular(texto: string, prefijoPais = "595"): string | null {
  const conMas = texto.trim().startsWith("+");
  let d = texto.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (!conMas && !d.startsWith(prefijoPais)) d = prefijoPais + d.replace(/^0+/, "");
  return d.length >= 10 && d.length <= 15 ? d : null;
}

const id = z.string().min(1).max(100);
/** La llave del navegador (una por pestaña), generada con `crypto.randomUUID()`. */
export const visitanteSchema = z.string().uuid();

export const consultaWeb = z
  .object({ serviceId: id, professionalId: id.optional(), from: fechaSchema, to: fechaSchema })
  .strict()
  .refine(v => v.to >= v.from && (Date.parse(v.to) - Date.parse(v.from)) / 86400000 < 7, "Consulta entre uno y siete días");

export const ofertaWeb = z
  .object({ visitante: visitanteSchema, serviceId: id, professionalId: id.optional(), startUtc: instanteSchema })
  .strict();

export const reservaWeb = z
  .object({
    visitante: visitanteSchema,
    offerToken: z.string().regex(/^[a-f0-9]{64}$/),
    operationKey: z.string().uuid(),
    name: z.string().trim().min(2, "Escribí tu nombre").max(120),
    phone: z.string().trim().max(30).refine(v => normalizarCelular(v) !== null, "Revisá el número de celular"),
    /** El enlace firmado con el que se llegó desde WhatsApp (`?c=`), si hubo. */
    cliente: z.string().max(200).optional(),
  })
  .strict();

/** Lo que la página ya sabe del cliente que llegó desde WhatsApp. */
export type ClienteWeb = {
  token: string;
  nombre: string;
  celular: string;
  /** Su próximo turno, si ya tiene uno: la página lo muestra antes de reservar otro. */
  proximo: { enlace: string; turno: TurnoWeb } | null;
};

export const consultaCambioWeb = z
  .object({ professionalId: id.optional(), from: fechaSchema, to: fechaSchema })
  .strict()
  .refine(v => v.to >= v.from && (Date.parse(v.to) - Date.parse(v.from)) / 86400000 < 7, "Consulta entre uno y siete días");

export const ofertaCambioWeb = z
  .object({ visitante: visitanteSchema, professionalId: id.optional(), startUtc: instanteSchema })
  .strict();

export const moverWeb = z
  .object({ visitante: visitanteSchema, offerToken: z.string().regex(/^[a-f0-9]{64}$/), operationKey: z.string().uuid(), expectedVersion: z.number().int().positive() })
  .strict();

export const cancelarWeb = z.object({ visitante: visitanteSchema, operationKey: z.string().uuid(), expectedVersion: z.number().int().positive() }).strict();

// ---------- lo que la página recibe ----------

export type NegocioWeb = {
  slug: string;
  nombre: string;
  logo: string | null;
  zona: string;
  /** Hoy en la zona del negocio (AAAA-MM-DD) y el último día reservable. */
  hoy: string;
  ultimoDia: string;
  /** Plan con confirmación por WhatsApp (Medio en adelante, cuando exista). */
  confirmaPorWhatsapp: boolean;
  /** El chat del negocio (`https://wa.me/…`): la página siempre ofrece volver. */
  whatsapp: string | null;
  servicios: { id: string; nombre: string; minutos: number; precio: string; profesionales: string[] }[];
  profesionales: { id: string; nombre: string }[];
  /** Brasa — De Configuración › Marca; null esconde su línea. */
  ciudad: string | null;
  direccion: string | null;
  mapsUrl: string | null;
  /** URL pública de la foto de portada, con su versión. */
  portada: string | null;
  /** «Lun a Sáb, 9:00 a 19:00», desde el horario del local. */
  horario: string | null;
  /** «Barber club» junto al nombre, en la barbería. */
  subtitulo: string | null;
  /**
   * Días del plazo en que el LOCAL no atiende (sin horario ese día de la
   * semana o cerrado por un día especial): la página dice «Cerrado». Un día
   * abierto sin lugar dice «Sin turnos disponibles».
   */
  cerrados: string[];
  /** El logo subido en Marca (para la pantalla de carga), o null. */
  marca: { accent: string; favicon: { mime: string; version: number } | null };
};

/**
 * Los días entre `desde` y `hasta` (AAAA-MM-DD, inclusive) en que el local
 * está cerrado: un día especial del local manda (cerrado, o con horario
 * reemplazado sin tramos); si no hay, vale el horario de ese día de la semana
 * (`semana[0]` es el domingo).
 */
export function diasCerrados(
  semana: { start: number; end: number }[][],
  excepciones: { professionalId: string | null; day: string; mode: "closed" | "replace"; intervals: { start: number; end: number }[] }[],
  desde: string,
  hasta: string
): string[] {
  const cerrados: string[] = [];
  for (let t = Date.parse(desde + "T12:00:00Z"), fin = Date.parse(hasta + "T12:00:00Z"); t <= fin; t += 86400000) {
    const dia = new Date(t).toISOString().slice(0, 10);
    const especial = excepciones.find(e => e.professionalId === null && e.day === dia);
    const tramos = especial ? (especial.mode === "closed" ? [] : especial.intervals) : semana[new Date(t).getUTCDay()] ?? [];
    if (tramos.length === 0) cerrados.push(dia);
  }
  return cerrados;
}

const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/**
 * Brasa — El horario del local en una línea para la cabecera de reservas:
 * días seguidos con el mismo horario se agrupan («Lun a Sáb, 9:00 a 19:00»).
 * `semana[0]` es el domingo; se lee de lunes a domingo. Sin días abiertos, null.
 */
export function resumenHorario(semana: { start: number; end: number }[][]): string | null {
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const franja = (d: number) => {
    const t = semana[d] ?? [];
    if (t.length === 0) return null;
    return `${hhmm(Math.min(...t.map(x => x.start)))} a ${hhmm(Math.max(...t.map(x => x.end)))}`;
  };
  const grupos: { desde: number; hasta: number; franja: string }[] = [];
  for (const d of orden) {
    const f = franja(d);
    const ultimo = grupos[grupos.length - 1];
    if (!f) { grupos.push({ desde: -1, hasta: -1, franja: "" }); continue; }
    if (ultimo && ultimo.franja === f && orden.indexOf(ultimo.hasta) === orden.indexOf(d) - 1) ultimo.hasta = d;
    else grupos.push({ desde: d, hasta: d, franja: f });
  }
  const abiertos = grupos.filter(g => g.franja);
  if (abiertos.length === 0) return null;
  return abiertos
    .map(g => {
      const n = orden.indexOf(g.hasta) - orden.indexOf(g.desde);
      const dias = n === 0 ? DIAS_CORTOS[g.desde] : `${DIAS_CORTOS[g.desde]} ${n === 1 ? "y" : "a"} ${DIAS_CORTOS[g.hasta]}`;
      return `${dias}, ${g.franja}`;
    })
    .join(" · ");
}

export type HorarioWeb = { dia: string; startUtc: string; hora: string; profesionales: { id: string; nombre: string }[] };

export type TurnoWeb = {
  id: string;
  version: number;
  estado: "agendada" | "realizada" | "no_show" | "cancelada";
  inicioUtc: string;
  finUtc: string | null;
  servicio: string;
  serviceId: string | null;
  precio: string | null;
  profesional: string | null;
  profesionalId: string | null;
  cliente: string | null;
  puedeGestionar: boolean;
};
