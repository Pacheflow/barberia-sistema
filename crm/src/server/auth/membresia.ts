import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { rolDe } from "@/lib/auth/permisos";

/**
 * Parte 3 — La membresía de una cuenta, con su perfil de profesional. Aparte
 * de `session.ts` porque también la lee el inicio de sesión
 * (`src/lib/auth/index.ts`) y así no hay import circular.
 */
export type Membresia = {
  organizationId: string;
  role: string;
  mustChangePassword: boolean;
  disabledAt: Date | null;
  professionalId: string | null;
  professionalActive: boolean | null;
};

/**
 * La membresía en BD es la fuente de verdad de org + rol (la sesión puede
 * crearse antes de que exista, en el registro inicial). Se lee en CADA
 * pedido: un cambio de rol, quitar el acceso o desactivar al profesional
 * rigen desde el pedido siguiente.
 */
export async function membresiaDe(userId: string): Promise<Membresia | null> {
  const m = schema.member, p = schema.professional;
  const [row] = await getDb()
    .select({
      organizationId: m.organizationId,
      role: m.role,
      mustChangePassword: m.mustChangePassword,
      disabledAt: m.disabledAt,
      professionalId: p.id,
      professionalActive: p.active,
    })
    .from(m)
    .leftJoin(p, and(eq(p.organizationId, m.organizationId), eq(p.userId, m.userId)))
    .where(eq(m.userId, userId))
    .orderBy(sql`${m.createdAt} asc`)
    .limit(1);
  return row ?? null;
}

/**
 * ¿Puede entrar esta membresía? Sin acceso si se le quitó el acceso o si es
 * un profesional cuyo perfil está desactivado. El mismo criterio corta el
 * inicio de sesión (`src/lib/auth/index.ts`).
 */
export function accesoBloqueado(m: Pick<Membresia, "role" | "disabledAt" | "professionalId" | "professionalActive">): string | null {
  if (m.disabledAt) return "Tu acceso está desactivado. Hablá con el dueño del negocio.";
  if (rolDe(m.role) === "profesional" && m.professionalId && m.professionalActive === false)
    return "Tu perfil de profesional está desactivado. Hablá con el dueño del negocio.";
  return null;
}

