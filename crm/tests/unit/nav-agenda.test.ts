import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agendaNav, isAgendaNavActive, rolLegible } from "@/lib/nav";
import { contraste, TEMAS } from "@/lib/temas";

/**
 * Piedra — La navegación del modo agendamiento: Inicio, Agenda, Clientes y
 * WhatsApp, con Configuración abajo. Lo genérico de Vocero (Pipeline,
 * Laboratorio, Agente, Resultados) no se ofrece, aunque su código sigue.
 */
describe("Piedra: navegación del modo agendamiento", () => {
  it("quien configura ve sus entradas en orden y Configuración abajo", () => {
    const { principales, ajustes } = agendaNav({ agenda: true, role: "owner" });
    expect(principales.map((i) => [i.label, i.href])).toEqual([
      ["Inicio", "/"],
      ["Agenda", "/bookings"],
      ["Clientes", "/contacts"],
      ["WhatsApp", "/inbox"],
      // Parte 6 — sin `modulos` cuenta solo el rol (con plan, ver finanzas.test.ts).
      ["Finanzas", "/finanzas"],
    ]);
    expect(ajustes).toMatchObject({ label: "Configuración", href: "/settings" });
    expect(principales.find((i) => i.href === "/inbox")?.badge).toBe(true);
  });

  it("no ofrece Pipeline, Laboratorio, Agente ni Resultados", () => {
    const hrefs = agendaNav({ agenda: true, role: "owner" }).principales.map((i) => i.href);
    for (const oculto of ["/pipeline", "/lab", "/agent", "/results", "/onboarding"]) {
      expect(hrefs).not.toContain(oculto);
    }
  });

  it("Parte 3 — recepción (y el «member» de antes): todo menos Configuración, que es «Mi perfil»", () => {
    for (const role of ["recepcion", "member"]) {
      const { principales, ajustes } = agendaNav({ agenda: true, role });
      expect(principales.map((i) => [i.label, i.href])).toEqual([["Inicio", "/"], ["Agenda", "/bookings"], ["Clientes", "/contacts"], ["WhatsApp", "/inbox"]]);
      expect(ajustes).toMatchObject({ label: "Mi perfil", href: "/perfil" });
    }
  });

  it("Parte 3 — profesional: Inicio, Mi agenda y Mis clientes; sin WhatsApp", () => {
    const { principales, ajustes } = agendaNav({ agenda: true, role: "profesional" });
    expect(principales.map((i) => [i.label, i.href])).toEqual([["Inicio", "/"], ["Mi agenda", "/bookings"], ["Mis clientes", "/contacts"]]);
    expect(ajustes).toMatchObject({ label: "Mi perfil", href: "/perfil" });
  });

  it("Parte 3 — un rol desconocido no ve ninguna entrada, solo su perfil", () => {
    const { principales, ajustes } = agendaNav({ agenda: true, role: "desconocido" });
    expect(principales).toEqual([]);
    expect(ajustes.href).toBe("/perfil");
  });

  it("sin la bandera de agenda, no hay entrada de Agenda", () => {
    const hrefs = agendaNav({ agenda: false, role: "owner" }).principales.map((i) => i.href);
    expect(hrefs).not.toContain("/bookings");
  });

  it("el nombre de quien viene se puede cambiar (vocabulario por rubro)", () => {
    expect(agendaNav({ role: "owner", clientes: "Pacientes" }).principales.some((i) => i.label === "Pacientes")).toBe(true);
  });

  it("Inicio está activa solo en la raíz", () => {
    expect(isAgendaNavActive("/", "/")).toBe(true);
    expect(isAgendaNavActive("/bookings", "/")).toBe(false);
    expect(isAgendaNavActive("/inbox/cv_1", "/inbox")).toBe(true);
  });

  it("el rol se lee en español", () => {
    expect(rolLegible("owner")).toBe("Dueño");
    expect(rolLegible("admin")).toBe("Administrador");
    expect(rolLegible("recepcion")).toBe("Recepción");
    expect(rolLegible("member")).toBe("Recepción");
    expect(rolLegible("profesional")).toBe("Profesional");
  });

  it("los textos de la barra se leen sobre su fondo, en claro y en oscuro", () => {
    for (const id of ["piedra", "piedra-oscuro"] as const) {
      const t = TEMAS[id].tokens;
      const barra = t["--barra-lateral"]!;
      expect(contraste(t["--text-2"]!, barra), `${id}: text-2`).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t["--text-3"]!, barra), `${id}: text-3`).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t["--riel-activo"]!, barra), `${id}: ítem activo`).toBeGreaterThanOrEqual(3);
    }
  });

  it("la barra lateral mide 232 px en escritorio y 72 px de iconos en tableta", () => {
    const src = readFileSync("src/components/navegacion-agenda.tsx", "utf8");
    expect(src).toContain("w-[72px]");
    expect(src).toContain("lg:w-[232px]");
    // Teléfono: sin barra lateral; barra inferior hasta 640 px.
    expect(src).toMatch(/hidden w-\[72px\][^"]*sm:flex/);
    expect(src).toMatch(/fixed inset-x-0 bottom-0[^"]*sm:hidden/);
  });
});
