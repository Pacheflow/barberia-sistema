import { sql, type SQL } from "drizzle-orm";
import { schema } from "@/lib/db";

/**
 * Parte 3 — Los clientes que atendió un profesional: los que tienen algún
 * turno (de cualquier estado) con él. Sin perfil vinculado, ninguno.
 */
export function atendidosPor(professionalId: string | null): SQL {
  if (!professionalId) return sql`false`;
  const c = schema.contact;
  return sql`exists (select 1 from booking b where b.organization_id = ${c.organizationId} and b.contact_id = ${c.id} and b.professional_id = ${professionalId} and b.is_test = false)`;
}
