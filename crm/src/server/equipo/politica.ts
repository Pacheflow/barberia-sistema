import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/** Parte 3 — Lo que el dueño decide sobre su equipo. Sin fila = todo apagado. */
export type PoliticaEquipo = { professionalsSeeOthers: boolean; receptionFinanceEntry: boolean };

export async function politicaEquipo(organizationId: string): Promise<PoliticaEquipo> {
  const t = schema.organizationTeamSetting;
  const [row] = await getDb()
    .select({ professionalsSeeOthers: t.professionalsSeeOthers, receptionFinanceEntry: t.receptionFinanceEntry })
    .from(t)
    .where(eq(t.organizationId, organizationId));
  return row ?? { professionalsSeeOthers: false, receptionFinanceEntry: false };
}

export async function guardarPoliticaEquipo(organizationId: string, cambios: Partial<PoliticaEquipo>): Promise<PoliticaEquipo> {
  const t = schema.organizationTeamSetting;
  const actual = await politicaEquipo(organizationId);
  const nueva = { ...actual, ...cambios };
  await getDb()
    .insert(t)
    .values({ organizationId, ...nueva, updatedAt: new Date() })
    .onConflictDoUpdate({ target: t.organizationId, set: { ...nueva, updatedAt: new Date() } });
  return nueva;
}
