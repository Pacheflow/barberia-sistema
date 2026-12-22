import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Piedra, fase 6 — Guardia de textos del modo agendamiento: lo que ve quien
 * atiende no muestra jerga interna, fechas ISO ni zonas horarias, y la UI usa
 * tokens (sin colores literales).
 */
const PANTALLAS = [
  "src/components/bookings/agenda-barberia-client.tsx",
  "src/components/bookings/agenda-grilla.tsx",
  "src/components/bookings/agenda-piezas.tsx",
  "src/components/bookings/nueva-reserva.tsx",
  "src/components/bookings/gestion-atencion.tsx",
  "src/components/bookings/inicio-barberia.tsx",
  "src/components/navegacion-agenda.tsx",
  "src/components/settings/horarios-client.tsx",
  "src/app/(app)/contacts/[id]/page.tsx",
];
const fuente = Object.fromEntries(PANTALLAS.map((p) => [p, readFileSync(p, "utf8")]));

describe("Piedra: textos y estados del agendamiento", () => {
  it("sin «Legado», «clasificación histórica» ni SQL a la vista", () => {
    for (const [p, s] of Object.entries(fuente)) {
      expect(s, p).not.toMatch(/Legado|clasificaci[oó]n hist[oó]rica|origenReserva\(/);
      expect(s, p).not.toMatch(/>[^<{]*\b(SQL|UTC)\b[^<]*</);
    }
  });

  it("la zona horaria no se escribe en pantalla", () => {
    for (const [p, s] of Object.entries(fuente)) expect(s, p).not.toMatch(/[>·:] ?America\/Asuncion/);
  });

  it("fechas siempre en español del negocio (sin toLocaleString ni dateStyle)", () => {
    for (const [p, s] of Object.entries(fuente)) expect(s, p).not.toMatch(/toLocaleString\(|dateStyle/);
  });

  it("sin colores literales en las clases", () => {
    for (const [p, s] of Object.entries(fuente)) {
      expect(s, p).not.toMatch(/\b(text|bg|border)-(white|black)\b/);
      expect(s, p).not.toMatch(/(text|bg|border|ring)-\[#[0-9a-fA-F]{3,8}\]/);
    }
  });

  it("la nueva reserva no usa selects nativos", () => {
    for (const p of ["src/components/bookings/nueva-reserva.tsx", "src/components/bookings/agenda-barberia-client.tsx", "src/components/bookings/gestion-atencion.tsx"])
      expect(fuente[p], p).not.toMatch(/<select\b/);
  });
});
