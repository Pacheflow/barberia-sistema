import { asc, count, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { esModulo, type Modulo } from "@/lib/planes/modulos";
import { registrarAuditoria } from "@/server/equipo/auditoria";
import { resolveActiveOrganizationId } from "@/server/auth/on-signup";
import { olvidarPlan, PLAN_POR_DEFECTO } from "./modulos";

/**
 * Parte 4 — Lo que hace la pantalla Plataforma: ver los negocios con su plan,
 * cambiarles el plan, prenderles módulos «a medida» y editar los planes
 * (nombre, módulos y límites). Solo la usa el superadministrador
 * (`SUPERADMIN_EMAILS`); quien la llama ya lo verificó.
 *
 * Nada de esto borra datos: bajar de plan solo deja de mostrar lo que el plan
 * nuevo no incluye.
 */

export type PlanDto = {
  id: string;
  name: string;
  position: number;
  modules: Modulo[];
  maxProfessionals: number | null;
  aiMessagesPerMonth: number | null;
  broadcastsPerMonth: number | null;
};

export type NegocioDto = {
  id: string;
  name: string;
  planId: string;
  extras: Modulo[];
  profesionalesActivos: number;
  usuarios: number;
};

export type Actor = { userId: string; email: string; name: string };

const soloModulos = (xs: readonly string[] | null | undefined): Modulo[] =>
  [...new Set((xs ?? []).filter(esModulo))];

export class PlataformaError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export async function listarPlanes(): Promise<PlanDto[]> {
  const filas = await getDb().select().from(schema.plan).orderBy(asc(schema.plan.position));
  return filas.map((p) => ({
    id: p.id,
    name: p.name,
    position: p.position,
    modules: soloModulos(p.modules),
    maxProfessionals: p.maxProfessionals,
    aiMessagesPerMonth: p.aiMessagesPerMonth,
    broadcastsPerMonth: p.broadcastsPerMonth,
  }));
}

export async function listarNegocios(): Promise<NegocioDto[]> {
  const db = getDb();
  const [orgs, planes, profes, miembros] = await Promise.all([
    db.select({ id: schema.organization.id, name: schema.organization.name, metadata: schema.organization.metadata }).from(schema.organization).orderBy(asc(schema.organization.name)),
    db.select().from(schema.organizationPlan),
    db
      .select({ org: schema.professional.organizationId, n: count() })
      .from(schema.professional)
      .where(eq(schema.professional.active, true))
      .groupBy(schema.professional.organizationId),
    db.select({ org: schema.member.organizationId, n: count() }).from(schema.member).groupBy(schema.member.organizationId),
  ]);
  const planDe = new Map(planes.map((p) => [p.organizationId, p]));
  const nProfes = new Map(profes.map((p) => [p.org, p.n]));
  const nMiembros = new Map(miembros.map((m) => [m.org, m.n]));
  return orgs.map((o) => ({
    id: o.id,
    name: nombreVisible(o.name, o.metadata),
    planId: planDe.get(o.id)?.planId ?? PLAN_POR_DEFECTO,
    extras: soloModulos(planDe.get(o.id)?.extraModules),
    profesionalesActivos: nProfes.get(o.id) ?? 0,
    usuarios: nMiembros.get(o.id) ?? 0,
  }));
}

/** El nombre que el negocio muestra (Configuración › Marca); si no puso uno, el interno. */
function nombreVisible(interno: string, metadata: string | null): string {
  try {
    const meta = metadata ? (JSON.parse(metadata) as { branding?: { name?: unknown } }) : {};
    const n = meta.branding?.name;
    return typeof n === "string" && n.trim() ? n.trim() : interno;
  } catch {
    return interno;
  }
}

const etiqueta = (a: Actor) => `${a.name} <${a.email}>`;

/** Cambia el plan y/o los módulos «a medida» de un negocio. */
export async function cambiarPlanDeNegocio(
  actor: Actor,
  organizationId: string,
  cambio: { planId?: string; extras?: string[] }
): Promise<NegocioDto> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const [org] = await tx.select({ id: schema.organization.id }).from(schema.organization).where(eq(schema.organization.id, organizationId));
    if (!org) throw new PlataformaError(404, "not_found", "No existe ese negocio");
    if (cambio.planId) {
      const [p] = await tx.select({ id: schema.plan.id }).from(schema.plan).where(eq(schema.plan.id, cambio.planId));
      if (!p) throw new PlataformaError(422, "invalid_plan", "No existe ese plan");
    }
    const [antes] = await tx.select().from(schema.organizationPlan).where(eq(schema.organizationPlan.organizationId, organizationId)).for("update");
    const planAntes = antes?.planId ?? PLAN_POR_DEFECTO;
    const extrasAntes = soloModulos(antes?.extraModules);
    const planNuevo = cambio.planId ?? planAntes;
    const extrasNuevos = cambio.extras ? soloModulos(cambio.extras) : extrasAntes;

    await tx
      .insert(schema.organizationPlan)
      .values({ organizationId, planId: planNuevo, extraModules: extrasNuevos, updatedBy: actor.userId })
      .onConflictDoUpdate({
        target: schema.organizationPlan.organizationId,
        set: { planId: planNuevo, extraModules: extrasNuevos, updatedAt: new Date(), updatedBy: actor.userId },
      });

    if (planNuevo !== planAntes) {
      await registrarAuditoria(tx, {
        organizationId,
        actorUserId: actor.userId,
        actorLabel: etiqueta(actor),
        action: "plan.changed",
        detail: { from: planAntes, to: planNuevo },
      });
    }
    const mismo = extrasNuevos.length === extrasAntes.length && extrasNuevos.every((m) => extrasAntes.includes(m));
    if (!mismo) {
      await registrarAuditoria(tx, {
        organizationId,
        actorUserId: actor.userId,
        actorLabel: etiqueta(actor),
        action: "plan.modules_changed",
        detail: { from: extrasAntes, to: extrasNuevos },
      });
    }
  });
  olvidarPlan(organizationId);
  const negocio = (await listarNegocios()).find((n) => n.id === organizationId);
  if (!negocio) throw new PlataformaError(404, "not_found", "No existe ese negocio");
  return negocio;
}

/** Edita la definición de un plan: nombre, módulos y límites. */
export async function editarPlan(
  actor: Actor,
  planId: string,
  cambio: {
    name: string;
    modules: string[];
    maxProfessionals: number | null;
    aiMessagesPerMonth: number | null;
    broadcastsPerMonth: number | null;
  }
): Promise<PlanDto> {
  const db = getDb();
  const modules = soloModulos(cambio.modules);
  const [antes] = await db.select().from(schema.plan).where(eq(schema.plan.id, planId));
  if (!antes) throw new PlataformaError(404, "not_found", "No existe ese plan");
  await db
    .update(schema.plan)
    .set({
      name: cambio.name.trim(),
      modules,
      maxProfessionals: cambio.maxProfessionals,
      aiMessagesPerMonth: cambio.aiMessagesPerMonth,
      broadcastsPerMonth: cambio.broadcastsPerMonth,
      updatedAt: sql`now()`,
    })
    .where(eq(schema.plan.id, planId));
  // El registro de auditoría es por negocio: queda en el del superadmin, si
  // tiene uno.
  const suOrg = await resolveActiveOrganizationId(actor.userId);
  if (suOrg) {
    await registrarAuditoria(db, {
      organizationId: suOrg,
      actorUserId: actor.userId,
      actorLabel: etiqueta(actor),
      action: "plan.definition_changed",
      detail: {
        plan: planId,
        antes: {
          name: antes.name,
          modules: antes.modules,
          maxProfessionals: antes.maxProfessionals,
          aiMessagesPerMonth: antes.aiMessagesPerMonth,
          broadcastsPerMonth: antes.broadcastsPerMonth,
        },
        despues: { ...cambio, modules },
      },
    });
  }
  olvidarPlan();
  const plan = (await listarPlanes()).find((p) => p.id === planId);
  if (!plan) throw new PlataformaError(404, "not_found", "No existe ese plan");
  return plan;
}
