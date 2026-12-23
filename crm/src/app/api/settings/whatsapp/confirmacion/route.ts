import { z } from "zod";
import { apiError, parseBody, withPermiso } from "@/lib/api";
import { CatalogoError } from "@/lib/barberia-error";
import { HORAS_CONFIRMACION } from "@/lib/barberia-confirmacion";
import { TemplateError, templateErrorStatus } from "@/server/whatsapp/templates";
import { tieneModulo } from "@/server/planes/modulos";
import { estadoConfirmacion, guardarPolitica, pedirPlantilla } from "@/server/barberia/confirmacion";

export const dynamic = "force-dynamic";

/**
 * Parte 5 — La confirmación de turnos por WhatsApp en Configuración ›
 * WhatsApp. Sin el módulo en el plan, 404 vacío, como si no existiera.
 */
const sinModulo = () => new Response(null, { status: 404 });

export const GET = withPermiso("config.whatsapp", async (session) => {
  const estado = await estadoConfirmacion(session.organizationId);
  if (!estado.disponible) return sinModulo();
  return Response.json(estado);
});

const putSchema = z
  .object({
    enabled: z.boolean(),
    hoursBefore: z.union([z.literal(HORAS_CONFIRMACION[0]), z.literal(HORAS_CONFIRMACION[1]), z.literal(HORAS_CONFIRMACION[2])]),
  })
  .strict();

export const PUT = withPermiso("config.whatsapp", async (session, req: Request) => {
  if (!(await tieneModulo(session.organizationId, "confirmacion"))) return sinModulo();
  const body = await parseBody(req, putSchema);
  if (!body.ok) return body.response;
  await guardarPolitica(session.organizationId, session.userId, body.data);
  return Response.json(await estadoConfirmacion(session.organizationId));
});

/** Volver a pedirle la plantilla a Meta (por ejemplo, si la rechazó). */
export const POST = withPermiso("config.whatsapp", async (session) => {
  try {
    await pedirPlantilla(session.organizationId, { forzar: true });
  } catch (e) {
    if (e instanceof CatalogoError) return e.status === 404 ? sinModulo() : apiError(e.status, e.code, e.message);
    if (e instanceof TemplateError) return apiError(templateErrorStatus(e), e.code, e.message);
    throw e;
  }
  return Response.json(await estadoConfirmacion(session.organizationId));
});
