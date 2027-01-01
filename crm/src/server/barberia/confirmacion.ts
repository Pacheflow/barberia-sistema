import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import {
  HORAS_POR_DEFECTO,
  PLANTILLA_CONFIRMACION,
  ROTULO_CONFIRMACION,
  TEXTO_BOTON_VIEJO,
  TEXTO_CAMBIAR,
  TEXTO_CAMBIAR_TARDE,
  TEXTO_YA_RESPONDIO,
  datoFirmado,
  esHorasConfirmacion,
  payloadConfirmacion,
  textoGracias,
  variablesConfirmacion,
  type HorasConfirmacion,
  type RespuestaConfirmacion,
} from "@/lib/barberia-confirmacion";
import { botonEnlace, ROTULO_VER_TURNO } from "@/lib/barberia-whatsapp";
import { puedeGestionar } from "@/lib/reservas-web";
import { CatalogoError } from "@/lib/barberia-error";
import { tieneModulo } from "@/server/planes/modulos";
import { getCredentialsByOrg } from "@/server/whatsapp/credentials";
import { createTemplate, sendTemplate, TemplateError } from "@/server/whatsapp/templates";
import { getOrCreateContactByIdentity, type ResolvedIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation, serializeMessage } from "@/server/inbox/ingest";
import { sendInteractive, sendText } from "@/server/inbox/send";
import { publish } from "@/server/events/bus";
import type { WebhookMessage } from "@/server/inbox/webhook";
import { leerHorarios, type Tx } from "./horarios";
import { accionReserva, actorConfirmacion, reservaTx } from "./reservas";
import { enlacePagina, enlaceTurno } from "./reservas-web";

/**
 * Parte 5 — La confirmación de turnos por WhatsApp (módulo `confirmacion`).
 *
 * Cada negocio la prende o la apaga y elige con cuánta anticipación sale (2,
 * 24 o 48 horas). Sale una plantilla aprobada por Meta con «Confirmo» y
 * «Necesito cambiar». El pedido se reclama en la base ANTES de llamar a Meta:
 * un turno nunca recibe dos pedidos para el mismo horario, y si falla no se
 * reintenta (el turno queda «Sin confirmar», como si no hubiera contestado).
 *
 * Las respuestas las contesta el CRM, sin pasar por la IA.
 */

export type PoliticaConfirmacion = { enabled: boolean; hoursBefore: HorasConfirmacion };

export async function leerPolitica(org: string): Promise<PoliticaConfirmacion> {
  const p = schema.barberConfirmationPolicy;
  const [row] = await getDb().select().from(p).where(scoped(p.organizationId, org)).limit(1);
  return {
    enabled: row?.enabled ?? true,
    hoursBefore: row && esHorasConfirmacion(row.hoursBefore) ? row.hoursBefore : HORAS_POR_DEFECTO,
  };
}

export async function guardarPolitica(org: string, userId: string | null, politica: PoliticaConfirmacion) {
  const p = schema.barberConfirmationPolicy;
  const values = { enabled: politica.enabled, hoursBefore: politica.hoursBefore, updatedAt: new Date(), updatedBy: userId };
  await getDb()
    .insert(p)
    .values({ organizationId: org, ...values })
    .onConflictDoUpdate({ target: p.organizationId, set: values });
  return leerPolitica(org);
}

async function plantilla(org: string) {
  const t = schema.template;
  const [row] = await getDb()
    .select()
    .from(t)
    .where(scoped(t.organizationId, org, and(eq(t.name, PLANTILLA_CONFIRMACION.name), eq(t.language, PLANTILLA_CONFIRMACION.language))))
    .limit(1);
  return row ?? null;
}

export type EstadoConfirmacion = {
  disponible: boolean;
  conectado: boolean;
  politica: PoliticaConfirmacion;
  plantilla: { status: "draft" | "pending" | "approved" | "rejected"; rejectionReason: string | null } | null;
};

/** Para la tarjeta de Configuración › WhatsApp. */
export async function estadoConfirmacion(org: string): Promise<EstadoConfirmacion> {
  const [disponible, creds, politica, t] = await Promise.all([
    tieneModulo(org, "confirmacion"),
    getCredentialsByOrg(org),
    leerPolitica(org),
    plantilla(org),
  ]);
  return {
    disponible,
    conectado: Boolean(creds && creds.status !== "reconnect_required"),
    politica,
    plantilla: t ? { status: t.status, rejectionReason: t.rejectionReason } : null,
  };
}

/** Para la página pública: ¿le va a llegar el pedido a quien reserve? */
export async function confirmaPorWhatsapp(org: string): Promise<boolean> {
  if (!(await tieneModulo(org, "confirmacion"))) return false;
  const [politica, t] = await Promise.all([leerPolitica(org), plantilla(org)]);
  return politica.enabled && t?.status === "approved";
}

/**
 * Le pide la plantilla a Meta. Se llama sola al conectar el número; el botón
 * «Volver a pedir» la usa si Meta la rechazó. Si ya está aprobada o en
 * revisión, no hace nada.
 */
export async function pedirPlantilla(org: string, opciones: { forzar?: boolean } = {}) {
  if (!(await tieneModulo(org, "confirmacion"))) throw new CatalogoError(404, "not_found", "Tu plan no incluye la confirmación de turnos");
  const actual = await plantilla(org);
  if (actual && (actual.status === "approved" || (actual.status === "pending" && !opciones.forzar))) return actual;
  return createTemplate(org, {
    name: PLANTILLA_CONFIRMACION.name,
    language: PLANTILLA_CONFIRMACION.language,
    category: PLANTILLA_CONFIRMACION.category,
    body: PLANTILLA_CONFIRMACION.body,
    examples: [...PLANTILLA_CONFIRMACION.examples],
    quickReplies: [...PLANTILLA_CONFIRMACION.quickReplies],
  });
}

/** Al conectar el número: sin plan o sin catálogo, nada; un fallo no tumba la conexión. */
export async function pedirPlantillaAlConectar(org: string) {
  try {
    if (!(await tieneModulo(org, "confirmacion"))) return;
    await pedirPlantilla(org);
  } catch (e) {
    console.warn(`[confirmacion] no se pudo pedir la plantilla: ${e instanceof Error ? e.message : "error"}`);
  }
}

// ---------- la firma de los botones ----------

function secreto(): string {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("Falta BETTER_AUTH_SECRET");
  return s;
}

export function firmaConfirmacion(org: string, bookingId: string, scheduledAt: Date, respuesta: RespuestaConfirmacion): string {
  return createHmac("sha256", secreto()).update(datoFirmado(org, bookingId, scheduledAt, respuesta)).digest("base64url").slice(0, 32);
}

function firmaValida(dada: string, buena: string) {
  const a = Buffer.from(dada), b = Buffer.from(buena);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Una llave de idempotencia con forma de UUID, estable para el mismo pedido. */
function llaveDe(texto: string): string {
  const h = createHash("sha256").update(texto).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// ---------- el envío ----------

type Candidato = { organizationId: string; bookingId: string; scheduledAt: Date };

/**
 * Los turnos a los que les toca el pedido ahora. Es la misma regla que
 * `debePedirConfirmacion`, en SQL: dentro de la anticipación, reservados con
 * al menos esa anticipación, sin asistencia confirmada y sin pedido para este
 * horario. Solo negocios con la plantilla aprobada y la confirmación prendida.
 */
async function candidatos(ahora: Date, limite = 50): Promise<Candidato[]> {
  const t = ahora.toISOString();
  const rows = await getDb().execute(sql`
    select b.organization_id as "organizationId", b.id as "bookingId", b.scheduled_at as "scheduledAt"
    from booking b
    join contact c on c.id = b.contact_id and c.organization_id = b.organization_id
    join template tp on tp.organization_id = b.organization_id and tp.name = ${PLANTILLA_CONFIRMACION.name}
      and tp.language = ${PLANTILLA_CONFIRMACION.language} and tp.status = 'approved'
    left join barber_confirmation_policy p on p.organization_id = b.organization_id
    where b.agenda_version = 2 and b.kind = 'session' and b.entry_kind = 'scheduled' and b.status = 'agendada'
      and b.is_test = false and b.attendance_confirmed_at is null
      and coalesce(p.enabled, true)
      and b.scheduled_at > ${t}::timestamp
      and b.scheduled_at <= ${t}::timestamp + make_interval(hours => coalesce(p.hours_before, ${HORAS_POR_DEFECTO}))
      and b.created_at <= b.scheduled_at - make_interval(hours => coalesce(p.hours_before, ${HORAS_POR_DEFECTO}))
      and c.archived_at is null and (c.phone is not null or c.wa_user_id is not null)
      and not exists (
        select 1 from barber_confirmation_request r
        where r.organization_id = b.organization_id and r.booking_id = b.id and r.scheduled_at = b.scheduled_at
      )
    order by b.scheduled_at
    limit ${limite}
  `);
  return (rows as unknown as { organizationId: string; bookingId: string; scheduledAt: string | Date }[]).map(r => ({
    organizationId: r.organizationId,
    bookingId: r.bookingId,
    // timestamp sin zona: guardado en UTC.
    scheduledAt: r.scheduledAt instanceof Date ? r.scheduledAt : new Date(`${String(r.scheduledAt).replace(" ", "T")}Z`),
  }));
}

/** Manda un pedido. Devuelve qué pasó; nunca lanza. */
export async function enviarPedido(c: Candidato, ahora = new Date()): Promise<"sent" | "failed" | "skipped"> {
  const db = getDb();
  const r = schema.barberConfirmationRequest;
  const [claimed] = await db
    .insert(r)
    .values({ organizationId: c.organizationId, bookingId: c.bookingId, scheduledAt: c.scheduledAt, status: "claimed" })
    .onConflictDoNothing()
    .returning();
  if (!claimed) return "skipped";
  const pk = scoped(r.organizationId, c.organizationId, and(eq(r.bookingId, c.bookingId), eq(r.scheduledAt, c.scheduledAt)));
  try {
    const b = schema.booking;
    const [row] = await db
      .select({ booking: b, contact: schema.contact, org: schema.organization })
      .from(b)
      .innerJoin(schema.contact, eq(schema.contact.id, b.contactId))
      .innerJoin(schema.organization, eq(schema.organization.id, b.organizationId))
      .where(scoped(b.organizationId, c.organizationId, eq(b.id, c.bookingId)))
      .limit(1);
    if (!row || row.booking.status !== "agendada" || +row.booking.scheduledAt !== +c.scheduledAt) throw new Error("El turno cambió antes del envío");
    const [t, h] = await Promise.all([plantilla(c.organizationId), leerHorarios(c.organizationId)]);
    if (!t || t.status !== "approved") throw new Error("La plantilla no está aprobada");
    const conv = await getOrCreateConversation(c.organizationId, row.contact.id, { channel: "whatsapp" });
    const sent = await sendTemplate({
      organizationId: c.organizationId,
      conversationId: conv.id,
      templateId: t.id,
      variables: variablesConfirmacion({
        nombre: row.contact.name,
        negocio: row.org.name,
        inicio: row.booking.scheduledAt,
        servicio: row.booking.serviceNameSnapshot,
        profesional: row.booking.professionalNameSnapshot,
        zona: h.policy.timezone,
        ahora,
      }),
      buttonPayloads: (["confirmo", "cambiar"] as const).map(a =>
        payloadConfirmacion(a, c.bookingId, firmaConfirmacion(c.organizationId, c.bookingId, c.scheduledAt, a))
      ),
    });
    await db.update(r).set({ status: "sent", messageId: sent.messageId }).where(pk);
    publish(c.organizationId, { type: "booking.updated", data: { bookingId: c.bookingId } });
    return "sent";
  } catch (e) {
    const error = e instanceof TemplateError || e instanceof Error ? e.message : "error";
    await db.update(r).set({ status: "failed", error: error.slice(0, 500) }).where(pk).catch(() => {});
    console.warn(`[confirmacion] pedido sin enviar (${c.bookingId}): ${error}`);
    return "failed";
  }
}

const cacheModulo = new Map<string, boolean>();

/** Una pasada del worker: manda lo que toca ahora. */
export async function tandaConfirmaciones(ahora = new Date()) {
  const resultado = { sent: 0, failed: 0, skipped: 0 };
  cacheModulo.clear();
  for (const c of await candidatos(ahora)) {
    let modulo = cacheModulo.get(c.organizationId);
    if (modulo === undefined) cacheModulo.set(c.organizationId, (modulo = await tieneModulo(c.organizationId, "confirmacion")));
    if (!modulo) { resultado.skipped++; continue; }
    resultado[await enviarPedido(c, ahora)]++;
  }
  return resultado;
}

const INTERVALO_MS = 60000;
const globalWorker = globalThis as unknown as { __barberiaConfirmacion?: { timer: NodeJS.Timeout | null; corriendo: boolean } };

function estadoWorker() {
  return (globalWorker.__barberiaConfirmacion ??= { timer: null, corriendo: false });
}

async function pasada() {
  const e = estadoWorker();
  if (e.corriendo) return;
  e.corriendo = true;
  try {
    await tandaConfirmaciones();
  } catch (err) {
    console.error(`[confirmacion] la pasada falló: ${err instanceof Error ? err.message : "error"}`);
  } finally {
    e.corriendo = false;
  }
}

/** Arranca al iniciar el servidor (instrumentation-node). */
export function iniciarConfirmaciones(): void {
  const e = estadoWorker();
  if (e.timer) return;
  e.timer = setInterval(() => void pasada(), INTERVALO_MS);
  e.timer.unref?.();
  void pasada();
}

// ---------- las respuestas ----------

/**
 * El cliente tocó «Confirmo» o «Necesito cambiar». Solo desde el webhook
 * firmado. El mensaje entra a la bandeja como cualquier respuesta; no se le
 * pasa a la IA.
 */
export async function entradaConfirmacion(
  org: string,
  identity: ResolvedIdentity,
  msg: WebhookMessage,
  boton: { respuesta: RespuestaConfirmacion; bookingId: string; firma: string },
  ahora = new Date()
) {
  const db = getDb();
  const { contact } = await getOrCreateContactByIdentity(org, identity);
  const conv = await getOrCreateConversation(org, contact.id, { channel: "whatsapp" });
  const n = Number(msg.timestamp);
  const cuando = Number.isFinite(n) && n > 0 ? new Date(n * 1000) : ahora;
  const [message] = await db
    .insert(schema.message)
    .values({
      id: newId("message"),
      organizationId: org,
      conversationId: conv.id,
      waMessageId: msg.id,
      direction: "in",
      type: "text",
      text: ROTULO_CONFIRMACION[boton.respuesta],
      status: "delivered",
      replyToWaMessageId: msg.context?.id ?? null,
      waTimestamp: cuando,
    })
    .onConflictDoNothing({ target: [schema.message.waMessageId] })
    .returning();
  if (!message) return; // repetido
  const c = schema.conversation;
  await db
    .update(c)
    .set({
      lastInboundAt: sql`greatest(${c.lastInboundAt},${cuando.toISOString()}::timestamp)`,
      lastMessageAt: sql`greatest(${c.lastMessageAt},${cuando.toISOString()}::timestamp)`,
      unreadCount: sql`${c.unreadCount}+1`,
      updatedAt: new Date(),
    })
    .where(scoped(c.organizationId, org, eq(c.id, conv.id)));
  publish(org, { type: "message.new", data: { conversationId: conv.id, message: serializeMessage(message) } });
  publish(org, { type: "conversation.updated", data: { conversation: { id: conv.id } } });

  try {
    await responder(org, conv.id, contact.id, boton, ahora);
  } catch (e) {
    console.warn(`[confirmacion] respuesta sin enviar (${boton.respuesta}): ${e instanceof Error ? e.message : "error"}`);
  }
}

async function handoff(org: string, conversationId: string) {
  const c = schema.conversation;
  await getDb().update(c).set({ aiEnabled: false, handoffAt: new Date(), handoffReason: "cliente", updatedAt: new Date() }).where(scoped(c.organizationId, org, eq(c.id, conversationId)));
  publish(org, { type: "conversation.updated", data: { conversation: { id: conversationId } } });
}

async function responder(
  org: string,
  conversationId: string,
  contactId: string,
  boton: { respuesta: RespuestaConfirmacion; bookingId: string; firma: string },
  ahora: Date
) {
  const db = getDb();
  const texto = (text: string) => sendText({ organizationId: org, conversationId, text, aiGenerated: true });
  const b = schema.booking, r = schema.barberConfirmationRequest;
  const [booking] = await db.select().from(b).where(scoped(b.organizationId, org, eq(b.id, boton.bookingId), eq(b.agendaVersion, 2), eq(b.isTest, false))).limit(1);
  if (!booking || booking.contactId !== contactId) return texto(TEXTO_BOTON_VIEJO);
  const pedidos = await db.select().from(r).where(scoped(r.organizationId, org, eq(r.bookingId, booking.id)));
  const pedido = pedidos.find(p => firmaValida(boton.firma, firmaConfirmacion(org, booking.id, p.scheduledAt, boton.respuesta)));
  if (!pedido) return texto(TEXTO_BOTON_VIEJO);
  if (pedido.response) return texto(TEXTO_YA_RESPONDIO);
  if (booking.status !== "agendada" || +booking.scheduledAt !== +pedido.scheduledAt || +booking.scheduledAt <= +ahora) return texto(TEXTO_BOTON_VIEJO);

  // Una sola respuesta por pedido, aunque toque los dos botones.
  const [marcado] = await db
    .update(r)
    .set({ response: boton.respuesta, respondedAt: ahora })
    .where(scoped(r.organizationId, org, and(eq(r.bookingId, booking.id), eq(r.scheduledAt, pedido.scheduledAt), isNull(r.response))))
    .returning();
  if (!marcado) return texto(TEXTO_YA_RESPONDIO);
  const h = await leerHorarios(org);

  if (boton.respuesta === "confirmo") {
    const guardia = {
      before: async (tx: Tx) => {
        const actual = await reservaTx(tx, org, booking.id, true);
        if (actual.status !== "agendada" || +actual.scheduledAt !== +pedido.scheduledAt) throw new CatalogoError(409, "invalid_state", "El turno cambió");
      },
      after: async () => {},
    };
    const operationKey = llaveDe(`confirmacion:${org}:${booking.id}:${+pedido.scheduledAt}`);
    try {
      await accionReserva(actorConfirmacion(org, contactId), booking.id, "attendance", { expectedVersion: booking.version, operationKey, reason: "" }, ahora, guardia);
    } catch (e) {
      // Alguien del equipo tocó el turno entretanto (una nota, el precio):
      // se reintenta una vez con la versión nueva, con otra llave.
      if (!(e instanceof CatalogoError && e.code === "version_conflict")) throw e;
      const [fresco] = await db.select({ version: b.version }).from(b).where(scoped(b.organizationId, org, eq(b.id, booking.id))).limit(1);
      await accionReserva(actorConfirmacion(org, contactId), booking.id, "attendance", { expectedVersion: fresco?.version ?? booking.version, operationKey: llaveDe(`${operationKey}:${fresco?.version}`), reason: "" }, ahora, guardia);
    }
    const [contacto] = await db.select({ name: schema.contact.name }).from(schema.contact).where(scoped(schema.contact.organizationId, org, eq(schema.contact.id, contactId))).limit(1);
    return texto(textoGracias(contacto?.name ?? null, booking.scheduledAt, ahora, h.policy.timezone));
  }

  publish(org, { type: "booking.updated", data: { bookingId: booking.id } });
  const pagina = await enlacePagina(org);
  if (!pagina?.activa || !puedeGestionar({ status: booking.status, scheduledAt: booking.scheduledAt }, ahora)) {
    await texto(pagina?.activa ? TEXTO_CAMBIAR_TARDE : "Te paso con una persona del equipo para ver el cambio.");
    return handoff(org, conversationId);
  }
  const url = `${pagina.url}/turno/${enlaceTurno(org, booking.id)}`;
  return sendInteractive({ organizationId: org, conversationId, interactive: botonEnlace(TEXTO_CAMBIAR, ROTULO_VER_TURNO, url), text: `${TEXTO_CAMBIAR}\n[${ROTULO_VER_TURNO}]` });
}
