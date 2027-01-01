import { sesionDeAuth } from "@/lib/auth/session";
import { PlataformaError } from "./plataforma";

/**
 * Parte 4 — Quién es superadministrador mientras no exista el panel completo
 * (Parte 7): los correos de `SUPERADMIN_EMAILS`, separados por coma. Sin la
 * variable, nadie lo es.
 */
export function correosSuperadmin(raw: string | undefined = process.env.SUPERADMIN_EMAILS): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function esCorreoSuperadmin(email: string | null | undefined, raw?: string): boolean {
  return !!email && correosSuperadmin(raw).has(email.trim().toLowerCase());
}

/** La sesión actual, si es de un superadministrador; si no, null. */
export async function superadminActual(): Promise<{ userId: string; email: string; name: string } | null> {
  const s = await sesionDeAuth().catch(() => null);
  if (!s || !esCorreoSuperadmin(s.user.email)) return null;
  return { userId: s.user.id, email: s.user.email, name: s.user.name };
}

/**
 * Envuelve una ruta de `/api/plataforma/*`: sin sesión de superadmin responde
 * 404 vacío (la ruta «no existe» para nadie más). Los errores no controlados
 * salen como 500 sin stack, igual que `withAuth`.
 */
export function conSuperadmin<Args extends unknown[]>(
  handler: (actor: { userId: string; email: string; name: string }, ...args: Args) => Promise<Response>
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    const actor = await superadminActual();
    if (!actor) return new Response(null, { status: 404 });
    try {
      return await handler(actor, ...args);
    } catch (err) {
      if (err instanceof PlataformaError) {
        return Response.json({ error: { code: err.code, message: err.message } }, { status: err.status });
      }
      console.error("[plataforma] error no controlado:", err);
      return Response.json({ error: { code: "internal", message: "Error interno" } }, { status: 500 });
    }
  };
}
