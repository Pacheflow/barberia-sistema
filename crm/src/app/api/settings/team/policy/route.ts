import { z } from "zod";
import { parseBody, withPermiso } from "@/lib/api";
import { getDb, schema as db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { registrarAuditoria } from "@/server/equipo/auditoria";
import { guardarPoliticaEquipo, politicaEquipo } from "@/server/equipo/politica";
import { tieneModulo } from "@/server/planes/modulos";

export const dynamic = "force-dynamic";

/**
 * Parte 3 — «Los profesionales ven la grilla de los demás» (apagado por defecto).
 * Parte 6 — «Recepción carga gastos y cierra la caja» (apagado por defecto;
 * solo con finanzas básicas en el plan).
 */
export const PUT = withPermiso("usuarios", async (session, req: Request) => {
  const body = await parseBody(req, z.object({ professionalsSeeOthers: z.boolean().optional(), receptionFinanceEntry: z.boolean().optional() }).strict().refine((v) => v.professionalsSeeOthers !== undefined || v.receptionFinanceEntry !== undefined, "Mandá algún cambio"));
  if (!body.ok) return body.response;
  if (body.data.receptionFinanceEntry !== undefined && !(await tieneModulo(session.organizationId, "finanzas_basicas"))) return new Response(null, { status: 404 });
  const antes = await politicaEquipo(session.organizationId);
  const politica = await guardarPoliticaEquipo(session.organizationId, body.data);
  const cambios: Record<string, boolean> = {};
  if (antes.professionalsSeeOthers !== politica.professionalsSeeOthers) cambios.professionalsSeeOthers = politica.professionalsSeeOthers;
  if (antes.receptionFinanceEntry !== politica.receptionFinanceEntry) cambios.receptionFinanceEntry = politica.receptionFinanceEntry;
  if (Object.keys(cambios).length) {
    const [u] = await getDb().select({ name: db.user.name, email: db.user.email }).from(db.user).where(eq(db.user.id, session.userId));
    await registrarAuditoria(getDb(), {
      organizationId: session.organizationId,
      actorUserId: session.userId,
      actorLabel: u ? `${u.name} <${u.email}>` : "Cuenta eliminada",
      action: "team.policy_changed",
      detail: cambios,
    });
  }
  return Response.json({ politica });
});
