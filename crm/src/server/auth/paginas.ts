import { notFound, redirect } from "next/navigation";
import { getSessionOrNull, type SessionContext } from "@/lib/auth/session";
import { puede, type Capacidad } from "@/lib/auth/permisos";
import { moduloDeCapacidad } from "@/lib/planes/modulos";
import { tieneModulo } from "@/server/planes/modulos";

/**
 * Parte 3 — Para páginas: sin sesión, al login; sin la capacidad, 404 (lo
 * que un rol no puede usar no existe para él, tampoco por URL directa).
 * Parte 4 — Lo mismo si el plan del negocio no incluye el módulo.
 */
export async function exigirCapacidad(capacidad: Capacidad): Promise<SessionContext> {
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  if (!puede(session.role, capacidad)) notFound();
  const modulo = moduloDeCapacidad(capacidad);
  if (modulo && !(await tieneModulo(session.organizationId, modulo))) notFound();
  return session;
}
