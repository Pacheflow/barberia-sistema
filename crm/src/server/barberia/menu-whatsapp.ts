import { and, asc, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { CatalogoError } from "@/lib/barberia-error";
import { mensajeMisReservas, mensajeOpciones, mensajeReservar, type AccionMenu } from "@/lib/barberia-whatsapp";
import { tieneModulo } from "@/server/planes/modulos";
import { sendInteractive, sendText } from "@/server/inbox/send";
import { publish } from "@/server/events/bus";
import type { BarberiaModo } from "@/server/bot/profile";
import { agenteHabilitado, principal } from "./agente";
import { enlaceCliente, enlacePagina, enlaceTurno, negocioWeb } from "./reservas-web";
import { leerHorarios } from "./horarios";

/**
 * Parte 5 — Qué hace la IA de WhatsApp con la agenda, según el plan:
 *
 * - Profesional en adelante (`reservar_en_chat`): agenda dentro del chat, con
 *   ofertas y botones de confirmación (Fase 5).
 * - Medio (`whatsapp_ia` + `reservas_web`): responde dudas y, para reservar,
 *   manda el menú de dos mensajes: el botón que abre la página de reservas y
 *   «Mis reservas» / «Hablar con alguien». Esos dos botones los contesta el
 *   CRM, sin pasar por la IA.
 */
export async function modoBarberia(org: string): Promise<BarberiaModo> {
  if (!agenteHabilitado()) return null;
  if (await tieneModulo(org, "reservar_en_chat")) return "agenda";
  if (await tieneModulo(org, "reservas_web")) return "menu";
  return null;
}

/** Medio: solo el menú. Con `reservar_en_chat` la IA agenda y no lo usa. */
async function exigirMenu(org: string) {
  if ((await modoBarberia(org)) !== "menu") throw new CatalogoError(404, "not_found", "Menú no disponible en este plan");
}

async function datosNegocio(org: string) {
  const pagina = await enlacePagina(org);
  if (!pagina?.activa) throw new CatalogoError(409, "booking_page_unavailable", "La página de reservas no está activa. Solicita atención humana.");
  const slug = pagina.url.slice(pagina.url.lastIndexOf("/") + 1);
  const negocio = await negocioWeb(slug);
  if (!negocio) throw new CatalogoError(409, "booking_page_unavailable", "La página de reservas no está activa. Solicita atención humana.");
  return { pagina: pagina.url, nombre: negocio.nombre, zona: negocio.zona };
}

/** El enlace de la página con el cliente del chat ya reconocido. */
const paginaDelCliente = (org: string, pagina: string, contactId: string) => `${pagina}?c=${encodeURIComponent(enlaceCliente(org, contactId))}`;

/**
 * Lo pide Nea (herramienta `barberia_menu`): manda los dos mensajes. La
 * identidad del canal tiene que estar verificada, igual que para agendar.
 */
export async function enviarMenu(org: string, conversationId: string) {
  await exigirMenu(org);
  const p = await principal(org, conversationId);
  const n = await datosNegocio(org);
  const reservar = mensajeReservar(n.nombre, paginaDelCliente(org, n.pagina, p.contact.id));
  const opciones = mensajeOpciones();
  const primero = await sendInteractive({ organizationId: org, conversationId, interactive: reservar.interactive, text: reservar.texto });
  const segundo = await sendInteractive({ organizationId: org, conversationId, interactive: opciones.interactive, text: opciones.texto });
  return { sent: true, messageIds: [primero.messageId, segundo.messageId] };
}

/** Los próximos turnos de este cliente, con el enlace de cada uno. */
async function proximosTurnos(org: string, contactId: string, pagina: string, ahora = new Date()) {
  const b = schema.booking;
  const rows = await getDb()
    .select({ id: b.id, servicio: b.serviceNameSnapshot, profesional: b.professionalNameSnapshot, inicio: b.scheduledAt })
    .from(b)
    .where(scoped(b.organizationId, org, and(eq(b.contactId, contactId), eq(b.agendaVersion, 2), eq(b.kind, "session"), eq(b.entryKind, "scheduled"), eq(b.isTest, false), eq(b.status, "agendada"), gt(b.scheduledAt, ahora))))
    .orderBy(asc(b.scheduledAt))
    .limit(5);
  return rows.map(r => ({ servicio: r.servicio ?? "Turno", profesional: r.profesional, inicio: r.inicio, url: `${pagina}/turno/${enlaceTurno(org, r.id)}` }));
}

/**
 * La respuesta del CRM a un botón del menú, después de guardar el entrante.
 * «Hablar con alguien» deja la conversación para una persona; «Mis reservas»
 * lista los turnos que vienen. Un fallo de envío queda en la bandeja.
 */
export async function responderMenu(org: string, conversationId: string, accion: AccionMenu) {
  if (accion === "persona") {
    await sendText({ organizationId: org, conversationId, text: "Te paso con una persona del equipo. Te va a escribir por acá.", aiGenerated: true }).catch(() => {});
    const c = schema.conversation;
    await getDb().update(c).set({ aiEnabled: false, handoffAt: new Date(), handoffReason: "cliente", updatedAt: new Date() }).where(scoped(c.organizationId, org, eq(c.id, conversationId)));
    publish(org, { type: "conversation.updated", data: { conversation: { id: conversationId } } });
    return;
  }
  await exigirMenu(org);
  const p = await principal(org, conversationId);
  const n = await datosNegocio(org);
  const zona = (await leerHorarios(org)).policy.timezone;
  const turnos = await proximosTurnos(org, p.contact.id, n.pagina);
  const r = mensajeMisReservas(turnos, zona, paginaDelCliente(org, n.pagina, p.contact.id));
  if (r.tipo === "interactivo") await sendInteractive({ organizationId: org, conversationId, interactive: r.interactive, text: r.texto });
  else await sendText({ organizationId: org, conversationId, text: r.texto, aiGenerated: true });
}
