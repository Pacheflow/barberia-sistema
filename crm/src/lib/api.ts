import { z } from "zod";
import { CambioDeContrasenaPendiente, requireSession, UnauthorizedError, type SessionContext } from "@/lib/auth/session";
import { puede, type Capacidad } from "@/lib/auth/permisos";
import { moduloDeCapacidad } from "@/lib/planes/modulos";
import { moduloApagado, tieneModulo } from "@/server/planes/modulos";

/** Respuesta de error estándar de la API interna (contrato api.md). */
export function apiError(
  status: number,
  code: string,
  message: string
): Response {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * Envuelve un route handler autenticado: resuelve la sesión (401 si no hay),
 * captura errores no controlados (500 sin stack) y deja pasar Response.
 */
export function withAuth<Args extends unknown[]>(
  handler: (session: SessionContext, ...args: Args) => Promise<Response>
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    let session: SessionContext;
    try {
      session = await requireSession();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        return apiError(401, "unauthorized", "No autenticado");
      }
      // Parte 3 — contraseña temporal sin cambiar: la sesión vale, pero no
      // se usa el sistema hasta cambiarla.
      if (err instanceof CambioDeContrasenaPendiente) {
        return apiError(403, "password_change_required", err.message);
      }
      throw err;
    }
    try {
      return await handler(session, ...args);
    } catch (err) {
      console.error("[api] error no controlado:", err);
      return apiError(500, "internal", "Error interno");
    }
  };
}

/** Parte 3 — 403 estándar cuando el rol no tiene la capacidad. */
export function sinPermiso(): Response {
  return apiError(403, "forbidden", "Tu rol no tiene permiso para esto");
}

/**
 * Parte 3 — `withAuth` + la capacidad que la ruta exige (ver
 * `src/lib/auth/permisos.ts`). Sin ella, 403 antes de tocar nada.
 *
 * Parte 4 — Plan × rol: si la capacidad pertenece a un módulo que el plan del
 * negocio no incluye, la ruta responde 404 vacío, como si no existiera (antes
 * que el 403 del rol: no hay nada que revelar sobre ella).
 */
export function withPermiso<Args extends unknown[]>(
  capacidad: Capacidad,
  handler: (session: SessionContext, ...args: Args) => Promise<Response>
): (...args: Args) => Promise<Response> {
  return withAuth(async (session, ...args: Args) => {
    const modulo = moduloDeCapacidad(capacidad);
    if (modulo && !(await tieneModulo(session.organizationId, modulo))) return moduloApagado();
    return puede(session.role, capacidad) ? handler(session, ...args) : sinPermiso();
  });
}

/** Parsea el body JSON con un esquema Zod; inválido → Response 422. */
export async function parseBody<T>(
  req: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: apiError(422, "invalid_body", "El body debe ser JSON válido"),
    };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    return {
      ok: false,
      response: apiError(422, "invalid_body", detail),
    };
  }
  return { ok: true, data: parsed.data };
}
