import { beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/pg-proxy";

/**
 * Parte 3 — Configuración › Usuarios: las reglas (nadie se cambia a sí mismo,
 * el administrador no toca al dueño ni nombra administradores, un
 * profesional necesita su perfil) y que CADA acción quede en el registro de
 * auditoría con quién, a quién, qué cambió y cuándo.
 *
 * La BD es un proxy que responde según el SQL; las transacciones corren
 * sobre la misma conexión.
 */
const bd = vi.hoisted(() => ({
  sql: [] as string[],
  params: [] as unknown[][],
  miembro: null as null | unknown[],
  vinculo: [] as unknown[][],
  perfil: null as null | unknown[],
  owners: 1,
}));

vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const db = drizzle(
    async (sql, params) => {
      bd.sql.push(sql);
      bd.params.push(params);
      if (/from "member" where .* for update/.test(sql)) return { rows: bd.miembro ? [bd.miembro] : [] };
      if (/^select "name", "email" from "user"/.test(sql)) return { rows: [[`Nombre ${String(params[0])}`, `${String(params[0])}@ejemplo.com`]] };
      if (/count\(\*\)::int/.test(sql)) return { rows: [[bd.owners]] };
      if (/^select "id", "name" from "professional"/.test(sql)) return { rows: bd.vinculo };
      if (/from "professional" where .* for update/.test(sql)) return { rows: bd.perfil ? [bd.perfil] : [] };
      if (/^select "user_id", "name" from "professional"/.test(sql)) return { rows: bd.perfil ? [[bd.perfil[8], bd.perfil[3]]] : [] };
      if (/^update "account"/.test(sql)) return { rows: [["acc_1"]] };
      return { rows: [] };
    },
    { schema }
  );
  const conTx = Object.assign(Object.create(db), { transaction: async (fn: (tx: unknown) => unknown) => fn(db) });
  return { getDb: () => conTx, schema };
});

const publicados = vi.hoisted(() => [] as unknown[]);
vi.mock("@/server/events/bus", () => ({ publish: (_org: string, e: unknown) => publicados.push(e), subscribe: () => () => {} }));
const signUp = vi.hoisted(() => vi.fn(async () => ({ user: { id: "usr_nuevo" } })));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { signUpEmail: signUp } }), runInternalSignup: (fn: () => unknown) => fn() }));

const { cambiarCuenta, regenerarContrasena, crearCuenta, accesoSegunPerfil, contrasenaCambiada, ErrorEquipo } = await import("@/server/equipo/usuarios");

const dueño = { userId: "usr_dueno", organizationId: "org_a", role: "owner" };
const admin = { userId: "usr_admin", organizationId: "org_a", role: "admin" };
// Columnas de member: id, organization_id, user_id, role, created_at, must_change_password, disabled_at
const miembro = (role: string, userId = "usr_obj", disabled: string | null = null) => ["mem_1", "org_a", userId, role, "2026-01-01 00:00:00", false, disabled];
// Columnas de professional: hours_mode, id, organization_id, name, active, version, created_at, updated_at, user_id
const perfil = (userId: string | null = null, active = true) => ["inherit", "pro_1", "org_a", "Ana", active, 1, "2026-01-01 00:00:00", "2026-01-01 00:00:00", userId];

/** Las entradas del registro: [acción, detalle, actor, objetivo]. */
function auditoria() {
  return bd.sql.flatMap((s, i) => {
    if (!s.startsWith('insert into "audit_log"')) return [];
    const p = bd.params[i]!;
    // id, organization_id, actor_user_id, actor_label, target_user_id, target_label, action, detail, created_at
    return [{ actor: p[2], target: p[4], action: p[6], detail: JSON.parse(String(p[7])) as Record<string, unknown> }];
  });
}
const sesionesBorradas = () => bd.sql.some((s) => s.startsWith('delete from "session"'));

async function codigo(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return e instanceof ErrorEquipo ? `${e.status}:${e.code}` : String(e); }
}

beforeEach(() => {
  bd.sql = []; bd.params = []; bd.miembro = null; bd.vinculo = []; bd.perfil = null; bd.owners = 1;
  publicados.length = 0;
  signUp.mockClear();
});

describe("reglas de Usuarios", () => {
  it("nadie se cambia su propio rol ni se quita el acceso", async () => {
    bd.miembro = miembro("owner", "usr_dueno");
    expect(await codigo(cambiarCuenta(dueño, "mem_1", { role: "recepcion" }))).toBe("422:self");
    expect(await codigo(cambiarCuenta(dueño, "mem_1", { acceso: "quitar" }))).toBe("422:self");
    expect(auditoria()).toEqual([]);
  });

  it("el administrador no toca al dueño ni a otro administrador, ni nombra administradores", async () => {
    bd.miembro = miembro("owner");
    expect(await codigo(cambiarCuenta(admin, "mem_1", { acceso: "quitar" }))).toBe("403:forbidden");
    bd.miembro = miembro("admin");
    expect(await codigo(cambiarCuenta(admin, "mem_1", { role: "recepcion" }))).toBe("403:forbidden");
    bd.miembro = miembro("recepcion");
    expect(await codigo(cambiarCuenta(admin, "mem_1", { role: "admin" }))).toBe("403:forbidden");
    expect(await codigo(crearCuenta(admin, { name: "X", email: "x@ejemplo.com", password: "12345678", role: "admin" }))).toBe("403:forbidden");
    expect(signUp).not.toHaveBeenCalled();
    expect(auditoria()).toEqual([]);
  });

  it("recepción y profesionales no gestionan cuentas", async () => {
    for (const role of ["recepcion", "profesional"]) {
      const actor = { userId: "usr_x", organizationId: "org_a", role };
      expect(await codigo(cambiarCuenta(actor, "mem_1", { role: "recepcion" }))).toBe("403:forbidden");
      expect(await codigo(regenerarContrasena(actor, "mem_1", "12345678"))).toBe("403:forbidden");
    }
    expect(bd.sql).toEqual([]);
  });

  it("una cuenta de profesional necesita su perfil vinculado", async () => {
    bd.miembro = miembro("recepcion");
    expect(await codigo(cambiarCuenta(dueño, "mem_1", { role: "profesional" }))).toBe("422:professional_required");
    expect(await codigo(crearCuenta(dueño, { name: "X", email: "x@ejemplo.com", password: "12345678", role: "profesional" }))).toBe("422:professional_required");
  });

  it("un perfil ya vinculado a otra cuenta no se puede tomar", async () => {
    bd.miembro = miembro("recepcion");
    bd.perfil = perfil("usr_otra");
    expect(await codigo(cambiarCuenta(dueño, "mem_1", { role: "profesional", professionalId: "pro_1" }))).toBe("409:professional_taken");
  });
});

describe("cada acción queda en el registro", () => {
  it("alta de cuenta (y su vínculo si es profesional)", async () => {
    bd.perfil = perfil(null);
    await crearCuenta(dueño, { name: "Ana", email: "ana@ejemplo.com", password: "12345678", role: "profesional", professionalId: "pro_1" });
    expect(auditoria()).toEqual([
      { actor: "usr_dueno", target: "usr_nuevo", action: "user.created", detail: { role: "profesional" } },
      { actor: "usr_dueno", target: "usr_nuevo", action: "user.professional_linked", detail: { professionalId: "pro_1", professionalName: "Ana" } },
    ]);
    // La cuenta nueva tiene que cambiar la contraseña temporal al entrar.
    const alta = bd.sql.findIndex((s) => s.startsWith('insert into "member"'));
    expect(bd.params[alta]).toContain(true);
  });

  it("cambio de rol: quién, a quién, de qué a qué; y se corta su SSE", async () => {
    bd.miembro = miembro("recepcion");
    await cambiarCuenta(dueño, "mem_1", { role: "admin" });
    expect(auditoria()).toEqual([{ actor: "usr_dueno", target: "usr_obj", action: "user.role_changed", detail: { from: "recepcion", to: "admin" } }]);
    expect(publicados).toEqual([{ type: "access.changed", data: { userId: "usr_obj" } }]);
    expect(sesionesBorradas()).toBe(false);
  });

  it("de profesional a recepción: cambio de rol y desvínculo", async () => {
    bd.miembro = miembro("profesional");
    bd.vinculo = [["pro_1", "Ana"]];
    await cambiarCuenta(admin, "mem_1", { role: "recepcion" });
    expect(auditoria().map((a) => a.action)).toEqual(["user.role_changed", "user.professional_unlinked"]);
  });

  it("cambio de perfil vinculado: desvínculo del anterior y vínculo del nuevo", async () => {
    bd.miembro = miembro("profesional");
    bd.vinculo = [["pro_0", "Beto"]];
    bd.perfil = perfil(null);
    await cambiarCuenta(dueño, "mem_1", { professionalId: "pro_1" });
    expect(auditoria()).toEqual([
      { actor: "usr_dueno", target: "usr_obj", action: "user.professional_unlinked", detail: { professionalId: "pro_0", professionalName: "Beto" } },
      { actor: "usr_dueno", target: "usr_obj", action: "user.professional_linked", detail: { professionalId: "pro_1", professionalName: "Ana" } },
    ]);
  });

  it("quitar acceso: registro, sesiones cerradas y SSE cortado; devolverlo también queda", async () => {
    bd.miembro = miembro("recepcion");
    await cambiarCuenta(dueño, "mem_1", { acceso: "quitar" });
    expect(auditoria().map((a) => a.action)).toEqual(["user.access_removed"]);
    expect(sesionesBorradas()).toBe(true);
    expect(publicados).toHaveLength(1);

    bd.sql = []; bd.params = [];
    bd.miembro = miembro("recepcion", "usr_obj", "2026-01-02 00:00:00");
    await cambiarCuenta(dueño, "mem_1", { acceso: "restaurar" });
    expect(auditoria().map((a) => a.action)).toEqual(["user.access_restored"]);
  });

  it("nueva contraseña temporal: registro, obliga a cambiarla y cierra sus sesiones", async () => {
    bd.miembro = miembro("recepcion");
    await regenerarContrasena(admin, "mem_1", "temporal-123");
    expect(auditoria()).toEqual([{ actor: "usr_admin", target: "usr_obj", action: "user.password_reset", detail: {} }]);
    const cuenta = bd.sql.findIndex((s) => s.startsWith('update "account"'));
    expect(String(bd.params[cuenta]![0])).not.toBe("temporal-123"); // se guarda el hash, nunca el texto
    expect(bd.sql.some((s) => s.startsWith('update "member" set "must_change_password"'))).toBe(true);
    expect(sesionesBorradas()).toBe(true);
  });

  it("la persona cambia su contraseña: queda registrado y deja de estar obligada", async () => {
    await contrasenaCambiada("org_a", "usr_obj");
    expect(auditoria()).toEqual([{ actor: "usr_obj", target: "usr_obj", action: "user.password_changed", detail: {} }]);
  });

  it("desactivar el perfil del profesional lo deja sin acceso (registrado); reactivarlo se lo devuelve", async () => {
    bd.perfil = perfil("usr_pro");
    await accesoSegunPerfil(dueño, "pro_1", false, true);
    expect(auditoria()).toEqual([{ actor: "usr_dueno", target: "usr_pro", action: "user.access_removed", detail: { motivo: "Perfil de profesional desactivado", professionalId: "pro_1", professionalName: "Ana" } }]);
    expect(sesionesBorradas()).toBe(true);
    expect(publicados).toEqual([{ type: "access.changed", data: { userId: "usr_pro" } }]);

    bd.sql = []; bd.params = []; publicados.length = 0;
    await accesoSegunPerfil(dueño, "pro_1", true, false);
    expect(auditoria().map((a) => a.action)).toEqual(["user.access_restored"]);
    expect(sesionesBorradas()).toBe(false);

    bd.sql = []; bd.params = [];
    await accesoSegunPerfil(dueño, "pro_1", true, true); // sin cambio: nada
    expect(bd.sql).toEqual([]);
  });
});
