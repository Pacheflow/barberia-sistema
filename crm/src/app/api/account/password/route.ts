import { headers } from "next/headers";
import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { getAuth } from "@/lib/auth";
import { requireSessionPermitiendoCambio, UnauthorizedError } from "@/lib/auth/session";
import { contrasenaCambiada } from "@/server/equipo/usuarios";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8, "La nueva contraseña necesita al menos 8 caracteres").max(128),
  })
  .strict()
  .refine((v) => v.currentPassword !== v.newPassword, "La nueva contraseña tiene que ser distinta de la actual");

/**
 * Parte 3 — Cambiar la propia contraseña. Es la única API que acepta una
 * sesión con la contraseña temporal sin cambiar (además del cierre de sesión).
 */
export async function POST(req: Request) {
  let session;
  try {
    session = await requireSessionPermitiendoCambio();
  } catch (err) {
    if (err instanceof UnauthorizedError) return apiError(401, "unauthorized", "No autenticado");
    throw err;
  }
  const body = await parseBody(req, schema);
  if (!body.ok) return body.response;
  let respuesta: { headers: Headers };
  try {
    // Con `revokeOtherSessions` Better Auth cierra todas las sesiones y abre
    // una nueva: su cookie hay que reenviarla o el usuario queda afuera.
    respuesta = await getAuth().api.changePassword({
      body: { currentPassword: body.data.currentPassword, newPassword: body.data.newPassword, revokeOtherSessions: true },
      headers: await headers(),
      returnHeaders: true,
    });
  } catch {
    return apiError(422, "invalid_password", "La contraseña actual no es correcta");
  }
  await contrasenaCambiada(session.organizationId, session.userId);
  const res = Response.json({ ok: true });
  for (const cookie of respuesta.headers.getSetCookie()) res.headers.append("set-cookie", cookie);
  return res;
}
