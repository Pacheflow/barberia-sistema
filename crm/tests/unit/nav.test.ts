import { describe, expect, it } from "vitest";
import {
  appNavGroups,
  isNavActive,
  SETTINGS_ITEM,
  settingsSections,
} from "@/lib/nav";

/**
 * #87 — El menú agrupado y Ajustes en tres secciones. Lo que aparece y lo
 * que no lo deciden el modo agendamiento y el rol; aquí se afirma sobre el modelo, sin dibujar nada.
 */

const labels = (groups: { items: { label: string }[] }[]) =>
  groups.map((g) => g.items.map((i) => i.label));

describe("barra lateral agrupada", () => {
  it("con todo apagado y como miembro (Recepción): solo Trabajo", () => {
    // Parte 3 — Agente, Laboratorio y Resultados son de quien configura.
    const groups = appNavGroups({ role: "member" });
    expect(groups.map((g) => g.title)).toEqual(["Trabajo"]);
    expect(labels(groups)).toEqual([["Bandeja", "Contactos"]]);
  });

  it("quien configura ve Trabajo y Agente", () => {
    const groups = appNavGroups({ role: "owner" });
    expect(groups.map((g) => g.title)).toEqual(["Trabajo", "Agente"]);
    expect(labels(groups).slice(1)).toEqual([["Agente", "Laboratorio"]]);
  });

  it("un profesional no ve la Bandeja ni el Pipeline", () => {
    expect(labels(appNavGroups({ agenda: true, role: "profesional" }))).toEqual([["Contactos"]]);
  });

  it("la agenda añade Citas al final de Trabajo", () => {
    const [trabajo] = appNavGroups({ agenda: true, role: "member" });
    expect(trabajo!.items.map((i) => i.label)).toEqual([
      "Bandeja",
      "Contactos",
      "Citas",
    ]);
    expect(trabajo!.items.at(-1)!.href).toBe("/bookings");
  });

  it("solo la Bandeja lleva el contador y Ajustes queda fuera de los grupos", () => {
    const todos = appNavGroups({ agenda: true, role: "owner" }).flatMap((g) => g.items);
    expect(todos.filter((i) => i.badge).map((i) => i.href)).toEqual(["/inbox"]);
    expect(todos.map((i) => i.href)).not.toContain("/settings");
    expect(SETTINGS_ITEM.href).toBe("/settings");
    // Cada entrada trae su icono: el renglón lo pinta sin condicionar.
    for (const item of [...todos, SETTINGS_ITEM]) expect(item.icon).toBeDefined();
  });

  it("una ruta hija activa su entrada, y /settings no activa nada más", () => {
    expect(isNavActive("/inbox/cv_123", "/inbox")).toBe(true);
    expect(isNavActive("/inbox", "/inbox")).toBe(true);
    expect(isNavActive("/inboxes", "/inbox")).toBe(false);
    expect(isNavActive("/settings/ai", "/settings")).toBe(true);
    expect(isNavActive("/settings/ai", "/agent")).toBe(false);
  });
});

describe("ajustes en tres secciones", () => {
  const links = (s: { title: string; links: { label: string }[] }[]) =>
    Object.fromEntries(s.map((x) => [x.title, x.links.map((l) => l.label)]));

  it("con todo apagado: Canales, Agente y Negocio con lo mínimo", () => {
    const sections = settingsSections({});
    expect(sections.map((s) => s.title)).toEqual(["Canales", "Agente", "Negocio"]);
    expect(links(sections)).toEqual({
      Canales: ["WhatsApp"],
      Agente: ["IA"],
      Negocio: ["Marca", "Apariencia", "Plantillas", "Respuestas rápidas", "Usuarios"],
    });
  });

  it("con el modo agendamiento, cada pantalla de Ajustes tiene exactamente un enlace", () => {
    const all = settingsSections({ barberia: true })
      .flatMap((s) => s.links)
      .map((l) => l.href);
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(
      [
        "/settings/whatsapp",
        "/settings/ai",
        "/settings/barberos",
        "/settings/servicios",
        "/settings/horarios",
        "/settings/branding",
        "/settings/appearance",
        "/settings/templates",
        "/settings/quick-replies",
        "/settings/team",
      ].sort()
    );
  });

  it("el Laboratorio no está en Ajustes: sigue en el menú principal", () => {
    const hrefs = settingsSections({ barberia: true })
      .flatMap((s) => s.links)
      .map((l) => l.href);
    expect(hrefs).not.toContain("/lab");
    expect(appNavGroups({ role: "owner" }).flatMap((g) => g.items).map((i) => i.href)).toContain("/lab");
  });
});
