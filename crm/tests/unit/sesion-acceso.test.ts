import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Parte 3 — Acceso de cada cuenta en el servidor:
 * - acceso quitado o profesional desactivado: no entra (sesión ni login);
 * - contraseña temporal: hasta cambiarla, las APIs responden 403
 *   `password_change_required` y las páginas mandan a /cambiar-contrasena;
 * - el rol se lee en cada pedido y «member» se normaliza a Recepción.
 */
const membresia = vi.hoisted(() => ({ actual: null as null | Record<string, unknown> }));
const auth = vi.hoisted(() => ({ session: { user: { id: "usr_1" } } as unknown, changePassword: vi.fn() }));
const cambiada = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => auth.session, changePassword: auth.changePassword } }) }));
vi.mock("@/server/auth/membresia", async (original) => ({
  ...(await original<typeof import("@/server/auth/membresia")>()),
  membresiaDe: async () => membresia.actual,
}));
vi.mock("@/server/equipo/usuarios", () => ({ contrasenaCambiada: cambiada }));

const { requireSession, requireSessionPermitiendoCambio, getSessionOrNull, UnauthorizedError, CambioDeContrasenaPendiente } = await import("@/lib/auth/session");
const { accesoBloqueado } = await import("@/server/auth/membresia");
const { withAuth } = await import("@/lib/api");

const base = { organizationId: "org_a", role: "recepcion", mustChangePassword: false, disabledAt: null, professionalId: null, professionalActive: null };

beforeEach(() => {
  membresia.actual = { ...base };
  auth.session = { user: { id: "usr_1" } };
  auth.changePassword.mockReset();
  cambiada.mockReset();
});

describe("acceso de la cuenta", () => {
  it("el rol y el perfil vinculado salen de la membresía en BD; «member» es Recepción", async () => {
    membresia.actual = { ...base, role: "member" };
    expect(await requireSession()).toEqual({ userId: "usr_1", organizationId: "org_a", role: "recepcion", professionalId: null });
    membresia.actual = { ...base, role: "profesional", professionalId: "pro_1", professionalActive: true };
    expect(await requireSession()).toMatchObject({ role: "profesional", professionalId: "pro_1" });
  });

  it("acceso quitado: no entra", async () => {
    membresia.actual = { ...base, disabledAt: new Date() };
    await expect(requireSession()).rejects.toBeInstanceOf(UnauthorizedError);
    expect(accesoBloqueado(membresia.actual as never)).toMatch(/acceso está desactivado/);
  });

  it("profesional desactivado: no entra; reactivado, vuelve a entrar", async () => {
    membresia.actual = { ...base, role: "profesional", professionalId: "pro_1", professionalActive: false };
    await expect(requireSession()).rejects.toBeInstanceOf(UnauthorizedError);
    expect(accesoBloqueado(membresia.actual as never)).toMatch(/perfil de profesional está desactivado/);
    membresia.actual = { ...base, role: "profesional", professionalId: "pro_1", professionalActive: true };
    await expect(requireSession()).resolves.toMatchObject({ professionalId: "pro_1" });
  });

  it("el inicio de sesión usa el mismo criterio (no se abre sesión sin acceso)", () => {
    const fuente = readFileSync("src/lib/auth/index.ts", "utf8");
    expect(fuente).toMatch(/session:\s*\{\s*create:\s*\{\s*before:[\s\S]*accesoBloqueado\(membresia\)[\s\S]*throw new APIError\("FORBIDDEN"/);
  });

  it("sin sesión o sin membresía: 401", async () => {
    auth.session = null;
    await expect(requireSession()).rejects.toBeInstanceOf(UnauthorizedError);
    auth.session = { user: { id: "usr_1" } };
    membresia.actual = null;
    await expect(requireSession()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe("contraseña temporal", () => {
  beforeEach(() => { membresia.actual = { ...base, mustChangePassword: true }; });

  it("obliga a cambiarla antes de usar el sistema", async () => {
    await expect(requireSession()).rejects.toBeInstanceOf(CambioDeContrasenaPendiente);
    await expect(requireSessionPermitiendoCambio()).resolves.toMatchObject({ mustChangePassword: true });
  });

  it("las APIs responden 403 password_change_required", async () => {
    const handler = withAuth(async () => Response.json({ ok: true }));
    const res = await handler();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: "password_change_required", message: expect.any(String) } });
  });

  it("las páginas mandan a /cambiar-contrasena", async () => {
    await expect(getSessionOrNull()).rejects.toThrow("redirect:/cambiar-contrasena");
  });

  it("al cambiarla, queda habilitada y recibe la cookie de la sesión nueva", async () => {
    const { POST } = await import("@/app/api/account/password/route");
    const h = new Headers();
    h.append("set-cookie", "better-auth.session_token=nueva; Path=/; HttpOnly");
    auth.changePassword.mockResolvedValue({ headers: h, response: {} });
    const res = await POST(new Request("http://x/api/account/password", { method: "POST", body: JSON.stringify({ currentPassword: "temporal1", newPassword: "nueva-segura" }) }));
    expect(res.status).toBe(200);
    expect(auth.changePassword).toHaveBeenCalledWith(expect.objectContaining({ body: expect.objectContaining({ currentPassword: "temporal1", newPassword: "nueva-segura", revokeOtherSessions: true }) }));
    expect(cambiada).toHaveBeenCalledWith("org_a", "usr_1");
    expect(res.headers.getSetCookie()).toEqual(["better-auth.session_token=nueva; Path=/; HttpOnly"]);
  });

  it("con la contraseña actual equivocada no se habilita", async () => {
    const { POST } = await import("@/app/api/account/password/route");
    auth.changePassword.mockRejectedValue(new Error("Invalid password"));
    const res = await POST(new Request("http://x/api/account/password", { method: "POST", body: JSON.stringify({ currentPassword: "mal", newPassword: "nueva-segura" }) }));
    expect(res.status).toBe(422);
    expect(cambiada).not.toHaveBeenCalled();
  });

  it("la nueva tiene que ser distinta y de al menos 8 caracteres", async () => {
    const { POST } = await import("@/app/api/account/password/route");
    for (const body of [{ currentPassword: "temporal1", newPassword: "temporal1" }, { currentPassword: "temporal1", newPassword: "corta" }]) {
      expect((await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }))).status).toBe(422);
    }
    expect(auth.changePassword).not.toHaveBeenCalled();
  });
});
