import { beforeAll, describe, expect, it } from "vitest";
import { consultaWeb, normalizarCelular, puedeGestionar, reservaWeb } from "@/lib/reservas-web";
import { enlaceTurno, leerEnlace } from "@/server/barberia/reservas-web";
import { origenCorto, origenLargo } from "@/lib/agenda-vista";
import { origenReserva } from "@/lib/barberia-whatsapp";

/** Parte 5 — La página pública de reservas: reglas puras y el enlace del turno. */

describe("normalizarCelular", () => {
  it("lleva los formatos de Paraguay a como los guarda WhatsApp", () => {
    expect(normalizarCelular("0981 123 456")).toBe("595981123456");
    expect(normalizarCelular("981123456")).toBe("595981123456");
    expect(normalizarCelular("+595 981 123-456")).toBe("595981123456");
    expect(normalizarCelular("595981123456")).toBe("595981123456");
    expect(normalizarCelular("00595981123456")).toBe("595981123456");
  });
  it("respeta otro código de país si viene con +", () => {
    expect(normalizarCelular("+54 9 11 2345 6789")).toBe("5491123456789");
  });
  it("rechaza lo que no es un celular", () => {
    expect(normalizarCelular("")).toBeNull();
    expect(normalizarCelular("abc")).toBeNull();
    expect(normalizarCelular("12345")).toBeNull();
    expect(normalizarCelular("+1234567890123456789")).toBeNull();
  });
});

describe("puedeGestionar (2 horas antes)", () => {
  const ahora = new Date("2026-12-22T12:00:00Z");
  it("deja cambiar o cancelar con 2 horas o más", () => {
    expect(puedeGestionar({ status: "agendada", scheduledAt: "2026-12-22T14:00:00Z" }, ahora)).toBe(true);
    expect(puedeGestionar({ status: "agendada", scheduledAt: "2026-12-23T09:00:00Z" }, ahora)).toBe(true);
  });
  it("no con menos de 2 horas, ni si el turno ya no está agendado", () => {
    expect(puedeGestionar({ status: "agendada", scheduledAt: "2026-12-22T13:59:00Z" }, ahora)).toBe(false);
    expect(puedeGestionar({ status: "cancelada", scheduledAt: "2026-12-24T14:00:00Z" }, ahora)).toBe(false);
    expect(puedeGestionar({ status: "realizada", scheduledAt: "2026-12-24T14:00:00Z" }, ahora)).toBe(false);
  });
});

describe("validación de la API pública", () => {
  const base = { visitante: "6f1c1f1e-9a51-4c8e-9a6b-2f0d9b7c1a10", offerToken: "a".repeat(64), operationKey: "1b4e28ba-2fa1-41d2-883f-0016d3cca427" };
  it("pide nombre y un celular válido, nada más", () => {
    expect(reservaWeb.safeParse({ ...base, name: "Juan", phone: "0981 123 456" }).success).toBe(true);
    expect(reservaWeb.safeParse({ ...base, name: "J", phone: "0981 123 456" }).success).toBe(false);
    expect(reservaWeb.safeParse({ ...base, name: "Juan", phone: "123" }).success).toBe(false);
    expect(reservaWeb.safeParse({ ...base, name: "Juan", phone: "0981 123 456", email: "x@y.z" }).success).toBe(false);
  });
  it("consulta como mucho una semana", () => {
    expect(consultaWeb.safeParse({ serviceId: "svc_1", from: "2026-12-22", to: "2026-12-28" }).success).toBe(true);
    expect(consultaWeb.safeParse({ serviceId: "svc_1", from: "2026-12-22", to: "2026-12-29" }).success).toBe(false);
    expect(consultaWeb.safeParse({ serviceId: "svc_1", from: "2026-12-23", to: "2026-12-22" }).success).toBe(false);
  });
});

describe("enlace del turno", () => {
  beforeAll(() => { process.env.BETTER_AUTH_SECRET ??= "secreto-de-prueba-de-32-caracteres!!"; });
  it("se lee de vuelta solo en su negocio", () => {
    const enlace = enlaceTurno("org_a", "bk_123");
    expect(enlace.startsWith("bk_123.")).toBe(true);
    expect(leerEnlace("org_a", enlace)).toBe("bk_123");
    expect(leerEnlace("org_b", enlace)).toBeNull();
  });
  it("es estable: reintentar devuelve el mismo enlace", () => {
    expect(enlaceTurno("org_a", "bk_123")).toBe(enlaceTurno("org_a", "bk_123"));
  });
  it("rechaza firmas cambiadas, otro turno o basura", () => {
    const enlace = enlaceTurno("org_a", "bk_123");
    expect(leerEnlace("org_a", enlace.slice(0, -1) + (enlace.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(leerEnlace("org_a", "bk_999." + enlace.split(".")[1])).toBeNull();
    expect(leerEnlace("org_a", "sin-punto")).toBeNull();
    expect(leerEnlace("org_a", ".")).toBeNull();
  });
});

describe("origen en el panel", () => {
  const turno = { creationChannel: "web", entryKind: "scheduled" } as Parameters<typeof origenCorto>[0];
  it("muestra que vino de la página", () => {
    expect(origenCorto(turno)).toBe("Página");
    expect(origenLargo(turno)).toBe("Reservó por la página");
    expect(origenReserva({ creationChannel: "web" })).toBe("Página de reservas");
  });
});
