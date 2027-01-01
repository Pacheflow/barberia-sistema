import { describe, expect, it } from "vitest";
import {
  diaCerrado,
  estadoDe,
  ETIQUETA_ESTADO,
  fechaCorta,
  fechaLarga,
  guaranies,
  huecos,
  inicialDia,
  jornadaDe,
  minutoLocal,
  origenCorto,
  origenLargo,
  rangoHoras,
  semanaDe,
} from "@/lib/agenda-vista";

const base = { kind: "session", status: "agendada", scheduledAt: "2026-12-18T13:30:00.000Z", endsAtUtc: "2026-12-18T14:00:00.000Z" };

describe("Piedra: estado de un turno, siempre con palabra", () => {
  it("agendada sin confirmar, confirmada, en curso, realizada, cancelada, ausencia y bloqueo", () => {
    expect(estadoDe(base)).toBe("sin_confirmar");
    expect(estadoDe({ ...base, attendanceConfirmedAt: "x" })).toBe("confirmada");
    expect(estadoDe({ ...base, actualStartedAt: "x" })).toBe("en_curso");
    expect(estadoDe({ ...base, status: "realizada", actualStartedAt: "x", actualEndedAt: "y" })).toBe("realizada");
    expect(estadoDe({ ...base, status: "cancelada" })).toBe("cancelada");
    expect(estadoDe({ ...base, status: "no_show" })).toBe("ausencia");
    expect(estadoDe({ ...base, kind: "block" })).toBe("bloqueo");
    expect(estadoDe({ ...base, kind: "block", status: "cancelada" })).toBe("cancelada");
    expect(Object.values(ETIQUETA_ESTADO)).toEqual(["Asistencia confirmada", "Esperando respuesta", "Reservado", "En curso", "Realizada", "Cancelada", "Ausencia", "Bloqueo"]);
  });

  it("el origen se dice en palabras y nunca «Legado»", () => {
    expect(origenCorto({ ...base, entryKind: "walk_in" })).toBe("Sin turno");
    expect(origenCorto({ ...base, creationChannel: "whatsapp_ai" })).toBe("WhatsApp");
    expect(origenCorto({ ...base, creationChannel: "panel_manual" })).toBeNull();
    expect(origenLargo({ ...base, creationChannel: "whatsapp_human" })).toBe("Reservó por WhatsApp");
    expect(origenLargo({ ...base })).toBeNull();
  });
});

describe("Piedra: fechas, horas y montos en español", () => {
  it("fecha larga y corta, sin ISO", () => {
    expect(fechaLarga("2026-12-18")).toBe("Viernes 18 de diciembre");
    expect(fechaCorta("2026-12-18")).toBe("Viernes 18");
    expect(inicialDia("2026-12-14")).toEqual({ inicial: "L", numero: 14 });
  });

  it("horas en Asunción y montos en guaraníes", () => {
    expect(rangoHoras(base.scheduledAt, base.endsAtUtc)).toBe("10:30 – 11:00");
    expect(guaranies("70000")).toBe("Gs. 70.000");
    expect(minutoLocal(base.scheduledAt, "2026-12-18")).toBe(630);
  });

  it("la semana va de lunes a domingo", () => {
    expect(semanaDe("2026-12-18")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  });
});

describe("Piedra: jornada y huecos (solo para leer la agenda)", () => {
  const abierto = [{ start: 540, end: 1200 }];
  const h = {
    shop: [[], abierto, abierto, abierto, abierto, abierto, abierto],
    professionals: [
      { id: "ana", hoursMode: "inherit" as const, weekly: [] },
      { id: "carlos", hoursMode: "custom" as const, weekly: [[], [], [], [], [], [{ start: 600, end: 1300 }], []] },
    ],
    exceptions: [{ professionalId: null, day: "2026-12-25", mode: "closed" as const, intervals: [], reason: null }],
  };

  it("domingo y un feriado cierran; el profesional se recorta al local", () => {
    expect(diaCerrado(h, "2026-12-20")).toBe(true);
    expect(diaCerrado(h, "2026-12-25")).toBe(true);
    expect(diaCerrado(h, "2026-12-18")).toBe(false);
    expect(jornadaDe(h, "carlos", "2026-12-18")).toEqual([{ start: 600, end: 1200 }]);
    expect(jornadaDe(h, "ana", "2026-12-18")).toEqual(abierto);
  });

  it("los huecos libres respetan lo ocupado, el mínimo y la hora actual", () => {
    const ocupado = [{ start: 540, end: 600 }, { start: 630, end: 720 }];
    expect(huecos(abierto, ocupado)).toEqual([{ start: 600, end: 630 }, { start: 720, end: 1200 }]);
    expect(huecos(abierto, ocupado, 900)).toEqual([{ start: 900, end: 1200 }]);
    expect(huecos([{ start: 540, end: 560 }], [])).toEqual([]);
  });
});
