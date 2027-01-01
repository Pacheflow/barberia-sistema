import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";

/**
 * Parte 3 — Registro de auditoría de usuarios: quién hizo qué, a quién, qué
 * cambió y cuándo. Lo reutiliza el «entrar como soporte» (Parte 7).
 */
export type AccionAuditoria =
  | "user.created"
  | "user.role_changed"
  | "user.professional_linked"
  | "user.professional_unlinked"
  | "user.access_removed"
  | "user.access_restored"
  | "user.password_reset"
  | "user.password_changed"
  | "team.policy_changed"
  // Parte 4 — Plataforma (superadministrador).
  | "plan.changed"
  | "plan.modules_changed"
  | "plan.definition_changed";

type Db = ReturnType<typeof getDb>;
type Escritor = Pick<Db, "insert">;

export async function registrarAuditoria(
  db: Escritor,
  entrada: {
    organizationId: string;
    actorUserId: string | null;
    actorLabel: string;
    targetUserId?: string | null;
    targetLabel?: string | null;
    action: AccionAuditoria;
    detail?: Record<string, unknown>;
  }
): Promise<void> {
  await db.insert(schema.auditLog).values({
    id: newId("auditLog"),
    organizationId: entrada.organizationId,
    actorUserId: entrada.actorUserId,
    actorLabel: entrada.actorLabel,
    targetUserId: entrada.targetUserId ?? null,
    targetLabel: entrada.targetLabel ?? null,
    action: entrada.action,
    detail: entrada.detail ?? {},
  });
}

export async function listarAuditoria(organizationId: string, limite = 100) {
  const a = schema.auditLog;
  const rows = await getDb()
    .select()
    .from(a)
    .where(eq(a.organizationId, organizationId))
    .orderBy(desc(a.createdAt), desc(a.id))
    .limit(limite);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
