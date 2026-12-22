import { z } from "zod";
import { parseBody } from "@/lib/api";
import { MODULOS } from "@/lib/planes/modulos";
import { cambiarPlanDeNegocio } from "@/server/planes/plataforma";
import { conSuperadmin } from "@/server/planes/superadmin";

export const dynamic = "force-dynamic";

const cuerpo = z
  .object({
    planId: z.string().min(1).max(64).optional(),
    extras: z.array(z.enum(MODULOS)).max(MODULOS.length).optional(),
  })
  .refine((c) => c.planId !== undefined || c.extras !== undefined, "Falta planId o extras");

/** Parte 4 — Cambia el plan y/o los módulos «a medida» de un negocio. */
export const PATCH = conSuperadmin(async (actor, req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const body = await parseBody(req, cuerpo);
  if (!body.ok) return body.response;
  return Response.json({ negocio: await cambiarPlanDeNegocio(actor, id, body.data) });
});
