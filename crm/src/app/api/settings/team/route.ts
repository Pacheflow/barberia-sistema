import { z } from "zod";
import { apiError, parseBody, withPermiso } from "@/lib/api";
import { ROLES, rolesAsignables, type Rol } from "@/lib/auth/permisos";
import { listarAuditoria } from "@/server/equipo/auditoria";
import { politicaEquipo } from "@/server/equipo/politica";
import { tieneModulo } from "@/server/planes/modulos";
import { crearCuenta, ErrorEquipo, listarEquipo, perfilesParaVincular } from "@/server/equipo/usuarios";

export const dynamic = "force-dynamic";

/**
 * Parte 3 — Configuración › Usuarios: el equipo, los perfiles de
 * profesional para vincular, la opción «ver la grilla de los demás» y el
 * registro de auditoría. Dueño y administración (`usuarios`).
 */
export const GET = withPermiso("usuarios", async (session) => {
  const [members, profesionales, politica, auditoria, finanzas] = await Promise.all([
    listarEquipo(session.organizationId),
    perfilesParaVincular(session.organizationId),
    politicaEquipo(session.organizationId),
    listarAuditoria(session.organizationId),
    // Parte 6 — el interruptor de Recepción en Finanzas solo con el módulo.
    tieneModulo(session.organizationId, "finanzas_basicas"),
  ]);
  return Response.json({
    members,
    profesionales,
    politica,
    finanzas,
    auditoria,
    yo: { userId: session.userId, role: session.role },
    rolesAsignables: rolesAsignables(session.role),
  });
});

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  role: z.enum(ROLES as unknown as [Rol, ...Rol[]]).default("recepcion"),
  professionalId: z.string().min(1).max(100).nullish(),
});

/** Alta de cuenta: email + contraseña temporal, que se cambia al primer ingreso. */
export const POST = withPermiso("usuarios", async (session, req: Request) => {
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.response;
  try {
    const { memberId } = await crearCuenta(session, { ...body.data, role: body.data.role ?? "recepcion" });
    return Response.json({ ok: true, memberId }, { status: 201 });
  } catch (err) {
    if (err instanceof ErrorEquipo) return apiError(err.status, err.code, err.message);
    throw err;
  }
});
