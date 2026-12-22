import { withPermiso } from "@/lib/api";
import { resumenNoLeidos } from "@/server/inbox/queries";

export const dynamic = "force-dynamic";

/**
 * Parte 2 — El globito del menú: totales sin leer (y, con `conversationId`,
 * el nombre del contacto para el aviso del sistema). Reemplaza bajar la lista
 * completa de la Bandeja solo para contar.
 */
export const GET = withPermiso("whatsapp", async (session, req: Request) => {
  const conversationId = new URL(req.url).searchParams.get("conversationId")?.trim() || undefined;
  return Response.json(await resumenNoLeidos(session.organizationId, conversationId));
});
