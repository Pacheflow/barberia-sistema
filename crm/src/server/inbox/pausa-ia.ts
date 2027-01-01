import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { publish } from "@/server/events/bus";

/**
 * 6B — Cuándo se pausa y cuándo vuelve la IA en una conversación.
 *
 * - Alguien del equipo responde desde el panel: la IA se pausa, igual que si
 *   respondiera desde el celular de la tienda (`manual_reply`, en ingest.ts).
 *   Así no contestan los dos a la vez.
 * - Una pausa automática (el cliente pidió una persona, respondió el equipo,
 *   un error) se levanta sola cuando el cliente vuelve a escribir y pasó el
 *   tiempo que eligió el negocio sin que nadie del equipo escribiera.
 *
 * La pausa que el dueño pone a mano desde la ficha no tiene `handoffAt`, así
 * que nunca vuelve sola. Tampoco vuelve tras `hostilidad`.
 */

/** Por defecto, si el negocio todavía no eligió. */
export const MINUTOS_VUELTA_POR_DEFECTO = 120;

/** Las opciones que ofrece Ajustes (0 = no vuelve sola). */
export const OPCIONES_VUELTA = [0, 30, 60, 120, 240, 480, 1440] as const;

const NO_VUELVE = new Set(["hostilidad"]);

export async function pausarPorRespuestaDelPanel(organizationId: string, conversationId: string): Promise<boolean> {
  const c = schema.conversation;
  const ahora = new Date();
  const rows = await getDb()
    .update(c)
    .set({ aiEnabled: false, handoffAt: ahora, handoffReason: "panel_reply", updatedAt: ahora })
    // Solo si no estaba ya pausada: no se pisa el motivo ni la hora original.
    .where(scoped(c.organizationId, organizationId, eq(c.id, conversationId), eq(c.aiEnabled, true), isNull(c.handoffAt)))
    .returning({ id: c.id });
  if (rows.length) publish(organizationId, { type: "conversation.updated", data: { conversation: { id: conversationId } } });
  return rows.length > 0;
}

export async function minutosParaVolver(organizationId: string): Promise<number> {
  const a = schema.agentProfile;
  const [row] = await getDb().select({ m: a.resumeAfterMinutes }).from(a).where(scoped(a.organizationId, organizationId)).limit(1);
  return row?.m ?? MINUTOS_VUELTA_POR_DEFECTO;
}

/** ¿Ya puede volver? Pura, para probarla sin base. */
export function puedeVolver(p: {
  aiEnabled: boolean;
  handoffAt: Date | null;
  handoffReason: string | null;
  ultimoDelEquipo: Date | null;
  minutos: number;
  ahora: Date;
}): boolean {
  if (p.aiEnabled || !p.handoffAt || !p.handoffReason || NO_VUELVE.has(p.handoffReason) || p.minutos <= 0) return false;
  const desde = Math.max(+p.handoffAt, p.ultimoDelEquipo ? +p.ultimoDelEquipo : 0);
  return +p.ahora - desde >= p.minutos * 60000;
}

/** Al entrar un mensaje del cliente, antes de despachar al cerebro. */
export async function reanudarIaSiToca(organizationId: string, conversationId: string, ahora = new Date()): Promise<boolean> {
  const db = getDb();
  const c = schema.conversation, m = schema.message;
  const [conv] = await db
    .select({ aiEnabled: c.aiEnabled, handoffAt: c.handoffAt, handoffReason: c.handoffReason })
    .from(c)
    .where(scoped(c.organizationId, organizationId, eq(c.id, conversationId)))
    .limit(1);
  if (!conv || conv.aiEnabled || !conv.handoffAt) return false;
  // Lo que escribió una persona del equipo (panel o celular), no la IA ni
  // una plantilla automática.
  const [ultimo] = await db
    .select({ en: m.createdAt })
    .from(m)
    .where(scoped(m.organizationId, organizationId, eq(m.conversationId, conversationId), eq(m.direction, "out"), inArray(m.origin, ["operator", "manual"])))
    .orderBy(desc(m.createdAt))
    .limit(1);
  const minutos = await minutosParaVolver(organizationId);
  if (!puedeVolver({ ...conv, ultimoDelEquipo: ultimo?.en ?? null, minutos, ahora })) return false;
  const rows = await db
    .update(c)
    .set({ aiEnabled: true, handoffAt: null, handoffReason: null, updatedAt: ahora })
    // Si entretanto alguien la tocó (otra pausa, una reactivación), no se pisa.
    .where(scoped(c.organizationId, organizationId, and(eq(c.id, conversationId), eq(c.handoffAt, conv.handoffAt))))
    .returning({ id: c.id });
  if (!rows.length) return false;
  console.log(`[ia] vuelve sola en ${conversationId} tras ${minutos} min sin el equipo`);
  publish(organizationId, { type: "conversation.updated", data: { conversation: { id: conversationId } } });
  return true;
}
