import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/pg-proxy";

/**
 * Parte 3 — Para cada rol, que no pueda leer ni modificar por API lo que no
 * le corresponde. La BD es un proxy que responde vacío y anota el SQL: una
 * ruta prohibida responde 403 sin llegar a consultar nada.
 */
const estado = vi.hoisted(() => ({ role: "owner", professionalId: null as string | null }));
const consultas = vi.hoisted(() => ({ sql: [] as string[], params: [] as unknown[][] }));

vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const db = drizzle(
    async (sql, params) => {
      consultas.sql.push(sql);
      consultas.params.push(params);
      return { rows: [] };
    },
    { schema }
  );
  return { getDb: () => db, schema };
});

vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  requireSession: async () => ({ userId: "usr_yo", organizationId: "org_a", role: estado.role, professionalId: estado.professionalId }),
}));

const listarReservas = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({ bookings: [], range: { complete: true }, timezone: "America/Asuncion", policy: {} })));
const clientesAgenda = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({ contacts: [], truncated: false })));
vi.mock("@/server/barberia/reservas-queries", async (original) => ({
  ...(await original<typeof import("@/server/barberia/reservas-queries")>()),
  listarReservas,
  clientesAgenda,
}));

// Cada caso importa una ruta real: la primera importación en frío (Next, drizzle,
// Better Auth) puede pasar los 5 s por defecto en una máquina cargada.
vi.setConfig({ testTimeout: 30_000 });

type Handler = (req: Request, ctx?: unknown) => Promise<Response>;
async function llamar(ruta: string, method: string, body?: unknown, params?: Record<string, string>, query = ruta.endsWith("bookings") ? "from=2030-01-01&to=2030-01-01" : ruta.endsWith("summary") ? "period=today" : "q=ana"): Promise<number> {
  const mod = (await import(`@/app/api/${ruta}/route`)) as Record<string, Handler>;
  const handler = mod[method];
  if (!handler) throw new Error(`${ruta} no exporta ${method}`);
  const req = new Request(`http://127.0.0.1:3400/api/x?${query}`, {
    method,
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3400" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const res = await handler(req, { params: Promise.resolve(params ?? { id: "x", memberId: "mem_x", noteId: "n", assetId: "a" }) });
  return res.status;
}

beforeEach(() => {
  vi.stubEnv("BARBERIA_CATALOGO", "on");
  vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3400");
  consultas.sql = [];
  consultas.params = [];
  listarReservas.mockClear();
  clientesAgenda.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

/** Lo de configuración, estadísticas y usuarios: solo dueño y administración. */
const SOLO_GESTION: [string, string, unknown?][] = [
  ["settings/whatsapp", "GET"],
  ["settings/whatsapp", "PUT", {}],
  ["settings/ai", "GET"],
  ["settings/ai", "PUT", {}],
  ["kb", "GET"],
  ["kb", "POST", {}],
  ["lab/runs", "GET"],
  ["agent/profile", "GET"],
  ["templates/sync", "POST", {}],
  ["settings/team", "GET"],
  ["settings/team", "POST", { name: "X", email: "x@example.com", password: "12345678", role: "recepcion" }],
  ["settings/team/[memberId]", "PATCH", { role: "recepcion" }],
  ["settings/team/[memberId]/password", "POST", { password: "12345678" }],
  ["settings/team/policy", "PUT", { professionalsSeeOthers: true }],
];

/** Lo que es de WhatsApp o de la lista completa de clientes: el profesional no. */
const NO_PROFESIONAL: [string, string, unknown?][] = [
  ["conversations", "GET"],
  ["conversations/unread", "GET"],
  ["conversations/[id]", "PATCH", { aiEnabled: false }],
  ["conversations/[id]/messages", "POST", { text: "hola" }],
  ["conversations/[id]/notes", "POST", { texto: "x" }],
  ["templates", "GET"],
  ["quick-replies", "GET"],
  ["media/[assetId]", "GET"],
  ["agent/brain-status", "GET"],
  ["contacts", "POST", { name: "Ana", phone: "595981000000" }],
  ["contacts/[id]", "GET"],
  ["contacts/[id]", "PATCH", { name: "Otra" }],
  ["contacts/import", "POST", { rows: [] }],
  ["contacts/[id]/start-conversation", "POST", {}],
  ["pipeline/board", "GET"],
  ["pipeline/stages", "GET"],
];

describe("Parte 3 — Recepción por API", () => {
  beforeEach(() => { estado.role = "recepcion"; estado.professionalId = null; });

  it.each(SOLO_GESTION)("%s %s → 403", async (ruta, method, body) => {
    expect(await llamar(ruta, method, body)).toBe(403);
    expect(consultas.sql).toEqual([]);
  });

  it("no ve los números del negocio (Inicio con montos)", async () => {
    expect(await llamar("barberia/v1/summary", "GET")).toBe(403);
  });

  it("no cambia horarios, servicios ni profesionales", async () => {
    expect(await llamar("barberia/v1/schedules", "PUT", {})).toBe(403);
    expect(await llamar("barberia/v1/services", "POST", {})).toBe(403);
    expect(await llamar("barberia/v1/professionals", "POST", {})).toBe(403);
  });

  it("sí lee la agenda completa y la Bandeja", async () => {
    expect(await llamar("barberia/v1/bookings", "GET")).toBe(200);
    expect(listarReservas.mock.calls[0]![1]).not.toHaveProperty("professionalId");
    expect(await llamar("conversations", "GET")).not.toBe(403);
    expect(await llamar("contacts", "GET")).not.toBe(403);
  });
});

describe("Parte 3 — Profesional por API", () => {
  beforeEach(() => { estado.role = "profesional"; estado.professionalId = "pro_mio"; });

  it.each([...SOLO_GESTION, ...NO_PROFESIONAL])("%s %s → 403", async (ruta, method, body) => {
    expect(await llamar(ruta, method, body)).toBe(403);
    expect(consultas.sql).toEqual([]);
  });

  it("la agenda le llega recortada a su perfil aunque pida otro", async () => {
    expect(await llamar("barberia/v1/bookings", "GET")).toBe(200);
    expect(listarReservas.mock.calls[0]![1]).toMatchObject({ professionalId: "pro_mio" });
  });

  it("sus clientes: la lista lleva el filtro «atendidos por él»", async () => {
    expect(await llamar("contacts", "GET")).toBe(200);
    const sql = consultas.sql.find((s) => s.includes('from "contact"'))!;
    expect(sql).toMatch(/exists \(select 1 from booking b where b\.organization_id = "contact"\."organization_id" and b\.contact_id = "contact"\."id" and b\.professional_id = \$\d+/);
    expect(consultas.params.flat()).toContain("pro_mio");
  });

  it("al reservar busca clientes en modo profesional (mínimo, tope y solo nombre y teléfono)", async () => {
    expect(await llamar("barberia/v1/clients", "GET")).toBe(200);
    expect(clientesAgenda).toHaveBeenCalledWith("org_a", "ana", "profesional");
  });

  it("no bloquea horarios ni cambia la configuración de la agenda", async () => {
    expect(await llamar("barberia/v1/schedules", "PUT", {})).toBe(403);
    expect(await llamar("barberia/v1/exceptions", "PUT", {})).toBe(403);
  });
});

describe("Parte 3 — Un rol desconocido no entra a nada", () => {
  beforeEach(() => { estado.role = "superadmin"; estado.professionalId = null; });

  it.each([...SOLO_GESTION, ...NO_PROFESIONAL, ["contacts", "GET"], ["barberia/v1/bookings", "GET"], ["barberia/v1/summary", "GET"], ["barberia/v1/professionals", "GET"], ["barberia/v1/schedules", "GET"]] as [string, string, unknown?][])(
    "%s %s → 403",
    async (ruta, method, body) => {
      expect(await llamar(ruta, method, body)).toBe(403);
    }
  );
});
