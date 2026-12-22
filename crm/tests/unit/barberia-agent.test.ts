import { afterEach, describe, it, expect, vi } from "vitest";
import { consultaCanal, ofertaCanal, intencionCanal, ejecutarCanal, consumoCanal } from "@/lib/barberia-agent";
import { simuladorHabilitado } from "@/server/barberia/agente";
describe("contrato seguro de barbería IA", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("el agente no aporta contacto ni organización", () => { expect(ejecutarCanal.safeParse({ conversationId: "c", intentId: "i", contactId: "libre" }).success).toBe(false); expect(consultaCanal.safeParse({ conversationId: "c", day: "tomorrow", serviceId: "s", organizationId: "otra" }).success).toBe(false); });
    it("confirmation:true no sustituye confirmación de canal", () => expect(ejecutarCanal.safeParse({ conversationId: "c", intentId: "i", confirmation: true }).success).toBe(false));
    it("oferta exige profesional concreto", () => expect(ofertaCanal.safeParse({ conversationId: "c", serviceId: "s", startUtc: "2026-11-01T15:00:00Z" }).success).toBe(false));
    it("rango y día relativo son excluyentes", () => expect(consultaCanal.safeParse({ conversationId: "c", serviceId: "s", day: "tomorrow", from: "2026-11-01", to: "2026-11-01" }).success).toBe(false));
    it("intención no permite precio ni estado libre", () => expect(intencionCanal.safeParse({ conversationId: "c", purpose: "create", operationKey: crypto.randomUUID(), priceAmount: "0" }).success).toBe(false));
    it("registro de consumo no admite prompt ni tokens inventados", () => { const p = { conversationId: "c", operationId: crypto.randomUUID(), provider: "test", model: "test", inputTokens: null, outputTokens: null, result: "error", basis: "unknown" }; expect(consumoCanal.safeParse({ ...p, prompt: "privado" }).success).toBe(false); expect(consumoCanal.safeParse({ ...p, inputTokens: 0 }).success).toBe(false); expect(consumoCanal.safeParse(p).success).toBe(true); });
    it.each(["barberia_dev", "postgres", "barberia_fase4_test"])("simulador no se habilita en %s", name => { vi.stubEnv("BARBERIA_AGENT", "on"); vi.stubEnv("BARBERIA_CATALOGO", "on"); vi.stubEnv("BARBERIA_SIMULATOR", "on"); vi.stubEnv("DATABASE_URL", `postgresql://u:p@postgres/${name}`); vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3500"); expect(simuladorHabilitado()).toBe(false); });
    it("también exige bandera y URL local", () => { vi.stubEnv("BARBERIA_AGENT", "on"); vi.stubEnv("BARBERIA_CATALOGO", "on"); vi.stubEnv("BARBERIA_SIMULATOR", "on"); vi.stubEnv("DATABASE_URL", "postgresql://u:p@postgres/barberia_fase5_test"); vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3500"); expect(simuladorHabilitado()).toBe(true); vi.stubEnv("APP_BASE_URL", "https://cliente.example"); expect(simuladorHabilitado()).toBe(false); });
});
