import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { rolDe } from "@/lib/auth/permisos";
import { accesoBloqueado, membresiaDe } from "@/server/auth/membresia";

export type SessionContext = {
  userId: string;
  organizationId: string;
  /** Normalizado (`rolDe`): owner | admin | recepcion | profesional. */
  role: string;
  /**
   * Parte 3 — El perfil de profesional vinculado a la cuenta, si tiene. Lo
   * usan el alcance de la agenda y de los clientes (`alcanceDe`). Opcional
   * porque los actores internos (canal, sistema, simulador) no lo tienen.
   */
  professionalId?: string | null;
};

export class UnauthorizedError extends Error {
  constructor(message = "No autenticado") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * Parte 3 — La cuenta entró con una contraseña temporal: antes de usar el
 * sistema tiene que cambiarla. No es un 401 (la sesión es válida): las APIs
 * responden 403 `password_change_required` y las páginas mandan a
 * `/cambiar-contrasena`.
 */
export class CambioDeContrasenaPendiente extends Error {
  constructor() {
    super("Cambiá tu contraseña temporal antes de seguir");
    this.name = "CambioDeContrasenaPendiente";
  }
}

export const RUTA_CAMBIO_CONTRASENA = "/cambiar-contrasena";

/**
 * Parte 2 — La sesión de Better Auth, una vez por petición. `cache` de React
 * memoriza dentro de UN render de servidor (layouts + página comparten la
 * lectura); en route handlers no memoriza y cada llamada lee como siempre.
 * Antes, una navegación leía sesión, usuario y membresía tres veces.
 */
export const sesionDeAuth = cache(async () => getAuth().api.getSession({ headers: await headers() }));

async function resolver(permitirCambioPendiente: boolean): Promise<SessionContext & { mustChangePassword: boolean }> {
  const session = await sesionDeAuth();
  if (!session) throw new UnauthorizedError();
  const membership = await membresiaDe(session.user.id);
  if (!membership) throw new UnauthorizedError("Sesión sin organización activa");
  const bloqueo = accesoBloqueado(membership);
  if (bloqueo) throw new UnauthorizedError(bloqueo);
  if (membership.mustChangePassword && !permitirCambioPendiente) throw new CambioDeContrasenaPendiente();
  return {
    userId: session.user.id,
    organizationId: membership.organizationId,
    role: rolDe(membership.role) ?? membership.role,
    professionalId: membership.professionalId,
    mustChangePassword: membership.mustChangePassword,
  };
}

/**
 * Sesión + organización activa para route handlers y server components.
 * Lanza UnauthorizedError si no hay sesión, organización o acceso, y
 * CambioDeContrasenaPendiente si falta cambiar la contraseña temporal.
 */
export const requireSession = cache(async function requireSession(): Promise<SessionContext> {
  const { mustChangePassword: _, ...ctx } = await resolver(false);
  return ctx;
});

/** Solo para la pantalla y la API de cambio de contraseña. */
export const requireSessionPermitiendoCambio = cache(async function requireSessionPermitiendoCambio(): Promise<SessionContext & { mustChangePassword: boolean }> {
  return resolver(true);
});

/**
 * Igual que requireSession pero devuelve null en vez de lanzar. Con la
 * contraseña temporal sin cambiar, manda a cambiarla (lo usan las páginas).
 */
export async function getSessionOrNull(): Promise<SessionContext | null> {
  try {
    return await requireSession();
  } catch (err) {
    if (err instanceof CambioDeContrasenaPendiente) redirect(RUTA_CAMBIO_CONTRASENA);
    return null;
  }
}
