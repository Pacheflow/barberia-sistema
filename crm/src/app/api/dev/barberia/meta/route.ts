import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { canConfigure } from "@/lib/auth/roles";
import { apiError } from "@/lib/api";
import { CatalogoError } from "@/lib/barberia-error";
import { metaSimuladorHabilitado, metaSimInput, entradaMetaSimulada, estadoMetaSimulado } from "@/server/barberia/meta-simulador";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  if (!metaSimuladorHabilitado()) return new Response(null, { status: 404 });
  const s = await requireSession(); if (!s) return apiError(401, "unauthorized", "Inicia sesión");
  if (!canConfigure(s.role)) return apiError(403, "forbidden", "Solo propietario o administrador");
  if (req.method === "POST" && req.headers.get("origin") !== process.env.APP_BASE_URL) return apiError(403, "invalid_origin", "Origen no autorizado");
  try {
    if (req.method === "GET") return Response.json(await estadoMetaSimulado(s.organizationId, new URL(req.url).searchParams.get("conversationId") ?? ""));
    return Response.json(await entradaMetaSimulada(s.organizationId, metaSimInput.parse(await req.json())));
  } catch (e) {
    if (e instanceof ZodError) return apiError(422, "invalid_body", "Datos QA inválidos");
    if (e instanceof CatalogoError) return apiError(e.status, e.code, e.message);
    throw e;
  }
}
export const GET = handler;
export const POST = handler;
