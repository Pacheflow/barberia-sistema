import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { publish } from "@/server/events/bus";

/**
 * Parte 3 — A esta cuenta le cambió el rol o el acceso: se cierran sus
 * conexiones en vivo (SSE) para que, al reconectar, rija lo nuevo. Con
 * `cerrarSesiones`, además se borran sus sesiones: queda afuera en el pedido
 * siguiente y el login le explica por qué.
 */
export async function aplicarCambioDeAcceso(
  organizationId: string,
  userId: string,
  { cerrarSesiones = false }: { cerrarSesiones?: boolean } = {}
): Promise<void> {
  if (cerrarSesiones) await getDb().delete(schema.session).where(eq(schema.session.userId, userId));
  try {
    publish(organizationId, { type: "access.changed", data: { userId } });
  } catch {
    console.error("[equipo] no se pudo avisar el cambio de acceso");
  }
}
