import { describe, expect, it } from "vitest";
import { cuandoNatural, resumenTerminos, textoConfirmacion } from "@/server/barberia/agente";
import { botonesBarberia } from "@/lib/barberia-whatsapp";

// 2027-01-01 es viernes. 12:00 UTC = 9:00 en Asunción (UTC-3).
const ahora = new Date("2026-12-31T15:00:00Z");
const t = { serviceName: "Corte", professionalName: "Kurepa", startUtc: "2027-01-01T12:00:00Z", durationMinutes: 30, priceAmount: "30000" };

describe("textos de la reserva en el chat", () => {
  it("dice el día como una persona", () => {
    expect(cuandoNatural("2026-12-31T20:30:00Z", ahora)).toBe("hoy a las 17:30");
    expect(cuandoNatural(t.startUtc, ahora)).toBe("mañana viernes a las 9:00");
    expect(cuandoNatural("2027-01-05T12:00:00Z", ahora)).toBe("el martes 5 de enero a las 9:00");
  });
  it("la propuesta no lleva zona horaria, duración ni identificadores", () => {
    for (const p of ["create", "reschedule", "cancel"]) {
      const s = resumenTerminos(t, p);
      expect(s).not.toMatch(/America|minutos|bk_|bi_|canal/);
      expect(s).toMatch(/Kurepa/);
    }
    expect(resumenTerminos(t, "create")).toMatch(/^Te anoto un corte con Kurepa .+ \(Gs\. 30\.000\)\. ¿Lo confirmo\?$/);
  });
  it("la confirmación no muestra referencias ni estados", () => {
    for (const p of ["create", "reschedule", "cancel"]) expect(textoConfirmacion(p, "Corte", "Kurepa", t.startUtc)).not.toMatch(/Referencia|Estado|bk_|confirmed/);
    expect(textoConfirmacion("create", "Corte", "Kurepa", t.startUtc)).toMatch(/^¡Listo! Te esperamos /);
  });
  it("botones con palabras de chat", () => {
    const tok = "a".repeat(64);
    expect(botonesBarberia("bi_x", tok, "s").action.buttons.map(b => b.reply.title)).toEqual(["Confirmar", "Cambiar"]);
    expect(botonesBarberia("bi_x", tok, "s", "cancel").action.buttons.map(b => b.reply.title)).toEqual(["Sí, cancelar", "No, dejarlo"]);
    expect(botonesBarberia("bi_x", tok, "Hola").body.text).toBe("Hola");
  });
});
