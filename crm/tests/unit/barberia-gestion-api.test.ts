import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({ role: "owner", authenticated: true }));
vi.mock("@/lib/auth/session", () => ({ UnauthorizedError: class extends Error {
    }, requireSession: async () => { if (!state.authenticated) {
        const { UnauthorizedError } = await import("@/lib/auth/session");
        throw new UnauthorizedError();
    } return { userId: "u", organizationId: "org", role: state.role }; } }));
vi.mock("@/server/barberia/atenciones", () => ({ crearSinTurno: vi.fn(async () => ({ bookings: [] })), iniciarAtencion: vi.fn(), ampliarAtencion: vi.fn(), corregirResultado: vi.fn() }));
vi.mock("@/server/barberia/cobros", () => ({ cobrar: vi.fn(), editarCobro: vi.fn(), historialCobro: vi.fn(async () => ({ history: [] })) }));
vi.mock("@/server/barberia/estadisticas", () => ({ resumenGestion: vi.fn(async () => ({ totals: { income: "0" } })) }));
import { gestionHandler, type RutaGestion } from "@/server/barberia/gestion-http";
const req = (method = "GET", body?: unknown, origin = "http://127.0.0.1:3400", headers: Record<string, string> = {}) => new Request("http://127.0.0.1:3400/api?period=today", { method, headers: { origin, "Content-Type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
describe("seguridad de gestión", () => {
    beforeEach(() => { vi.stubEnv("BARBERIA_CATALOGO", "on"); vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3400"); state.role = "owner"; state.authenticated = true; });
    afterEach(() => vi.unstubAllEnvs());
    it("bandera apagada responde 404 antes de sesión", async () => { vi.stubEnv("BARBERIA_CATALOGO", ""); state.authenticated = false; expect((await gestionHandler("summary")(req())).status).toBe(404); });
    it("anónimo no consulta métricas ni dinero", async () => { state.authenticated = false; for (const r of ["summary", "payment-history"] as RutaGestion[])
        expect((await gestionHandler(r, "p")(req())).status).toBe(401); });
    it.each(["barber", "bot", "desconocido"])("rol %s sin acceso a ninguna operación", async (role) => { state.role = role; for (const r of ["walk-ins", "start", "extend", "correct-outcome", "payment", "payment-edit", "payment-void", "payment-history", "summary"] as RutaGestion[])
        expect((await gestionHandler(r, "p")(req())).status).toBe(403); });
    it("admin puede consultar resumen e historial", async () => { state.role = "admin"; for (const r of ["summary", "payment-history"] as RutaGestion[])
        expect((await gestionHandler(r, "p")(req())).status).toBe(200); });
    it("origen ajeno rechazado antes de mutar", async () => expect((await gestionHandler("walk-ins")(req("POST", {}, "https://otro.example"))).status).toBe(403));
    it("rechaza diferencia entre encabezado y clave del cuerpo", async () => expect((await gestionHandler("walk-ins")(req("POST", { operationKey: "x" }, undefined, { "Idempotency-Key": "otra" }))).status).toBe(422));
    it("no permite precio arbitrario al iniciar ahora", async () => expect((await gestionHandler("walk-ins")(req("POST", { mode: "now", professionalId: "p", serviceId: "s", priceAmount: "1", operationKey: "11111111-1111-4111-8111-111111111111" }))).status).toBe(422));
});
