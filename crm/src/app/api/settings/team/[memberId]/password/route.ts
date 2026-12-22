import { z } from "zod";
import { apiError, parseBody, withPermiso } from "@/lib/api";
import { ErrorEquipo, regenerarContrasena } from "@/server/equipo/usuarios";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ memberId: string }> };

/** Parte 3 — Nueva contraseña temporal; al entrar hay que cambiarla. */
export const POST = withPermiso("usuarios", async (session, req: Request, ctx: Params) => {
  const { memberId } = await ctx.params;
  const body = await parseBody(req, z.object({ password: z.string().min(8).max(128) }).strict());
  if (!body.ok) return body.response;
  try {
    await regenerarContrasena(session, memberId, body.data.password);
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorEquipo) return apiError(err.status, err.code, err.message);
    throw err;
  }
});
