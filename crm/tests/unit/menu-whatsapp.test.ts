import { beforeAll, describe, expect, it } from "vitest";
import {
  botonEnlace,
  leerBotonBarberia,
  leerBotonMenu,
  mensajeMisReservas,
  mensajeOpciones,
  mensajeReservar,
  mensajeTurnoReservado,
  ROTULO_MENU,
  ROTULO_RESERVAR,
  ROTULO_VER_TURNO,
} from "@/lib/barberia-whatsapp";
import { enlaceCliente, leerEnlaceCliente } from "@/server/barberia/reservas-web";
import { capacidadesBarberia } from "@/server/bot/profile";
import { reservaWeb } from "@/lib/reservas-web";

/** Parte 5 — El menú de WhatsApp del plan Medio. */

describe("rótulos que acepta Meta", () => {
  it("todos los botones caben en 20 caracteres", () => {
    for (const r of [...Object.values(ROTULO_MENU), ROTULO_RESERVAR, ROTULO_VER_TURNO]) expect(r.length).toBeLessThanOrEqual(20);
  });
});

describe("mensajeReservar y mensajeOpciones", () => {
  it("el primero abre la página con un solo botón", () => {
    const m = mensajeReservar("Barbería Don Ramón", "https://ejemplo.com/reservar/principal?c=x");
    expect(m.interactive.type).toBe("cta_url");
    expect(m.interactive.action.parameters).toEqual({ display_text: ROTULO_RESERVAR, url: "https://ejemplo.com/reservar/principal?c=x" });
    expect(m.interactive.body.text).toContain("Barbería Don Ramón");
    expect(m.texto).toContain(`[${ROTULO_RESERVAR}]`);
  });
  it("el segundo trae Mis reservas y Hablar con alguien", () => {
    const m = mensajeOpciones();
    expect(m.interactive.action.buttons.map(b => b.reply.id)).toEqual(["barberia:menu:mis_reservas", "barberia:menu:persona"]);
    expect(m.interactive.action.buttons.map(b => b.reply.title)).toEqual([ROTULO_MENU.mis_reservas, ROTULO_MENU.persona]);
  });
  it("un enlace que no es web o un rótulo largo no se arma", () => {
    expect(() => botonEnlace("x", "Reservar", "javascript:alert(1)")).toThrow();
    expect(() => botonEnlace("x", "Un rótulo demasiado largo", "https://a.b")).toThrow();
  });
  it("el cuerpo se recorta a lo que acepta Meta", () => {
    expect(botonEnlace("a".repeat(2000), "Reservar", "https://a.b").body.text).toHaveLength(1024);
  });
});

describe("leerBotonMenu", () => {
  it("reconoce solo los botones del menú", () => {
    expect(leerBotonMenu("barberia:menu:mis_reservas")).toBe("mis_reservas");
    expect(leerBotonMenu("barberia:menu:persona")).toBe("persona");
    expect(leerBotonMenu("barberia:menu:borrar")).toBeNull();
    expect(leerBotonMenu("barberia:menu:persona:extra")).toBeNull();
    expect(leerBotonMenu(undefined)).toBeNull();
  });
  it("no se confunde con los botones de confirmación del chat", () => {
    expect(leerBotonBarberia("barberia:menu:persona")).toBeNull();
    expect(leerBotonMenu(`barberia:v1:confirm:bi_x:${"a".repeat(64)}`)).toBeNull();
  });
});

describe("mensajeTurnoReservado (6B: aviso después de reservar por la página)", () => {
  it("trae servicio, profesional, día y hora del negocio, y el botón a la página del turno", () => {
    const m = mensajeTurnoReservado({ servicio: "Corte", profesional: "Kurepa", inicio: new Date("2027-01-01T12:15:00Z") }, "America/Asuncion", "https://a.b/reservar/x/turno/t1");
    expect(m.interactive.type).toBe("cta_url");
    expect(m.interactive.action.parameters).toEqual({ display_text: ROTULO_VER_TURNO, url: "https://a.b/reservar/x/turno/t1" });
    expect(m.texto).toMatch(/^✅ Tu turno quedó reservado/);
    expect(m.texto).toMatch(/Corte con Kurepa/);
    expect(m.texto).toMatch(/Viernes, 1 de enero/);
    expect(m.texto).toMatch(/09:15/); // 12:15 UTC en Asunción
    expect(m.texto).toMatch(/2 horas antes/);
  });
  it("sin profesional no deja un «con» colgando", () => {
    const m = mensajeTurnoReservado({ servicio: "Corte", profesional: null, inicio: new Date("2027-01-01T12:15:00Z") }, "America/Asuncion", "https://a.b/t");
    expect(m.texto).toMatch(/✂️ Corte\n/);
  });
});

describe("mensajeMisReservas", () => {
  const zona = "America/Asuncion";
  const turno = (h: string, url: string) => ({ servicio: "Corte", profesional: "Carlos", inicio: new Date(`2026-12-23T${h}:00Z`), url });
  it("sin turnos ofrece reservar", () => {
    const r = mensajeMisReservas([], zona, "https://a.b/reservar/x");
    expect(r.tipo).toBe("interactivo");
    if (r.tipo === "interactivo") expect(r.interactive.action.parameters.url).toBe("https://a.b/reservar/x");
  });
  it("un turno va con su botón y la regla de las 2 horas", () => {
    const r = mensajeMisReservas([turno("18:30", "https://a.b/reservar/x/turno/t1")], zona, "https://a.b/reservar/x");
    expect(r.tipo).toBe("interactivo");
    if (r.tipo === "interactivo") {
      expect(r.interactive.action.parameters).toEqual({ display_text: ROTULO_VER_TURNO, url: "https://a.b/reservar/x/turno/t1" });
      expect(r.texto).toMatch(/Corte con Carlos/);
      expect(r.texto).toMatch(/15:30/); // 18:30 UTC en Asunción
      expect(r.texto).toMatch(/2 horas/);
    }
  });
  it("varios turnos van en texto, con un enlace cada uno", () => {
    const r = mensajeMisReservas([turno("12:00", "https://a.b/t1"), turno("18:00", "https://a.b/t2")], zona, "https://a.b/r");
    expect(r.tipo).toBe("texto");
    expect(r.texto).toContain("https://a.b/t1");
    expect(r.texto).toContain("https://a.b/t2");
  });
});

describe("enlace del cliente desde WhatsApp", () => {
  beforeAll(() => {
    process.env.BETTER_AUTH_SECRET ??= "secreto-de-prueba-solo-para-tests-0123456789";
  });
  const ahora = Date.parse("2026-12-22T12:00:00Z");
  it("se lee en el mismo negocio mientras está vigente", () => {
    const t = enlaceCliente("org_a", "ct_123", ahora);
    expect(leerEnlaceCliente("org_a", t, ahora)).toBe("ct_123");
    expect(leerEnlaceCliente("org_a", t, ahora + 6 * 86400000)).toBe("ct_123");
  });
  it("vence a los 7 días", () => {
    const t = enlaceCliente("org_a", "ct_123", ahora);
    expect(leerEnlaceCliente("org_a", t, ahora + 8 * 86400000)).toBeNull();
  });
  it("no sirve en otro negocio ni alterado", () => {
    const t = enlaceCliente("org_a", "ct_123", ahora);
    expect(leerEnlaceCliente("org_b", t, ahora)).toBeNull();
    expect(leerEnlaceCliente("org_a", t.replace("ct_123", "ct_999"), ahora)).toBeNull();
    const [id, vence, firma] = t.split(".");
    expect(leerEnlaceCliente("org_a", `${id}.${Number(vence) + 86400}.${firma}`, ahora)).toBeNull();
    expect(leerEnlaceCliente("org_a", "basura", ahora)).toBeNull();
  });
  it("la reserva acepta el enlace como dato opcional", () => {
    const base = { visitante: "8b0f4c2e-3f1a-4c55-9a35-2f8a0b7c1d11", offerToken: "a".repeat(64), operationKey: "8b0f4c2e-3f1a-4c55-9a35-2f8a0b7c1d12", name: "Ana", phone: "0981123456" };
    expect(reservaWeb.safeParse(base).success).toBe(true);
    expect(reservaWeb.safeParse({ ...base, cliente: "ct_1.1.x" }).success).toBe(true);
  });
});

describe("capacidades que recibe Nea según el plan", () => {
  it("Profesional agenda en el chat; Medio manda al menú", () => {
    expect(capacidadesBarberia("agenda")).toEqual({ capabilities: ["barberia_agenda_v1"], barberiaContractVersion: 1 });
    expect(capacidadesBarberia("menu")).toEqual({ capabilities: ["barberia_menu_v1"], barberiaContractVersion: 1 });
    expect(capacidadesBarberia(null)).toEqual({});
  });
});
