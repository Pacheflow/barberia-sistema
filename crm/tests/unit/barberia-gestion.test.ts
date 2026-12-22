import { describe, it, expect } from "vitest";
import { walkInInput, pagoCampos, corregirPagoInput, resumenInput } from "@/lib/barberia-gestion";
import { periodoGestion } from "@/server/barberia/estadisticas";
const operationKey = "11111111-1111-4111-8111-111111111111", now = new Date("2026-11-03T15:00:00Z");
describe("gestión: entradas y límites del contrato", () => {
    it("mostrador inmediato no acepta fecha arbitraria ni términos", () => { for (const extra of [{ actualStartedAt: "2026-11-04T12:00:00Z" }, { priceAmount: "5" }, { organizationId: "ajeno" }])
        expect(walkInInput.safeParse({ mode: "now", professionalId: "p", serviceId: "s", operationKey, ...extra }).success).toBe(false); });
    it("retrospectivo exige declaración explícita de términos", () => expect(walkInInput.safeParse({ mode: "completed", professionalId: "p", serviceId: "s", operationKey }).success).toBe(false));
    it.each(["0", "-1", "1.5", "1e3", "1,000", "01", "100000000000000"])("rechaza importe no entero positivo exacto: %s", amount => expect(pagoCampos.safeParse({ amount, method: "cash", paidAt: now.toISOString() }).success).toBe(false));
    it("admite límite exacto PYG y segundos reales", () => expect(pagoCampos.parse({ amount: "99999999999999", method: "card", paidAt: now.toISOString() }).amount).toBe("99999999999999"));
    it("corrección exige motivo y versión", () => expect(corregirPagoInput.safeParse({ amount: "45000", method: "transfer", paidAt: now.toISOString(), operationKey }).success).toBe(false));
    it("rechaza períodos/fechas inexistentes y campos no autorizados", () => { for (const v of [{ period: "year" }, { period: "today", date: "2026-02-30" }, { period: "week", organizationId: "otra" }])
        expect(resumenInput.safeParse(v).success).toBe(false); });
    it("semana cambia el lunes local, no a medianoche UTC", () => { expect(periodoGestion({ period: "week" }, new Date("2026-11-02T02:59:59Z")).from).toBe("2026-10-26"); expect(periodoGestion({ period: "week" }, new Date("2026-11-02T03:00:00Z")).from).toBe("2026-11-02"); });
    it("mes cambia a medianoche local y su fin es exclusivo", () => { const p = periodoGestion({ period: "month", date: "2026-10-31" }, now); expect(p.start.toISOString()).toBe("2026-10-01T03:00:00.000Z"); expect(p.end.toISOString()).toBe("2026-11-01T03:00:00.000Z"); });
    it("período futuro no fabrica hechos", () => { const p = periodoGestion({ period: "today", date: "2026-11-10" }, now); expect(+p.effectiveEnd).toBe(+p.start); });
});
