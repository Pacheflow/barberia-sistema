import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODULOS, moduloDeCapacidad, permitido } from "@/lib/planes/modulos";
import { settingsSections, appNavGroups } from "@/lib/nav";
import { correosSuperadmin, esCorreoSuperadmin } from "@/server/planes/superadmin";
import { moduloInstalado, olvidarPlan, planDe, tieneModulo, PLAN_POR_DEFECTO } from "@/server/planes/modulos";
import { withPermiso } from "@/lib/api";

/**
 * Parte 4 — Planes y módulos: la regla «plan × rol», lo instalado, la lectura
 * del plan de un negocio, el 404 de una API de un módulo apagado, el menú y
 * quién es superadministrador.
 */

// Este archivo prueba el módulo real (el setup global lo reemplaza por «todo encendido»).
vi.unmock("@/server/planes/modulos");

const dbState = vi.hoisted(() => ({ queue: [] as unknown[][] }));
vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "from", "where", "limit", "orderBy"]) builder[m] = () => builder;
  (builder as { then: unknown }).then = (resolve: (v: unknown) => void) => resolve(dbState.queue.shift() ?? []);
  return { ...actual, getDb: () => builder };
});

const sesion = vi.hoisted(() => ({ role: "owner" }));
vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return { ...actual, requireSession: async () => ({ userId: "usr_yo", organizationId: "org_a", role: sesion.role }) };
});

const BASICO = { id: "basico", name: "Básico", modules: ["agenda", "reservas_web"], maxProfessionals: 3, maxUsers: null, aiMessagesPerMonth: 0, broadcastsPerMonth: 0 };
const MEDIO = { id: "medio", name: "Medio", modules: ["agenda", "reservas_web", "whatsapp_ia", "bandeja", "confirmacion", "finanzas_basicas"], maxProfessionals: 6, maxUsers: null, aiMessagesPerMonth: 1500, broadcastsPerMonth: 0 };

/** Encola lo que leerá `planDe`: primero la fila de organization_plan, después el plan. */
function conPlan(fila: { planId: string; extraModules?: string[] } | null, plan: object | null) {
  dbState.queue.push(fila ? [{ planId: fila.planId, extras: fila.extraModules ?? [] }] : [], plan ? [plan] : []);
}

beforeEach(() => {
  dbState.queue.length = 0;
  olvidarPlan();
  sesion.role = "owner";
  vi.stubEnv("BARBERIA_CATALOGO", "on");
});

describe("permitido — plan × rol", () => {
  it("sin módulo asociado manda solo el rol", () => {
    expect(permitido("owner", "config", [])).toBe(true);
    expect(permitido("recepcion", "config", MODULOS)).toBe(false);
  });
  it("con módulo: hace falta el rol Y el módulo", () => {
    expect(moduloDeCapacidad("whatsapp")).toBe("bandeja");
    expect(moduloDeCapacidad("config.ia")).toBe("whatsapp_ia");
    expect(permitido("owner", "whatsapp", ["bandeja"])).toBe(true);
    expect(permitido("owner", "whatsapp", ["agenda"])).toBe(false);
    expect(permitido("profesional", "whatsapp", ["bandeja"])).toBe(false);
    expect(permitido("owner", "config.ia", ["bandeja"])).toBe(false);
  });
});

describe("moduloInstalado", () => {
  it("la agenda sigue la bandera de la instalación", () => {
    expect(moduloInstalado("agenda", { BARBERIA_CATALOGO: "on" })).toBe(true);
    expect(moduloInstalado("agenda", {})).toBe(false);
  });
  it("Parte 5: la página de reservas existe donde existe la agenda", () => {
    expect(moduloInstalado("reservas_web", { BARBERIA_CATALOGO: "on" })).toBe(true);
    expect(moduloInstalado("reservas_web", {})).toBe(false);
  });
  it("Parte 5: la IA agenda en el chat solo con el agente de barbería encendido", () => {
    expect(moduloInstalado("reservar_en_chat", { BARBERIA_CATALOGO: "on", BARBERIA_AGENT: "on" })).toBe(true);
    expect(moduloInstalado("reservar_en_chat", { BARBERIA_CATALOGO: "on" })).toBe(false);
    expect(moduloInstalado("reservar_en_chat", { BARBERIA_AGENT: "on" })).toBe(false);
  });
  it("lo que todavía no está construido no se ofrece aunque el plan lo traiga", () => {
    expect(moduloInstalado("avisos_masivos", { BARBERIA_CATALOGO: "on" })).toBe(false);
    expect(moduloInstalado("bandeja", {})).toBe(true);
  });
});

describe("planDe / tieneModulo", () => {
  it("lee el plan del negocio, suma los extras y filtra lo no instalado", async () => {
    conPlan({ planId: "basico", extraModules: ["bandeja", "inventado"] }, BASICO);
    const p = await planDe("org_a");
    expect(p.planId).toBe("basico");
    expect(p.extras).toEqual(["bandeja"]);
    expect(p.contratados).toEqual(["agenda", "reservas_web", "bandeja"]);
    expect(p.modulos).toEqual(["agenda", "reservas_web", "bandeja"]);
    expect(p.limites.maxProfessionals).toBe(3);
  });
  it("un negocio sin fila usa el plan por defecto", async () => {
    conPlan(null, BASICO);
    expect((await planDe("org_b")).planId).toBe(PLAN_POR_DEFECTO);
  });
  it("Básico no tiene WhatsApp; Medio sí", async () => {
    conPlan({ planId: "basico" }, BASICO);
    expect(await tieneModulo("org_a", "bandeja")).toBe(false);
    olvidarPlan("org_a");
    conPlan({ planId: "medio" }, MEDIO);
    expect(await tieneModulo("org_a", "bandeja")).toBe(true);
    expect(await tieneModulo("org_a", "whatsapp_ia")).toBe(true);
  });
  it("la caché evita releer, y olvidarPlan la invalida", async () => {
    conPlan({ planId: "medio" }, MEDIO);
    await planDe("org_a");
    expect((await planDe("org_a")).planId).toBe("medio");
    expect(dbState.queue).toHaveLength(0);
    olvidarPlan("org_a");
    conPlan({ planId: "basico" }, BASICO);
    expect((await planDe("org_a")).planId).toBe("basico");
  });
});

describe("withPermiso — un módulo apagado no existe", () => {
  const ruta = withPermiso("whatsapp", async () => Response.json({ ok: true }));
  it("sin el módulo en el plan → 404 vacío, aunque el rol pueda", async () => {
    conPlan({ planId: "basico" }, BASICO);
    const res = await ruta();
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("");
  });
  it("con el módulo y sin el rol → 403", async () => {
    sesion.role = "profesional";
    conPlan({ planId: "medio" }, MEDIO);
    expect((await ruta()).status).toBe(403);
  });
  it("con el módulo y el rol → pasa", async () => {
    conPlan({ planId: "medio" }, MEDIO);
    expect((await ruta()).status).toBe(200);
  });
});

describe("menú según el plan", () => {
  const hrefs = (s: ReturnType<typeof settingsSections>) => s.flatMap((x) => x.links.map((l) => l.href));
  it("en Básico no aparece nada de WhatsApp ni de IA", () => {
    const h = hrefs(settingsSections({ barberia: true, role: "owner", modulos: ["agenda"] }));
    expect(h).not.toContain("/settings/whatsapp");
    expect(h).not.toContain("/settings/ai");
    expect(h).not.toContain("/settings/templates");
    expect(h).not.toContain("/settings/quick-replies");
    expect(h).toContain("/settings/barberos");
    const app = appNavGroups({ agenda: true, barberia: true, role: "owner", modulos: ["agenda"] }).flatMap((g) => g.items.map((i) => i.href));
    expect(app).not.toContain("/inbox");
    expect(app).not.toContain("/agent");
  });
  it("con todo encendido aparecen", () => {
    const h = hrefs(settingsSections({ barberia: true, role: "owner", modulos: MODULOS }));
    expect(h).toEqual(expect.arrayContaining(["/settings/whatsapp", "/settings/ai", "/settings/templates"]));
  });
  it("Plataforma solo para el superadministrador", () => {
    expect(hrefs(settingsSections({ role: "owner", modulos: MODULOS }))).not.toContain("/settings/plataforma");
    expect(hrefs(settingsSections({ role: "owner", modulos: MODULOS, superadmin: true }))).toContain("/settings/plataforma");
  });
});

describe("superadministrador", () => {
  it("lee SUPERADMIN_EMAILS separado por comas, sin mayúsculas ni espacios", () => {
    expect([...correosSuperadmin(" A@x.com, b@y.com ,,")]).toEqual(["a@x.com", "b@y.com"]);
    expect(esCorreoSuperadmin("B@Y.com", "a@x.com,b@y.com")).toBe(true);
    expect(esCorreoSuperadmin("c@z.com", "a@x.com")).toBe(false);
  });
  it("sin la variable nadie lo es", () => {
    expect(esCorreoSuperadmin("a@x.com", "")).toBe(false);
    expect(esCorreoSuperadmin(null, "a@x.com")).toBe(false);
  });
});
