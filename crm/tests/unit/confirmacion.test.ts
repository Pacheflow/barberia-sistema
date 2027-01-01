import { describe, expect, it } from "vitest";
import {
  PLANTILLA_CONFIRMACION,
  cuandoCorto,
  cuandoTurno,
  debePedirConfirmacion,
  esHorasConfirmacion,
  esperandoRespuesta,
  leerBotonConfirmacion,
  payloadConfirmacion,
  primerNombre,
  textoGracias,
  variableLimpia,
  variablesConfirmacion,
} from "@/lib/barberia-confirmacion";
import { countVariables, validateBodyVariables } from "@/server/whatsapp/templates";
import { estadoDe, ETIQUETA_ESTADO } from "@/lib/agenda-vista";

const ZONA = "America/Asuncion"; // UTC-3
const h = (n: number) => n * 3600000;
// Martes 22/12/2026 14:00 en Asunción.
const AHORA = new Date("2026-12-22T17:00:00Z");

describe("la plantilla", () => {
  it("cuatro variables, sin variable al principio ni al final, dos botones", () => {
    expect(countVariables(PLANTILLA_CONFIRMACION.body)).toBe(4);
    expect(validateBodyVariables(PLANTILLA_CONFIRMACION.body)).toBeNull();
    expect(PLANTILLA_CONFIRMACION.body.trimStart().startsWith("{{")).toBe(false);
    expect(PLANTILLA_CONFIRMACION.body.trimEnd().endsWith("}}")).toBe(false);
    expect(PLANTILLA_CONFIRMACION.examples).toHaveLength(4);
    expect(PLANTILLA_CONFIRMACION.quickReplies).toEqual(["Confirmo", "Necesito cambiar"]);
    expect(PLANTILLA_CONFIRMACION.quickReplies.every((b) => b.length <= 25)).toBe(true);
    expect(PLANTILLA_CONFIRMACION.category).toBe("UTILITY");
  });
});

describe("a qué turnos les toca el pedido", () => {
  const turno = (faltan: number, reservadoHace: number) => ({
    scheduledAt: new Date(+AHORA + h(faltan)),
    createdAt: new Date(+AHORA - h(reservadoHace)),
  });
  it("dentro de la anticipación y reservado con tiempo", () => {
    expect(debePedirConfirmacion(turno(23, 48), 24, AHORA)).toBe(true);
    expect(debePedirConfirmacion(turno(24, 48), 24, AHORA)).toBe(true);
  });
  it("todavía lejos, o ya pasó", () => {
    expect(debePedirConfirmacion(turno(25, 48), 24, AHORA)).toBe(false);
    expect(debePedirConfirmacion(turno(-1, 48), 24, AHORA)).toBe(false);
  });
  it("reservado con menos anticipación: ya tiene su confirmación al reservar", () => {
    expect(debePedirConfirmacion(turno(20, 2), 24, AHORA)).toBe(false);
    expect(debePedirConfirmacion(turno(1, 0.5), 2, AHORA)).toBe(false);
    expect(debePedirConfirmacion(turno(1.5, 1), 2, AHORA)).toBe(true);
  });
  it("solo 2, 24 o 48 horas", () => {
    expect([2, 24, 48].every(esHorasConfirmacion)).toBe(true);
    expect([0, 12, "24", null].some(esHorasConfirmacion)).toBe(false);
  });
});

describe("los botones", () => {
  it("ida y vuelta", () => {
    const firma = "a".repeat(32);
    expect(leerBotonConfirmacion(payloadConfirmacion("confirmo", "bk_123", firma))).toEqual({ respuesta: "confirmo", bookingId: "bk_123", firma });
    expect(leerBotonConfirmacion(payloadConfirmacion("cambiar", "bk_123", firma))?.respuesta).toBe("cambiar");
  });
  it("rechaza lo que no es suyo", () => {
    for (const p of [undefined, "", "Confirmo", "barberia:menu:persona", "barberia:confirmacion:v1:borrar:bk_1:" + "a".repeat(32), "barberia:confirmacion:v1:confirmo:bk_1:corta", "barberia:confirmacion:v2:confirmo:bk_1:" + "a".repeat(32)]) {
      expect(leerBotonConfirmacion(p)).toBeNull();
    }
  });
});

describe("los textos", () => {
  it("el día del turno, relativo a hoy en la zona del negocio", () => {
    expect(cuandoTurno(new Date("2026-12-22T20:30:00Z"), AHORA, ZONA)).toBe("Hoy, 17:30");
    expect(cuandoTurno(new Date("2026-12-23T17:45:00Z"), AHORA, ZONA)).toBe("Mañana miércoles 23 de diciembre, 14:45");
    expect(cuandoTurno(new Date("2026-12-24T12:00:00Z"), AHORA, ZONA)).toBe("Jueves 24 de diciembre, 09:00");
    // 01:30 UTC del 23 = 22:30 del 22 en Asunción: sigue siendo hoy.
    expect(cuandoTurno(new Date("2026-12-23T01:30:00Z"), AHORA, ZONA)).toBe("Hoy, 22:30");
  });
  it("la respuesta a «Confirmo»", () => {
    expect(textoGracias("Juan Pérez", new Date("2026-12-23T17:45:00Z"), AHORA, ZONA)).toBe("¡Gracias, Juan! Te esperamos mañana a las 14:45.");
    expect(cuandoCorto(new Date("2026-12-22T20:30:00Z"), AHORA, ZONA)).toBe("hoy a las 17:30");
    expect(cuandoCorto(new Date("2026-12-24T12:00:00Z"), AHORA, ZONA)).toBe("el jueves 24 a las 09:00");
  });
  it("sin nombre, «cliente»", () => {
    expect(primerNombre(null)).toBe("cliente");
    expect(primerNombre("   ")).toBe("cliente");
    expect(primerNombre("  Ana  María ")).toBe("Ana");
  });
  it("las variables, sin saltos de línea (Meta las rechaza)", () => {
    expect(variableLimpia("Corte\n+ barba\tya")).toBe("Corte + barba ya");
    expect(variableLimpia("a     b")).toBe("a   b");
    expect(
      variablesConfirmacion({ nombre: "Juan", negocio: "Barbería La Esquina", inicio: new Date("2026-12-23T17:45:00Z"), servicio: "Corte + barba", profesional: "Marcos", zona: ZONA, ahora: AHORA })
    ).toEqual(["Juan", "Barbería La Esquina", "Mañana miércoles 23 de diciembre, 14:45", "Corte + barba con Marcos"]);
    expect(variablesConfirmacion({ nombre: null, negocio: "X", inicio: AHORA, servicio: null, profesional: null, zona: ZONA, ahora: AHORA })[3]).toBe("Turno");
  });
});

describe("«Esperando respuesta» en la agenda", () => {
  const inicio = new Date(+AHORA + h(5));
  const turno = { scheduledAt: inicio, attendanceConfirmedAt: null };
  const pedido = { status: "sent", response: null, scheduledAt: inicio };
  it("salió el pedido y todavía puede contestar", () => {
    expect(esperandoRespuesta(pedido, turno, AHORA)).toBe(true);
  });
  it("faltando una hora o menos pasa a «Sin confirmar»", () => {
    expect(esperandoRespuesta(pedido, turno, new Date(+inicio - h(1)))).toBe(false);
  });
  it("sin pedido, fallido, contestado, confirmado o de otro horario: no", () => {
    expect(esperandoRespuesta(null, turno, AHORA)).toBe(false);
    expect(esperandoRespuesta({ ...pedido, status: "failed" }, turno, AHORA)).toBe(false);
    expect(esperandoRespuesta({ ...pedido, status: "claimed" }, turno, AHORA)).toBe(false);
    expect(esperandoRespuesta({ ...pedido, response: "cambiar" }, turno, AHORA)).toBe(false);
    expect(esperandoRespuesta(pedido, { ...turno, attendanceConfirmedAt: AHORA }, AHORA)).toBe(false);
    expect(esperandoRespuesta({ ...pedido, scheduledAt: new Date(+inicio - h(24)) }, turno, AHORA)).toBe(false);
  });
  it("el chip", () => {
    const b = { kind: "session", status: "agendada", scheduledAt: inicio.toISOString(), endsAtUtc: null };
    expect(estadoDe({ ...b, esperandoRespuesta: true })).toBe("esperando");
    expect(ETIQUETA_ESTADO.esperando).toBe("Esperando respuesta");
    expect(estadoDe(b)).toBe("sin_confirmar");
    expect(estadoDe({ ...b, esperandoRespuesta: true, attendanceConfirmedAt: AHORA.toISOString() })).toBe("confirmada");
  });
});
