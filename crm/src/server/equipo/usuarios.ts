import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getAuth, runInternalSignup } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import { puede, puedeGestionarCuenta, rolDe, rolLegible, type Rol } from "@/lib/auth/permisos";
import type { SessionContext } from "@/lib/auth/session";
import { registrarAuditoria } from "./auditoria";
import { aplicarCambioDeAcceso } from "./accesos";

/**
 * Parte 3 — Configuración › Usuarios. Todo pasa por aquí: el alta, el rol,
 * el vínculo con un profesional, quitar y devolver el acceso y la contraseña
 * temporal. Cada cambio queda en el registro de auditoría.
 *
 * Reglas (además de `puedeGestionarCuenta`):
 * - nadie se cambia el rol ni se quita el acceso a sí mismo;
 * - el negocio nunca se queda sin dueño;
 * - una cuenta «profesional» sin perfil vinculado no ve turnos; al pasar a
 *   otro rol, el vínculo se suelta.
 */
export class ErrorEquipo extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function etiquetaDe(db: Db | Tx, userId: string): Promise<string> {
  const [u] = await db.select({ name: schema.user.name, email: schema.user.email }).from(schema.user).where(eq(schema.user.id, userId));
  return u ? `${u.name} <${u.email}>` : "Cuenta eliminada";
}

export async function listarEquipo(organizationId: string) {
  const m = schema.member, u = schema.user, p = schema.professional;
  const rows = await getDb()
    .select({
      id: m.id,
      userId: m.userId,
      role: m.role,
      name: u.name,
      email: u.email,
      createdAt: m.createdAt,
      disabledAt: m.disabledAt,
      mustChangePassword: m.mustChangePassword,
      professionalId: p.id,
      professionalName: p.name,
      professionalActive: p.active,
    })
    .from(m)
    .innerJoin(u, eq(m.userId, u.id))
    .leftJoin(p, and(eq(p.organizationId, m.organizationId), eq(p.userId, m.userId)))
    .where(scoped(m.organizationId, organizationId))
    .orderBy(asc(m.createdAt));
  return rows.map((r) => {
    const role = rolDe(r.role) ?? r.role;
    // Por qué no entra, en palabras: lo muestra la pantalla de Usuarios.
    const sinAcceso = r.disabledAt
      ? "Acceso quitado"
      : role === "profesional" && r.professionalId && r.professionalActive === false
        ? "Perfil de profesional desactivado"
        : null;
    return {
      id: r.id,
      userId: r.userId,
      role,
      roleLabel: rolLegible(role),
      name: r.name,
      email: r.email,
      createdAt: r.createdAt.toISOString(),
      sinAcceso,
      mustChangePassword: r.mustChangePassword,
      professional: r.professionalId ? { id: r.professionalId, name: r.professionalName!, active: !!r.professionalActive } : null,
    };
  });
}

/** Los perfiles de profesional del negocio y a qué cuenta están vinculados. */
export async function perfilesParaVincular(organizationId: string) {
  const p = schema.professional;
  return getDb()
    .select({ id: p.id, name: p.name, active: p.active, userId: p.userId })
    .from(p)
    .where(scoped(p.organizationId, organizationId))
    .orderBy(asc(p.name));
}

async function miembro(tx: Tx, organizationId: string, memberId: string) {
  const [row] = await tx.select().from(schema.member).where(scoped(schema.member.organizationId, organizationId, eq(schema.member.id, memberId))).for("update");
  if (!row) throw new ErrorEquipo(404, "not_found", "Usuario no encontrado");
  return row;
}

async function vincular(tx: Tx, organizationId: string, userId: string, professionalId: string | null) {
  const p = schema.professional;
  // Suelta el vínculo anterior de esta cuenta (si había) y toma el nuevo.
  await tx.update(p).set({ userId: null }).where(scoped(p.organizationId, organizationId, eq(p.userId, userId)));
  if (!professionalId) return null;
  const [perfil] = await tx.select().from(p).where(scoped(p.organizationId, organizationId, eq(p.id, professionalId))).for("update");
  if (!perfil) throw new ErrorEquipo(422, "invalid_professional", "Ese profesional no existe en el negocio");
  if (perfil.userId && perfil.userId !== userId) throw new ErrorEquipo(409, "professional_taken", "Ese profesional ya está vinculado a otra cuenta");
  await tx.update(p).set({ userId }).where(scoped(p.organizationId, organizationId, eq(p.id, professionalId)));
  return perfil;
}

export async function crearCuenta(
  actor: SessionContext,
  datos: { name: string; email: string; password: string; role: Rol; professionalId?: string | null }
): Promise<{ memberId: string }> {
  if (!puede(actor.role, "usuarios") || !puedeGestionarCuenta(actor.role, datos.role, datos.role))
    throw new ErrorEquipo(403, "forbidden", "No podés crear cuentas con ese rol");
  if (datos.role === "profesional" && !datos.professionalId)
    throw new ErrorEquipo(422, "professional_required", "Elegí a qué profesional corresponde la cuenta");

  let userId: string;
  try {
    const result = await runInternalSignup(() =>
      getAuth().api.signUpEmail({ body: { name: datos.name, email: datos.email, password: datos.password } })
    );
    userId = result.user.id;
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudo crear la cuenta";
    if (/exist/i.test(message)) throw new ErrorEquipo(409, "duplicate", "Ya existe una cuenta con ese correo");
    throw new ErrorEquipo(422, "invalid", message);
  }

  const memberId = newId("member");
  try {
    await getDb().transaction(async (tx) => {
      await tx.insert(schema.member).values({
        id: memberId,
        organizationId: actor.organizationId,
        userId,
        role: datos.role,
        mustChangePassword: true,
      });
      const perfil = datos.role === "profesional" ? await vincular(tx, actor.organizationId, userId, datos.professionalId ?? null) : null;
      const actorLabel = await etiquetaDe(tx, actor.userId), targetLabel = `${datos.name} <${datos.email}>`;
      await registrarAuditoria(tx, { organizationId: actor.organizationId, actorUserId: actor.userId, actorLabel, targetUserId: userId, targetLabel, action: "user.created", detail: { role: datos.role } });
      if (perfil)
        await registrarAuditoria(tx, { organizationId: actor.organizationId, actorUserId: actor.userId, actorLabel, targetUserId: userId, targetLabel, action: "user.professional_linked", detail: { professionalId: perfil.id, professionalName: perfil.name } });
    });
  } catch (err) {
    // Sin membresía la cuenta no sirve: se borra para no dejar un correo tomado.
    await getDb().delete(schema.user).where(eq(schema.user.id, userId));
    throw err;
  }
  return { memberId };
}

export type CambioDeCuenta = { role?: Rol; professionalId?: string | null; acceso?: "quitar" | "restaurar" };

export async function cambiarCuenta(actor: SessionContext, memberId: string, cambio: CambioDeCuenta): Promise<void> {
  if (!puede(actor.role, "usuarios")) throw new ErrorEquipo(403, "forbidden", "Tu rol no gestiona usuarios");
  let cerrarSesiones = false, avisar = false, objetivo = "";
  await getDb().transaction(async (tx) => {
    const m = await miembro(tx, actor.organizationId, memberId);
    objetivo = m.userId;
    const rolActual = rolDe(m.role) ?? m.role;
    if (m.userId === actor.userId) throw new ErrorEquipo(422, "self", "No podés cambiar tu propio rol ni tu acceso");
    if (!puedeGestionarCuenta(actor.role, rolActual, cambio.role))
      throw new ErrorEquipo(403, "forbidden", "No podés gestionar esta cuenta");
    const actorLabel = await etiquetaDe(tx, actor.userId), targetLabel = await etiquetaDe(tx, m.userId);
    const base = { organizationId: actor.organizationId, actorUserId: actor.userId, actorLabel, targetUserId: m.userId, targetLabel };
    const nuevoRol = cambio.role ?? rolActual;

    if (cambio.role && cambio.role !== rolActual) {
      if (rolActual === "owner") {
        const [otros] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.member)
          .where(scoped(schema.member.organizationId, actor.organizationId, eq(schema.member.role, "owner"), ne(schema.member.id, m.id), isNull(schema.member.disabledAt)));
        if (!otros?.n) throw new ErrorEquipo(422, "last_owner", "El negocio no puede quedarse sin dueño");
      }
      await tx.update(schema.member).set({ role: cambio.role }).where(eq(schema.member.id, m.id));
      await registrarAuditoria(tx, { ...base, action: "user.role_changed", detail: { from: rolActual, to: cambio.role } });
      avisar = true;
    }

    // Vínculo con profesional: obligatorio para «profesional», suelto para el resto.
    const [vinculoActual] = await tx.select({ id: schema.professional.id, name: schema.professional.name }).from(schema.professional)
      .where(scoped(schema.professional.organizationId, actor.organizationId, eq(schema.professional.userId, m.userId)));
    const quiere = nuevoRol === "profesional" ? (cambio.professionalId !== undefined ? cambio.professionalId : vinculoActual?.id ?? null) : null;
    if (nuevoRol === "profesional" && !quiere) throw new ErrorEquipo(422, "professional_required", "Elegí a qué profesional corresponde la cuenta");
    if ((vinculoActual?.id ?? null) !== quiere) {
      if (vinculoActual) await registrarAuditoria(tx, { ...base, action: "user.professional_unlinked", detail: { professionalId: vinculoActual.id, professionalName: vinculoActual.name } });
      const perfil = await vincular(tx, actor.organizationId, m.userId, quiere);
      if (perfil) await registrarAuditoria(tx, { ...base, action: "user.professional_linked", detail: { professionalId: perfil.id, professionalName: perfil.name } });
      avisar = true;
    }

    if (cambio.acceso === "quitar" && !m.disabledAt) {
      await tx.update(schema.member).set({ disabledAt: new Date() }).where(eq(schema.member.id, m.id));
      await registrarAuditoria(tx, { ...base, action: "user.access_removed", detail: {} });
      cerrarSesiones = true;
    }
    if (cambio.acceso === "restaurar" && m.disabledAt) {
      await tx.update(schema.member).set({ disabledAt: null }).where(eq(schema.member.id, m.id));
      await registrarAuditoria(tx, { ...base, action: "user.access_restored", detail: {} });
    }
  });
  if (cerrarSesiones || avisar) await aplicarCambioDeAcceso(actor.organizationId, objetivo, { cerrarSesiones });
}

/**
 * Nueva contraseña temporal: la anterior deja de valer, se cierran las
 * sesiones abiertas y al entrar hay que cambiarla.
 */
export async function regenerarContrasena(actor: SessionContext, memberId: string, password: string): Promise<void> {
  if (!puede(actor.role, "usuarios")) throw new ErrorEquipo(403, "forbidden", "Tu rol no gestiona usuarios");
  const hash = await hashPassword(password);
  let objetivo = "";
  await getDb().transaction(async (tx) => {
    const m = await miembro(tx, actor.organizationId, memberId);
    objetivo = m.userId;
    if (m.userId === actor.userId) throw new ErrorEquipo(422, "self", "Para tu propia contraseña usá «Mi perfil»");
    if (!puedeGestionarCuenta(actor.role, rolDe(m.role) ?? m.role)) throw new ErrorEquipo(403, "forbidden", "No podés gestionar esta cuenta");
    const cuentas = await tx.update(schema.account).set({ password: hash, updatedAt: new Date() })
      .where(and(eq(schema.account.userId, m.userId), eq(schema.account.providerId, "credential"))).returning({ id: schema.account.id });
    if (!cuentas.length) throw new ErrorEquipo(422, "no_password", "Esta cuenta no entra con contraseña");
    await tx.update(schema.member).set({ mustChangePassword: true }).where(eq(schema.member.id, m.id));
    await registrarAuditoria(tx, {
      organizationId: actor.organizationId, actorUserId: actor.userId, actorLabel: await etiquetaDe(tx, actor.userId),
      targetUserId: m.userId, targetLabel: await etiquetaDe(tx, m.userId), action: "user.password_reset", detail: {},
    });
  });
  await aplicarCambioDeAcceso(actor.organizationId, objetivo, { cerrarSesiones: true });
}

/** Después de cambiar la contraseña temporal: ya puede usar el sistema. */
export async function contrasenaCambiada(organizationId: string, userId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.update(schema.member).set({ mustChangePassword: false }).where(scoped(schema.member.organizationId, organizationId, eq(schema.member.userId, userId)));
    const label = await etiquetaDe(tx, userId);
    await registrarAuditoria(tx, { organizationId, actorUserId: userId, actorLabel: label, targetUserId: userId, targetLabel: label, action: "user.password_changed", detail: {} });
  });
}

/**
 * El acceso de una cuenta «profesional» sigue a su perfil: al desactivar el
 * perfil en Configuración › Profesionales, la cuenta queda afuera en el
 * pedido siguiente (se cierran sus sesiones y su SSE); al reactivarlo,
 * vuelve a entrar. Queda en el registro.
 */
export async function accesoSegunPerfil(actor: SessionContext, professionalId: string, activo: boolean, activoAntes: boolean | null): Promise<void> {
  if (activoAntes === activo) return;
  const p = schema.professional;
  const [perfil] = await getDb().select({ userId: p.userId, name: p.name }).from(p).where(scoped(p.organizationId, actor.organizationId, eq(p.id, professionalId)));
  if (!perfil?.userId) return;
  const db = getDb();
  await registrarAuditoria(db, {
    organizationId: actor.organizationId, actorUserId: actor.userId, actorLabel: await etiquetaDe(db, actor.userId),
    targetUserId: perfil.userId, targetLabel: await etiquetaDe(db, perfil.userId),
    action: activo ? "user.access_restored" : "user.access_removed",
    detail: { motivo: activo ? "Perfil de profesional reactivado" : "Perfil de profesional desactivado", professionalId, professionalName: perfil.name },
  });
  if (!activo) await aplicarCambioDeAcceso(actor.organizationId, perfil.userId, { cerrarSesiones: true });
}

/** El estado del perfil antes de guardarlo (para saber si cambió). */
export async function perfilActivo(organizationId: string, professionalId: string): Promise<boolean | null> {
  const p = schema.professional;
  const [row] = await getDb().select({ active: p.active }).from(p).where(scoped(p.organizationId, organizationId, eq(p.id, professionalId)));
  return row?.active ?? null;
}
