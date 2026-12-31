import { describe, expect, it } from "vitest";
import { OPCIONES_VUELTA, puedeVolver } from "@/server/inbox/pausa-ia";

/** 6B — Cuándo vuelve sola la IA a una conversación pausada. */
describe("puedeVolver", () => {
  const ahora = new Date("2026-12-31T15:00:00Z");
  const hace = (min: number) => new Date(+ahora - min * 60000);
  const base = { aiEnabled: false, handoffAt: hace(180), handoffReason: "cliente", ultimoDelEquipo: null, minutos: 120, ahora };

  it("vuelve si pasó el tiempo desde la pausa y nadie del equipo escribió", () => {
    expect(puedeVolver(base)).toBe(true);
  });

  it("no vuelve antes de tiempo", () => {
    expect(puedeVolver({ ...base, handoffAt: hace(90) })).toBe(false);
  });

  it("cuenta desde el último mensaje del equipo si es posterior a la pausa", () => {
    expect(puedeVolver({ ...base, ultimoDelEquipo: hace(60) })).toBe(false);
    expect(puedeVolver({ ...base, ultimoDelEquipo: hace(121) })).toBe(true);
  });

  it("la pausa a mano desde la ficha (sin handoff) no vuelve sola", () => {
    expect(puedeVolver({ ...base, handoffAt: null, handoffReason: null })).toBe(false);
  });

  it("tras hostilidad no vuelve", () => {
    expect(puedeVolver({ ...base, handoffReason: "hostilidad" })).toBe(false);
  });

  it("con «Nunca» (0) no vuelve, y si ya está activa no hay nada que hacer", () => {
    expect(puedeVolver({ ...base, minutos: 0 })).toBe(false);
    expect(puedeVolver({ ...base, aiEnabled: true })).toBe(false);
  });

  it("las opciones de Ajustes incluyen 2 horas (por defecto) y Nunca", () => {
    expect(OPCIONES_VUELTA).toContain(120);
    expect(OPCIONES_VUELTA).toContain(0);
  });
});
