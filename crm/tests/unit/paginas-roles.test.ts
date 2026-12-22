import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Parte 3 — Lo que un rol no puede usar no existe para él, tampoco por URL
 * directa: las páginas responden 404 (o redirigen) en el servidor.
 */
const sesion = vi.hoisted(() => ({ actual: null as null | { userId: string; organizationId: string; role: string; professionalId?: string | null } }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  getSessionOrNull: async () => sesion.actual,
}));

const { exigirCapacidad } = await import("@/server/auth/paginas");

beforeEach(() => { sesion.actual = null; });

describe("exigirCapacidad", () => {
  it("sin sesión, al login", async () => {
    await expect(exigirCapacidad("config")).rejects.toThrow("redirect:/login");
  });

  it("sin la capacidad, 404; con ella, la sesión", async () => {
    sesion.actual = { userId: "u", organizationId: "o", role: "recepcion" };
    await expect(exigirCapacidad("config")).rejects.toThrow("notFound");
    await expect(exigirCapacidad("whatsapp")).resolves.toMatchObject({ role: "recepcion" });
    sesion.actual = { userId: "u", organizationId: "o", role: "profesional", professionalId: "pro_1" };
    await expect(exigirCapacidad("whatsapp")).rejects.toThrow("notFound");
  });
});

describe("cada pantalla pide su capacidad", () => {
  const PAGINAS: [string, string][] = [
    ["src/app/(app)/settings/layout.tsx", 'exigirCapacidad("config")'],
    ["src/app/(app)/inbox/page.tsx", 'exigirCapacidad("whatsapp")'],
    ["src/app/(app)/agent/page.tsx", 'exigirCapacidad("config.ia")'],
    ["src/app/(app)/lab/page.tsx", 'exigirCapacidad("config.ia")'],
    ["src/app/(app)/bookings/page.tsx", 'if(!puede(session.role,"agenda.operar"))notFound();'],
    ["src/app/(app)/contacts/page.tsx", 'if(!puede(session.role,"agenda.operar"))notFound();'],
    ["src/app/(app)/contacts/[id]/page.tsx", "if(soloPro&&!rows.length)notFound();"],
  ];
  it.each(PAGINAS)("%s", (archivo, guarda) => {
    expect(readFileSync(archivo, "utf8")).toContain(guarda);
  });

  it("Configuración › Usuarios cuelga de Configuración (dueño y administración)", () => {
    expect(readFileSync("src/app/(app)/settings/team/page.tsx", "utf8")).toContain("TeamClient");
  });
});
