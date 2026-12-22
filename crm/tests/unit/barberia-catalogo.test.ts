import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { professionalInput, serviceInput } from "@/lib/barberia-catalogo";
import { canConfigure } from "@/lib/auth/roles";
const sesion = vi.hoisted(() => ({ role: "owner", authenticated: true }));
vi.mock("@/lib/auth/session", () => ({
  UnauthorizedError: class UnauthorizedError extends Error {},
  requireSession: async () => {
    if (!sesion.authenticated) { const {UnauthorizedError} = await import("@/lib/auth/session"); throw new UnauthorizedError(); }
    return {userId: "u", organizationId: "org", role: sesion.role};
  },
}));
vi.mock("@/server/barberia/catalogo", () => ({
  CatalogoError: class extends Error {},
  listarCatalogo: vi.fn(async () => ({professionals: [], services: [], assignments: []})),
  guardarProfesional: vi.fn(async () => "pro_test"),
  guardarServicio: vi.fn(async () => "srv_test"),
}));
import { catalogHandler } from "@/server/barberia/http";
const servicio = {name: "Corte", priceAmount: "50000", durationMinutes: 30, countsAsHaircut: true, isComplimentary: false, professionalIds: []};
describe("catálogo: validación", () => {
  it("normaliza nombre y precio exacto sin float", () => { expect(serviceInput.parse({...servicio, name: " Corte ", priceAmount: "00050000"})).toMatchObject({name: "Corte", priceAmount: "50000"}); });
  it.each(["-1", "1.5", "NaN", "1e4", "", "100000000000000"])("rechaza precio %s", priceAmount => {expect(serviceInput.safeParse({...servicio, priceAmount}).success).toBe(false);});
  it.each([0,4,601,1.5])("rechaza duración %s", durationMinutes => { expect(serviceInput.safeParse({...servicio,durationMinutes}).success).toBe(false); });
  it("exige clasificación y gratuidad explícitas", () => {
    expect(serviceInput.safeParse({...servicio, countsAsHaircut: undefined}).success).toBe(false);
    expect(serviceInput.safeParse({...servicio, priceAmount: "0"}).success).toBe(false);
    expect(serviceInput.safeParse({...servicio, priceAmount: "0", isComplimentary: true}).success).toBe(true);
    expect(serviceInput.safeParse({...servicio, isComplimentary: true}).success).toBe(false);
  });
  it("rechaza nombres vacíos, campos reservados e IDs repetidos", () => {
    expect(professionalInput.safeParse({name: "  "}).success).toBe(false);
    expect(professionalInput.safeParse({name: "Juan", organizationId: "ajena"}).success).toBe(false);
    expect(professionalInput.safeParse({name: "Juan", serviceIds: ["a", "a"]}).success).toBe(false);
  });
});
describe("catálogo: puerta de API", () => {
  beforeEach(() => { vi.stubEnv("BARBERIA_CATALOGO", "on"); vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3400"); sesion.role="owner"; sesion.authenticated=true; });
  afterEach(() => vi.unstubAllEnvs());
  it("solo owner y admin configuran", () => { expect(canConfigure("owner")).toBe(true); expect(canConfigure("admin")).toBe(true); expect(canConfigure("member")).toBe(false); });
  it("apagado da 404 antes de auth", async () => { vi.stubEnv("BARBERIA_CATALOGO", ""); sesion.authenticated=false; expect((await catalogHandler("service","read")(new Request("http://local/api"))).status).toBe(404); });
  it("sin sesión da 401", async () => {sesion.authenticated=false; expect((await catalogHandler("service","read")(new Request("http://local/api"))).status).toBe(401);});
  it.each(["desconocido", "agent"])("rol %s da 403", async role => {sesion.role=role; expect((await catalogHandler("service","read")(new Request("http://local/api"))).status).toBe(403);});
  it("admin puede listar", async () => {sesion.role="admin"; expect((await catalogHandler("service","read")(new Request("http://local/api"))).status).toBe(200);});
  it("rechaza origen cruzado", async () => { expect((await catalogHandler("service","create")(new Request("http://local/api",{method:"POST",headers:{origin:"https://ajeno.example"}}))).status).toBe(403); });
  it("JSON inválido da 422", async () => {expect((await catalogHandler("service","create")(new Request("http://local/api",{method:"POST",body:"{"}))).status).toBe(422);});
});
