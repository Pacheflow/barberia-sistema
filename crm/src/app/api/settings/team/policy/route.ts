import { z } from "zod";
import { parseBody, withPermiso } from "@/lib/api";
import { getDb, schema as db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { registrarAuditoria } from "@/server/equipo/auditoria";
import { guardarPoliticaEquipo, politicaEquipo } from "@/server/equipo/politica";

export const dynamic = "force-dynamic";

/** Parte 3 — «Los profesionales ven la grilla de los demás» (apagado por defecto). */
export const PUT = withPermiso("usuarios", async (session, req: Request) => {
  const body = await parseBody(req, z.object({ professionalsSeeOthers: z.boolean() }).strict());
  if (!body.ok) return body.response;
  const antes = await politicaEquipo(session.organizationId);
  const politica = await guardarPoliticaEquipo(session.organizationId, body.data);
  if (antes.professionalsSeeOthers !== politica.professionalsSeeOthers) {
    const [u] = await getDb().select({ name: db.user.name, email: db.user.email }).from(db.user).where(eq(db.user.id, session.userId));
    await registrarAuditoria(getDb(), {
      organizationId: session.organizationId,
      actorUserId: session.userId,
      actorLabel: u ? `${u.name} <${u.email}>` : "Cuenta eliminada",
      action: "team.policy_changed",
      detail: { professionalsSeeOthers: politica.professionalsSeeOthers },
    });
  }
  return Response.json({ politica });
});
