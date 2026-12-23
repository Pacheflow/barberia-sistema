import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { esModulo, type Modulo } from "@/lib/planes/modulos";

/**
 * Parte 4 — La verificación central de módulos. La usan páginas, APIs,
 * webhook, worker de despacho, Nea (API del bot) y el envío por WhatsApp.
 *
 *   tieneModulo(negocio, m) = la instalación lo tiene
 *                             Y (el plan del negocio lo incluye O es un extra «a medida»)
 *
 * El rol se suma aparte (`permitido` en `src/lib/planes/modulos.ts`).
 */

/** Plan que se usa si un negocio todavía no tiene fila en `organization_plan`. */
export const PLAN_POR_DEFECTO = "basico";

/**
 * Qué módulos existen en esta instalación. Los que todavía no están
 * construidos (llegan en las Partes 5 y 6) no se ofrecen aunque el plan los
 * incluya: no hay nada que mostrar. Las banderas de despliegue siguen
 * mandando sobre lo instalado.
 */
export function moduloInstalado(modulo: Modulo, env: Record<string, string | undefined> = process.env): boolean {
  const catalogo = env.BARBERIA_CATALOGO === "on";
  switch (modulo) {
    case "agenda":
    // Parte 5 — La página de reservas usa el motor de la agenda.
    case "reservas_web":
    // Parte 5 — La confirmación por WhatsApp marca la asistencia en la agenda.
    case "confirmacion":
    // Parte 6 — Las finanzas suman los cobros de la agenda.
    case "finanzas_basicas":
      return catalogo;
    case "bandeja":
    case "whatsapp_ia":
      return true;
    // Profesional — La IA agenda en el chat con el motor de la agenda (Fase 5).
    case "reservar_en_chat":
      return catalogo && env.BARBERIA_AGENT === "on";
    // Se encienden aquí cuando existan.
    case "recordatorios":
    case "lista_espera":
    case "recuperar_inactivos":
    case "avisos_masivos":
    case "finanzas_avanzadas":
    case "sucursales":
      return false;
  }
}

export type PlanDelNegocio = {
  planId: string;
  planName: string;
  /** Lo que dice el plan + los extras, sin filtrar por instalación. */
  contratados: Modulo[];
  extras: Modulo[];
  /** Lo que efectivamente tiene: contratado e instalado. */
  modulos: Modulo[];
  limites: {
    maxProfessionals: number | null;
    maxUsers: number | null;
    aiMessagesPerMonth: number | null;
    broadcastsPerMonth: number | null;
  };
};

const soloModulos = (xs: unknown): Modulo[] =>
  Array.isArray(xs) ? xs.filter((x): x is Modulo => typeof x === "string" && esModulo(x)) : [];

/**
 * Caché corta en memoria: el menú, el layout y cada API preguntan lo mismo
 * varias veces por navegación. Un cambio desde Plataforma la invalida
 * (`olvidarPlan`); en otra instancia del servidor tarda a lo sumo `TTL_MS`.
 */
const TTL_MS = 30_000;
const cache = new Map<string, { vence: number; valor: PlanDelNegocio }>();

export function olvidarPlan(organizationId?: string): void {
  if (organizationId) cache.delete(organizationId);
  else cache.clear();
}

async function leerPlan(organizationId: string): Promise<PlanDelNegocio> {
  const db = getDb();
  const [fila] = await db
    .select({ planId: schema.organizationPlan.planId, extras: schema.organizationPlan.extraModules })
    .from(schema.organizationPlan)
    .where(eq(schema.organizationPlan.organizationId, organizationId))
    .limit(1);
  const planId = fila?.planId ?? PLAN_POR_DEFECTO;
  const [p] = await db.select().from(schema.plan).where(eq(schema.plan.id, planId)).limit(1);
  const extras = soloModulos(fila?.extras);
  const contratados = [...new Set([...soloModulos(p?.modules), ...extras])];
  return {
    planId,
    planName: p?.name ?? planId,
    contratados,
    extras,
    modulos: contratados.filter((m) => moduloInstalado(m)),
    limites: {
      maxProfessionals: p?.maxProfessionals ?? null,
      maxUsers: p?.maxUsers ?? null,
      aiMessagesPerMonth: p?.aiMessagesPerMonth ?? null,
      broadcastsPerMonth: p?.broadcastsPerMonth ?? null,
    },
  };
}

export async function planDe(organizationId: string): Promise<PlanDelNegocio> {
  const ahora = Date.now();
  const hit = cache.get(organizationId);
  if (hit && hit.vence > ahora) return hit.valor;
  const valor = await leerPlan(organizationId);
  cache.set(organizationId, { vence: ahora + TTL_MS, valor });
  return valor;
}

export async function modulosDe(organizationId: string): Promise<Modulo[]> {
  return (await planDe(organizationId)).modulos;
}

export async function tieneModulo(organizationId: string, modulo: Modulo): Promise<boolean> {
  return (await modulosDe(organizationId)).includes(modulo);
}

/** Lo que responde una superficie de un módulo apagado: como si no existiera. */
export function moduloApagado(): Response {
  return new Response(null, { status: 404 });
}
