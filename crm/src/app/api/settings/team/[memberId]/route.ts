import { z } from "zod";
import { apiError, parseBody, withPermiso } from "@/lib/api";
import { ROLES, type Rol } from "@/lib/auth/permisos";
import { cambiarCuenta, ErrorEquipo } from "@/server/equipo/usuarios";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ memberId: string }> };

const schema = z
  .object({
    role: z.enum(ROLES as unknown as [Rol, ...Rol[]]).optional(),
    professionalId: z.string().min(1).max(100).nullable().optional(),
    acceso: z.enum(["quitar", "restaurar"]).optional(),
  })
  .strict();

/** Parte 3 — Cambiar rol, vínculo con profesional o acceso de una cuenta. */
export const PATCH = withPermiso("usuarios", async (session, req: Request, ctx: Params) => {
  const { memberId } = await ctx.params;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.response;
  try {
    await cambiarCuenta(session, memberId, body.data);
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorEquipo) return apiError(err.status, err.code, err.message);
    throw err;
  }
});
