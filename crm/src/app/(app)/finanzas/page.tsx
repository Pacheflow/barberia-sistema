import { notFound } from "next/navigation";
import { getSessionOrNull } from "@/lib/auth/session";
import { catalogoEnabled } from "@/server/barberia/http";
import { diaLocal } from "@/server/barberia/disponibilidad";
import { accesoFinanzas } from "@/server/barberia/finanzas";
import { FinanzasCliente } from "@/components/finanzas/finanzas-cliente";

export const dynamic = "force-dynamic";

/**
 * Parte 6 — Finanzas básicas (plan Medio). Dueño y administración ven todo;
 * Recepción, si el dueño la habilitó, solo carga gastos y cierra la caja sin
 * ver cuánto debería haber. Sin el módulo o sin acceso: 404.
 */
export default async function FinanzasPage() {
  const session = await getSessionOrNull();
  if (!session || !catalogoEnabled()) notFound();
  const acceso = await accesoFinanzas(session);
  if (!acceso) notFound();
  return <FinanzasCliente modo={acceso} initialDate={diaLocal(new Date(), "America/Asuncion")} />;
}
