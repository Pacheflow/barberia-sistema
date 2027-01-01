import { z } from "zod";
import { parseBody } from "@/lib/api";
import { MODULOS } from "@/lib/planes/modulos";
import { editarPlan } from "@/server/planes/plataforma";
import { conSuperadmin } from "@/server/planes/superadmin";

export const dynamic = "force-dynamic";

/** Un límite: entero ≥ 0, o null = sin límite. */
const limite = z.number().int().min(0).max(1_000_000).nullable();

const cuerpo = z.object({
  name: z.string().trim().min(1).max(60),
  modules: z.array(z.enum(MODULOS)).max(MODULOS.length),
  maxProfessionals: limite,
  aiMessagesPerMonth: limite,
  broadcastsPerMonth: limite,
});

/** Parte 4 — Edita un plan: nombre, módulos y límites. */
export const PATCH = conSuperadmin(async (actor, req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const body = await parseBody(req, cuerpo);
  if (!body.ok) return body.response;
  return Response.json({ plan: await editarPlan(actor, id, body.data) });
});
