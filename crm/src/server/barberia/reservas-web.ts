import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { CatalogoError } from "@/lib/barberia-error";
import {
  normalizarCelular,
  puedeGestionar,
  resumenHorario,
  diasCerrados,
  type ClienteWeb,
  type HorarioWeb,
  type NegocioWeb,
  type TurnoWeb,
} from "@/lib/reservas-web";
import { tieneModulo } from "@/server/planes/modulos";
import { getBranding } from "@/server/branding";
import { isVoceroName } from "@/lib/brand";
import { urlPortada } from "@/lib/portada";
import { getOrCreateContactByIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation } from "@/server/inbox/ingest";
import { sendInteractive } from "@/server/inbox/send";
import { mensajeTurnoReservado } from "@/lib/barberia-whatsapp";
import { listarCatalogo } from "./catalogo";
import { confirmaPorWhatsapp } from "./confirmacion";
import { leerHorarios, type Tx } from "./horarios";
import type { HorariosDto } from "@/lib/barberia-horarios";
import { diaLocal } from "./disponibilidad";
import {
  accionReserva,
  actorWeb,
  crearOferta,
  crearReserva,
  disponibilidadReserva,
  moverReserva,
  reservaTx,
  type GuardiaComando,
  type Reserva,
} from "./reservas";

/**
 * Parte 5 — La página pública de reservas (`/reservar/{negocio}`).
 *
 * Sin sesión: el negocio se encuentra por su `slug` y existe solo si su plan
 * tiene `reservas_web` y la agenda multibarbero está activa (si no, 404). Todo
 * pasa por el mismo motor que el panel (`reservas.ts`): ofertas con token,
 * idempotencia y la exclusión de solapes en la base. El cliente entra como
 * `actorWeb`: crea, mueve y cancela, nada más.
 *
 * El turno se gestiona con un enlace secreto: `{bookingId}.{firma}`, una HMAC
 * del negocio y el turno con `BETTER_AUTH_SECRET`. No se guarda: se recalcula,
 * así que reintentar una reserva devuelve el mismo enlace.
 */

const SIN_PAGINA = new CatalogoError(404, "not_found", "Esta página de reservas no existe");

type Negocio = { id: string; nombre: string; slug: string; zona: string; maxDias: number; horario: string | null; horarios: HorariosDto };

/** El negocio de la página, o null si no existe o no tiene reservas por la página. */
export async function negocioPorSlug(slug: string): Promise<Negocio | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const o = schema.organization;
  const [org] = await getDb().select({ id: o.id, name: o.name, slug: o.slug }).from(o).where(eq(o.slug, slug)).limit(1);
  if (!org?.slug || !(await tieneModulo(org.id, "reservas_web"))) return null;
  const h = await leerHorarios(org.id);
  if (h.policy.mode !== "barber") return null;
  return { id: org.id, nombre: org.name, slug: org.slug, zona: h.policy.timezone, maxDias: h.policy.maxDaysAhead, horario: resumenHorario(h.shop), horarios: h };
}

async function negocioOError(slug: string): Promise<Negocio> {
  const n = await negocioPorSlug(slug);
  if (!n) throw SIN_PAGINA;
  return n;
}

/** Para el panel: el enlace de la página del negocio, si su plan la tiene. */
export async function enlacePagina(organizationId: string): Promise<{ url: string; activa: boolean } | null> {
  if (!(await tieneModulo(organizationId, "reservas_web"))) return null;
  const o = schema.organization;
  const [org] = await getDb().select({ slug: o.slug }).from(o).where(eq(o.id, organizationId)).limit(1);
  if (!org?.slug) return null;
  const h = await leerHorarios(organizationId);
  return { url: `${origenReservas()}/reservar/${org.slug}`, activa: h.policy.mode === "barber" };
}

/**
 * Dónde ve el público la página de reservas. Normalmente es la misma
 * dirección del panel (APP_BASE_URL); RESERVAS_BASE_URL la separa cuando el
 * panel no es público, como en la prueba desde una PC con túnel.
 */
export function origenReservas(): string {
  return (process.env.RESERVAS_BASE_URL || process.env.APP_BASE_URL || "").replace(/\/$/, "");
}

const sumarDias = (dia: string, n: number) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
const plazo = (n: Negocio, ahora: Date) => {
  const hoy = diaLocal(ahora, n.zona);
  return { hoy, ultimoDia: sumarDias(hoy, n.maxDias) };
};

/** Lo que la página necesita para arrancar: servicios con precio y profesionales. */
export async function negocioWeb(slug: string, ahora = new Date()): Promise<NegocioWeb | null> {
  const n = await negocioPorSlug(slug);
  if (!n) return null;
  const [cat, marca] = await Promise.all([listarCatalogo(n.id), getBranding(n.id).catch(() => null)]);
  const activos = new Set(cat.professionals.filter(p => p.active).map(p => p.id));
  const servicios = cat.services
    .filter(s => s.active)
    .map(s => ({
      id: s.id,
      nombre: s.name,
      minutos: s.durationMinutes,
      precio: s.priceAmount,
      profesionales: cat.assignments.filter(a => a.serviceId === s.id && activos.has(a.professionalId)).map(a => a.professionalId),
    }))
    .filter(s => s.profesionales.length > 0);
  const conServicio = new Set(servicios.flatMap(s => s.profesionales));
  return {
    slug: n.slug,
    // El nombre que el cliente conoce es el de la marca (Ajustes → Marca), si se eligió.
    nombre: marca && !isVoceroName(marca.name) ? marca.name : n.nombre,
    logo: null,
    zona: n.zona,
    ...plazo(n, ahora),
    cerrados: diasCerrados(n.horarios.shop, n.horarios.exceptions, plazo(n, ahora).hoy, plazo(n, ahora).ultimoDia),
    // Medio en adelante, cuando exista el envío (módulo `confirmacion`).
    confirmaPorWhatsapp: await confirmaPorWhatsapp(n.id),
    whatsapp: await chatDelNegocio(n.id),
    servicios,
    profesionales: cat.professionals.filter(p => p.active && conServicio.has(p.id)).map(p => ({ id: p.id, nombre: p.name })),
    ciudad: marca?.ciudad ?? null,
    direccion: marca?.direccion ?? null,
    mapsUrl: marca?.mapsUrl ?? null,
    portada: urlPortada(marca?.portada ?? null, n.slug),
    horario: n.horario,
    subtitulo: marca?.rubro === "barberia" ? "Barber club" : null,
    marca: { accent: marca?.accent ?? "#1b1a17", favicon: marca?.favicon ?? null },
  };
}

/** Recorta el pedido al plazo del negocio: fuera de él no hay horarios, sin error. */
function recortar(n: Negocio, q: { from: string; to: string }, ahora: Date) {
  const { hoy, ultimoDia } = plazo(n, ahora);
  const from = q.from < hoy ? hoy : q.from, to = q.to > ultimoDia ? ultimoDia : q.to;
  return from <= to ? { from, to } : null;
}

function aHorarios(r: { options: { date: string; startUtc: string; startTime: string; professionals: { id: string; name: string }[] }[] }): HorarioWeb[] {
  return r.options.map(o => ({ dia: o.date, startUtc: o.startUtc, hora: o.startTime, profesionales: o.professionals.map(p => ({ id: p.id, nombre: p.name })) }));
}

// Las consultas no dejan rastro: un visitante fijo alcanza.
const CONSULTA = "00000000-0000-4000-8000-000000000000";

export async function horariosWeb(slug: string, q: { serviceId: string; professionalId?: string; from: string; to: string }, ahora = new Date()): Promise<HorarioWeb[]> {
  const n = await negocioOError(slug);
  const rango = recortar(n, q, ahora);
  if (!rango) return [];
  return aHorarios(await disponibilidadReserva(actorWeb(n.id, CONSULTA), { serviceId: q.serviceId, ...(q.professionalId ? { professionalId: q.professionalId } : {}), ...rango }, ahora));
}

export async function ofertaWeb(slug: string, input: { visitante: string; serviceId: string; professionalId?: string; startUtc: string }) {
  const n = await negocioOError(slug);
  const o = await crearOferta(actorWeb(n.id, input.visitante), { serviceId: input.serviceId, ...(input.professionalId ? { professionalId: input.professionalId } : {}), startUtc: input.startUtc });
  return { offerToken: o.offerToken, expiresAt: o.expiresAt };
}

// ---------- el enlace del turno ----------

function secreto(): string {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("Falta BETTER_AUTH_SECRET");
  return s;
}
const firma = (org: string, bookingId: string) => createHmac("sha256", secreto()).update(`reserva-web:${org}:${bookingId}`).digest("base64url").slice(0, 32);

export function enlaceTurno(org: string, bookingId: string): string {
  return `${bookingId}.${firma(org, bookingId)}`;
}

/** El id del turno si el enlace es de este negocio; si no, null. */
export function leerEnlace(org: string, token: string): string | null {
  const i = token.lastIndexOf(".");
  if (i < 1 || token.length > 200) return null;
  const id = token.slice(0, i), dada = Buffer.from(token.slice(i + 1)), buena = Buffer.from(firma(org, id));
  return dada.length === buena.length && timingSafeEqual(dada, buena) ? id : null;
}

// ---------- el enlace desde WhatsApp ----------
//
// `?c={contactId}.{vence}.{firma}`: la página ya muestra el nombre y el
// celular del cliente y la reserva queda en su misma ficha del chat. Vence a
// los 7 días porque deja ver esos datos a quien tenga el enlace.

const VIGENCIA_CLIENTE_MS = 7 * 86400000;
const firmaCliente = (org: string, contactId: string, vence: number) =>
  createHmac("sha256", secreto()).update(`cliente-web:${org}:${contactId}:${vence}`).digest("base64url").slice(0, 32);

export function enlaceCliente(org: string, contactId: string, ahora = Date.now()): string {
  const vence = Math.floor((ahora + VIGENCIA_CLIENTE_MS) / 1000);
  return `${contactId}.${vence}.${firmaCliente(org, contactId, vence)}`;
}

/** El contacto del enlace si es de este negocio y sigue vigente; si no, null. */
export function leerEnlaceCliente(org: string, token: string, ahora = Date.now()): string | null {
  const m = /^([A-Za-z0-9_-]{1,80})\.(\d{9,11})\.([A-Za-z0-9_-]{32})$/.exec(token);
  if (!m) return null;
  const [, contactId, venceTxt, dada] = m as unknown as [string, string, string, string];
  const vence = Number(venceTxt);
  if (vence * 1000 < ahora) return null;
  const a = Buffer.from(dada), b = Buffer.from(firmaCliente(org, contactId, vence));
  return a.length === b.length && timingSafeEqual(a, b) ? contactId : null;
}

async function contactoDelEnlace(org: string, token: string | undefined) {
  const id = token ? leerEnlaceCliente(org, token) : null;
  if (!id) return null;
  const c = schema.contact;
  const [row] = await getDb().select({ id: c.id, name: c.name, phone: c.phone, archivedAt: c.archivedAt }).from(c).where(scoped(c.organizationId, org, eq(c.id, id))).limit(1);
  return row && !row.archivedAt ? row : null;
}

/**
 * Para la página: lo que se sabe del cliente que llegó desde WhatsApp. Su
 * nombre y celular y, si ya tiene un turno
 * por delante, ese turno: el botón viejo del chat no se puede borrar, así que
 * tocarlo de nuevo muestra lo que ya reservó en vez de empezar de cero.
 */
export async function clienteWeb(slug: string, token: string | undefined, ahora = new Date()): Promise<ClienteWeb | null> {
  const n = await negocioPorSlug(slug);
  if (!n || !token) return null;
  const c = await contactoDelEnlace(n.id, token);
  if (!c) return null;
  const proximo = await proximoTurno(n, c.id, ahora);
  return { token, nombre: c.name ?? "", celular: c.phone ? (/^\d+$/.test(c.phone) ? "+" + c.phone : c.phone) : "", proximo };
}

/** `https://wa.me/{número}` del WhatsApp conectado, o null si no hay. */
async function chatDelNegocio(org: string): Promise<string | null> {
  const m = schema.metaCredentials;
  const [row] = await getDb().select({ numero: m.displayPhoneNumber, status: m.status }).from(m).where(scoped(m.organizationId, org)).limit(1);
  const digitos = row?.status === "connected" ? (row.numero ?? "").replace(/\D/g, "") : "";
  return digitos.length >= 8 ? `https://wa.me/${digitos}` : null;
}

async function proximoTurno(n: Negocio, contactId: string, ahora: Date): Promise<ClienteWeb["proximo"]> {
  const b = schema.booking;
  const [row] = await getDb()
    .select()
    .from(b)
    .where(scoped(b.organizationId, n.id, eq(b.contactId, contactId), eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.entryKind, "scheduled"), eq(b.isTest, false), eq(b.status, "agendada"), gt(b.scheduledAt, ahora)))
    .orderBy(asc(b.scheduledAt))
    .limit(1);
  return row ? { enlace: enlaceTurno(n.id, row.id), turno: aTurnoWeb(row, null, ahora) } : null;
}

/**
 * Después de reservar desde el enlace del chat: el detalle por WhatsApp, con
 * el botón a la página del turno. Nunca hace fallar la reserva (sin WhatsApp
 * conectado, fuera de la ventana de 24 h o con Meta caída, solo no se avisa).
 */
async function avisarReserva(n: Negocio, contactId: string, b: Reserva): Promise<boolean> {
  try {
    const conv = await getOrCreateConversation(n.id, contactId, { channel: "whatsapp" });
    const url = `${origenReservas()}/reservar/${n.slug}/turno/${enlaceTurno(n.id, b.id)}`;
    const m = mensajeTurnoReservado({ servicio: b.serviceNameSnapshot ?? "Turno", profesional: b.professionalNameSnapshot, inicio: b.scheduledAt }, n.zona, url);
    await sendInteractive({ organizationId: n.id, conversationId: conv.id, interactive: m.interactive, text: m.texto });
    return true;
  } catch (err) {
    console.warn("[reservar] no se pudo avisar la reserva por WhatsApp:", err instanceof Error ? err.message : err);
    return false;
  }
}

async function turnoDe(n: Negocio, token: string): Promise<Reserva & { contactName: string | null }> {
  const id = leerEnlace(n.id, token);
  if (!id) throw new CatalogoError(404, "not_found", "No encontramos ese turno");
  const b = schema.booking, c = schema.contact;
  const [row] = await getDb()
    .select({ booking: b, contactName: c.name })
    .from(b)
    .leftJoin(c, and(eq(c.organizationId, b.organizationId), eq(c.id, b.contactId)))
    .where(scoped(b.organizationId, n.id, eq(b.id, id), eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.isTest, false)))
    .limit(1);
  if (!row) throw new CatalogoError(404, "not_found", "No encontramos ese turno");
  return { ...row.booking, contactName: row.contactName };
}

function aTurnoWeb(b: Reserva, cliente: string | null, ahora: Date): TurnoWeb {
  return {
    id: b.id,
    version: b.version,
    estado: b.status,
    inicioUtc: b.scheduledAt.toISOString(),
    finUtc: b.endsAtUtc?.toISOString() ?? null,
    servicio: b.serviceNameSnapshot ?? "Turno",
    serviceId: b.serviceId,
    precio: b.priceAmountSnapshot?.split(".")[0] ?? null,
    profesional: b.professionalNameSnapshot,
    profesionalId: b.professionalId,
    cliente: cliente?.trim().split(/\s+/)[0] ?? null,
    puedeGestionar: puedeGestionar({ status: b.status, scheduledAt: b.scheduledAt }, ahora),
  };
}

export async function verTurno(slug: string, token: string, ahora = new Date()): Promise<TurnoWeb> {
  const n = await negocioOError(slug);
  const b = await turnoDe(n, token);
  return aTurnoWeb(b, b.contactName, ahora);
}

/** Reserva desde la página: el cliente se reconoce por su celular (el mismo de WhatsApp). */
export async function reservarWeb(slug: string, input: { visitante: string; offerToken: string; operationKey: string; name: string; phone: string; cliente?: string }, ahora?: Date) {
  const n = await negocioOError(slug);
  const phone = normalizarCelular(input.phone);
  if (!phone) throw new CatalogoError(422, "invalid_phone", "Revisá el número de celular");
  // Desde WhatsApp: la ficha del chat, salvo que haya escrito otro celular.
  const delChat = await contactoDelEnlace(n.id, input.cliente);
  let contactId: string;
  if (delChat && (!delChat.phone || normalizarCelular(delChat.phone) === phone)) {
    contactId = delChat.id;
  } else {
    try {
      const { contact, isNew } = await getOrCreateContactByIdentity(n.id, { identity: phone, phone, waUserId: null, profileName: input.name });
      contactId = contact.id;
      // El nombre lo escribió el cliente: el perfil de WhatsApp no lo pisa
      // cuando conteste por el chat (p. ej. «Confirmo»).
      if (isNew) await getDb().update(schema.contact).set({ nameSource: "manual" }).where(scoped(schema.contact.organizationId, n.id, eq(schema.contact.id, contact.id)));
    } catch {
      throw new CatalogoError(409, "contact_ambiguous", "No pudimos reconocer tu número. Comunicate con el negocio para reservar.");
    }
  }
  const r = await crearReserva(actorWeb(n.id, input.visitante), { contactId, offerToken: input.offerToken, operationKey: input.operationKey }, ahora, sinGuardia);
  const b = r.bookings[0];
  if (!b) throw new CatalogoError(503, "temporarily_unavailable", "No se pudo confirmar la reserva. Intentá de nuevo.");
  // Solo si vino del chat (es su misma ficha) y es la primera vez: un
  // reintento de la misma reserva no repite el mensaje.
  const avisado = !!delChat && contactId === delChat.id && !r.replayed && (await avisarReserva(n, contactId, b));
  return { turno: aTurnoWeb(b, input.name, ahora ?? new Date()), enlace: enlaceTurno(n.id, b.id), avisado };
}

/** Crear no necesita más control que el del motor (la oferta y la exclusión de solapes). */
const sinGuardia: GuardiaComando = { before: async () => {}, after: async () => {} };

/**
 * La regla de las 2 horas, dentro de la transacción y con el turno bloqueado:
 * entre que la página la muestra y el clic pueden pasar minutos.
 */
function guardiaDosHoras(org: string, id: string): GuardiaComando {
  return {
    before: async (tx: Tx) => {
      const b = await reservaTx(tx, org, id, true);
      if (b.status === "agendada" && !puedeGestionar({ status: b.status, scheduledAt: b.scheduledAt })) throw demasiadoTarde();
    },
    after: async () => {},
  };
}
const demasiadoTarde = () => new CatalogoError(409, "too_late", "Faltan menos de 2 horas para tu turno: comunicate directamente con el negocio.");

async function turnoGestionable(slug: string, token: string, ahora: Date) {
  const n = await negocioOError(slug);
  const b = await turnoDe(n, token);
  if (b.status !== "agendada") throw new CatalogoError(409, "invalid_state", b.status === "cancelada" ? "Este turno ya está cancelado" : "Este turno ya pasó");
  if (!puedeGestionar({ status: b.status, scheduledAt: b.scheduledAt }, ahora)) throw demasiadoTarde();
  return { n, b };
}

export async function horariosCambio(slug: string, token: string, q: { professionalId?: string; from: string; to: string }, ahora = new Date()): Promise<HorarioWeb[]> {
  const { n, b } = await turnoGestionable(slug, token, ahora);
  const rango = recortar(n, q, ahora);
  if (!rango) return [];
  return aHorarios(await disponibilidadReserva(actorWeb(n.id, CONSULTA), { bookingId: b.id, expectedVersion: b.version, ...(q.professionalId ? { professionalId: q.professionalId } : {}), ...rango }, ahora));
}

export async function ofertaCambio(slug: string, token: string, input: { visitante: string; professionalId?: string; startUtc: string }, ahora = new Date()) {
  const { n, b } = await turnoGestionable(slug, token, ahora);
  const o = await crearOferta(actorWeb(n.id, input.visitante), { bookingId: b.id, expectedVersion: b.version, ...(input.professionalId ? { professionalId: input.professionalId } : {}), startUtc: input.startUtc }, ahora);
  return { offerToken: o.offerToken, expiresAt: o.expiresAt, version: b.version };
}

export async function moverTurnoWeb(slug: string, token: string, input: { visitante: string; offerToken: string; operationKey: string; expectedVersion: number }, ahora?: Date) {
  const n = await negocioOError(slug);
  const id = leerEnlace(n.id, token);
  if (!id) throw new CatalogoError(404, "not_found", "No encontramos ese turno");
  await moverReserva(actorWeb(n.id, input.visitante), id, { offerToken: input.offerToken, expectedVersion: input.expectedVersion, operationKey: input.operationKey }, ahora, guardiaDosHoras(n.id, id));
  const b = await turnoDe(n, token);
  return aTurnoWeb(b, b.contactName, ahora ?? new Date());
}

export async function cancelarTurnoWeb(slug: string, token: string, input: { visitante: string; operationKey: string; expectedVersion: number }, ahora?: Date) {
  const n = await negocioOError(slug);
  const id = leerEnlace(n.id, token);
  if (!id) throw new CatalogoError(404, "not_found", "No encontramos ese turno");
  await accionReserva(actorWeb(n.id, input.visitante), id, "cancel", { expectedVersion: input.expectedVersion, operationKey: input.operationKey, reason: "Cancelado por el cliente desde la página" }, ahora, guardiaDosHoras(n.id, id));
  const b = await turnoDe(n, token);
  return aTurnoWeb(b, b.contactName, ahora ?? new Date());
}
