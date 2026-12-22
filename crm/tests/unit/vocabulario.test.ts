import { describe, expect, it } from "vitest";
import { ACCENT_PRESETS, DEFAULT_BRANDING, normalizeBranding } from "@/lib/branding";
import { cantidad, mayus, RUBROS, VOCABULARIOS, vocabularioDe } from "@/lib/vocabulario";
import { agendaNav } from "@/lib/nav";

describe("vocabulario por rubro", () => {
  it("cada rubro tiene todas sus palabras y un color de los presets", () => {
    for (const r of RUBROS) {
      const v = VOCABULARIOS[r];
      expect(v.rubro).toBe(r);
      for (const [k, valor] of Object.entries(v)) expect(String(valor).trim(), `${r}.${k}`).not.toBe("");
      expect(ACCENT_PRESETS[v.acento], r).toBeDefined();
    }
  });

  it("habla como el negocio", () => {
    expect(vocabularioDe("barberia").profesional).toBe("Barbero");
    expect(vocabularioDe("odontologia").cliente).toBe("Paciente");
    expect(vocabularioDe("odontologia").nuevaReserva).toBe("Nueva cita");
    expect(cantidad(1, vocabularioDe("odontologia"))).toBe("1 cita");
    expect(cantidad(3, vocabularioDe("barberia"))).toBe("3 turnos");
    expect(mayus("citas")).toBe("Citas");
  });

  it("un rubro desconocido cae en el de esta rama (Barbería)", () => {
    expect(vocabularioDe("ferreteria").rubro).toBe("barberia");
    expect(vocabularioDe(undefined).profesional).toBe("Barbero");
    expect(vocabularioDe("general").profesional).toBe("Profesional");
  });

  it("la navegación usa la palabra del rubro para los clientes", () => {
    const { principales } = agendaNav({ agenda: true, role: "owner", clientes: vocabularioDe("odontologia").clientes });
    expect(principales.map((i) => i.label)).toContain("Pacientes");
  });
});

describe("marca: rubro y ciudad", () => {
  it("sin datos guardados: Barbería y sin ciudad", () => {
    expect(normalizeBranding(null)).toMatchObject({ rubro: "barberia", ciudad: null });
    expect(DEFAULT_BRANDING.rubro).toBe("barberia");
  });

  it("conserva rubro válido y ciudad recortada; descarta lo inválido", () => {
    expect(normalizeBranding({ rubro: "spa", ciudad: "  Asunción  " })).toMatchObject({ rubro: "spa", ciudad: "Asunción" });
    // @ts-expect-error — un rubro que no existe, como podría venir del JSON guardado
    expect(normalizeBranding({ rubro: "ferreteria", ciudad: "   " })).toMatchObject({ rubro: "barberia", ciudad: null });
    expect(normalizeBranding({ ciudad: "x".repeat(80) }).ciudad).toHaveLength(40);
  });
});
