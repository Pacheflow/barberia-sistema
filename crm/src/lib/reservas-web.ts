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
};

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
