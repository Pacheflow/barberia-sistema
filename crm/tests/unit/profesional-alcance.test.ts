import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/pg-proxy";

/**
 * Parte 3 — El profesional dentro del dominio de la agenda: actúa solo sobre
 * sus turnos (lo ajeno «no existe»: 404), reserva solo para sí, no bloquea
 * ni activa la agenda, busca clientes sin ver la lista y ve a los demás, si
 * el dueño lo permite, solo como «Ocupado».
 */
const consultas = vi.hoisted(() => ({ sql: [] as string[], params: [] as unknown[][], filas: [] as unknown[][][] }));
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const db = drizzle(
    async (sql, params) => {
      consultas.sql.push(sql);
      consultas.params.push(params);
      return { rows: consultas.filas.shift() ?? [] };
    },
    { schema }
  );
  return { getDb: () => db, schema };
});

const estado = vi.hoisted(() => ({ role: "profesional", professionalId: "pro_mio" as string | null }));
vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  requireSession: async () => ({ userId: "usr_pro", organizationId: "org_a", role: estado.role, professionalId: estado.professionalId }),
}));

const detalleReserva = vi.hoisted(() => vi.fn());
vi.mock("@/server/barberia/reservas-queries", async (original) => ({
  ...(await original<typeof import("@/server/barberia/reservas-queries")>()),
  detalleReserva,
}));

const { verificarAlcance, conAlcance, lockNegocio, comando, actorDelCanal } = await import("@/server/barberia/reservas");
const { clientesAgenda, comoOcupado, BUSQUEDA_PROFESIONAL } = await import("@/server/barberia/reservas-queries");
const { recortarAgenda, recortarCatalogo, recortarHorarios } = await import("@/server/barberia/alcance-http");
const { reservasHandler } = await import("@/server/barberia/reservas-http");
const { CatalogoError } = await import("@/lib/barberia-error");

const pro = { userId: "usr_pro", organizationId: "org_a", role: "profesional", professionalId: "pro_mio" };
const recepcion = { userId: "usr_rec", organizationId: "org_a", role: "recepcion", professionalId: null };

beforeEach(() => {
  consultas.sql = [];
  consultas.params = [];
  consultas.filas = [];
  estado.role = "profesional";
  estado.professionalId = "pro_mio";
  vi.stubEnv("BARBERIA_CATALOGO", "on");
  vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3400");
});
afterEach(() => vi.unstubAllEnvs());

async function codigo(p: Promise<unknown> | (() => unknown)): Promise<string> {
  try {
    await (typeof p === "function" ? p() : p);
    return "ok";
  } catch (e) {
    return e instanceof CatalogoError ? `${e.status}:${e.code}` : String(e);
  }
}

describe("alcance en el dominio", () => {
  it("un turno ajeno no existe para el profesional (404), el propio sí", async () => {
    expect(await codigo(() => verificarAlcance(pro, "pro_otro"))).toBe("404:not_found");
    expect(await codigo(() => verificarAlcance(pro, null))).toBe("404:not_found");
    expect(await codigo(() => verificarAlcance(pro, "pro_mio"))).toBe("ok");
    expect(await codigo(() => verificarAlcance(recepcion, "pro_otro"))).toBe("ok");
    // El canal (Nea) y el sistema no tienen alcance de persona.
    expect(await codigo(() => verificarAlcance(actorDelCanal("org_a", "cv_1"), "pro_otro"))).toBe("ok");
  });

  it("consultas y ofertas del profesional van siempre con su perfil", async () => {
    expect(conAlcance(pro, { serviceId: "srv_1" } as { serviceId: string; professionalId?: string })).toEqual({ serviceId: "srv_1", professionalId: "pro_mio" });
    expect(await codigo(() => conAlcance(pro, { professionalId: "pro_otro" }))).toBe("404:not_found");
    expect(await codigo(() => conAlcance({ ...pro, professionalId: null }, {}))).toBe("403:no_professional");
    expect(conAlcance(recepcion, { professionalId: "pro_otro" })).toEqual({ professionalId: "pro_otro" });
  });

  it("activar la agenda pide configurar: recepción y profesional, 403 sin tocar la BD", async () => {
    for (const actor of [pro, recepcion]) {
      expect(await codigo(lockNegocio({} as never, actor, false, "config"))).toBe("403:forbidden");
    }
    expect(consultas.sql).toEqual([]);
  });

  it("el profesional no bloquea ni retira bloqueos; un rol desconocido no opera nada", async () => {
    const nada = async () => ({ ids: [], changed: false });
    expect(await codigo(comando(pro, "block", "k", {}, nada))).toBe("403:forbidden");
    expect(await codigo(comando(pro, "unblock", "k", {}, nada))).toBe("403:forbidden");
    expect(consultas.sql).toEqual([]);
    expect(await codigo(lockNegocio({} as never, { ...pro, role: "desconocido" }))).toBe("403:forbidden");
  });

  it("por API, bloquear o activar sin permiso es 403 aunque el cuerpo sea inválido", async () => {
    for (const ruta of ["blocks", "remove-block", "activate"] as const) {
      const req = new Request("http://127.0.0.1:3400/api/x", { method: "POST", headers: { origin: "http://127.0.0.1:3400", "content-type": "application/json" }, body: "{}" });
      const res = await reservasHandler(ruta, ruta === "remove-block" ? "bk_1" : undefined)(req);
      expect(res.status).toBe(403);
    }
    expect(consultas.sql).toEqual([]);
  });

  it("por API, el detalle y el historial de un turno ajeno responden 404", async () => {
    detalleReserva.mockResolvedValue({ booking: { id: "bk_1", professionalId: "pro_otro", contactName: "Ana" }, history: [], payment: null, group: null });
    const req = new Request("http://127.0.0.1:3400/api/x", { headers: { origin: "http://127.0.0.1:3400" } });
    for (const ruta of ["detail", "history"] as const) {
      const res = await reservasHandler(ruta, "bk_1")(req);
      expect(res.status).toBe(404);
      expect(JSON.stringify(await res.json())).not.toContain("Ana");
    }
    detalleReserva.mockResolvedValue({ booking: { id: "bk_2", professionalId: "pro_mio" }, history: [], payment: null, group: null });
    expect((await reservasHandler("detail", "bk_2")(req)).status).toBe(200);
  });
});

describe("búsqueda de clientes al reservar (profesional)", () => {
  it("con menos de 3 caracteres no consulta nada: no hay lista completa", async () => {
    for (const q of ["", "a", "09"]) {
      expect(await clientesAgenda("org_a", q, "profesional")).toEqual({ contacts: [], truncated: false, minimo: BUSQUEDA_PROFESIONAL.minimo });
    }
    expect(consultas.sql).toEqual([]);
  });

  it("por teléfono: hasta 10 resultados, solo id, nombre y teléfono", async () => {
    consultas.filas.push(Array.from({ length: 11 }, (_, i) => [`ct_${i}`, `Cliente ${i}`, `0981 000 00${i}`]));
    const r = await clientesAgenda("org_a", "0981", "profesional");
    expect(r.contacts).toHaveLength(10);
    expect(r.truncated).toBe(true);
    expect(Object.keys(r.contacts[0]!)).toEqual(["id", "name", "phone"]);
    const sql = consultas.sql[0]!;
    expect(sql).toMatch(/select "id", "name", "phone" from "contact"/);
    expect(sql).toMatch(/limit \$\d+/);
    expect(consultas.params[0]).toContain(11);
    expect(consultas.params[0]).toContain("%0981%");
  });

  it("el teléfono se encuentra aunque esté guardado con espacios", async () => {
    await clientesAgenda("org_a", "234 567", "profesional");
    expect(consultas.sql[0]).toMatch(/regexp_replace/);
    expect(consultas.params[0]).toContain("%234567%");
    consultas.sql = [];
    consultas.params = [];
    await clientesAgenda("org_a", "Ana", "profesional");
    expect(consultas.sql[0]).not.toMatch(/regexp_replace/);
  });

  it("recepción busca como siempre (hasta 50, sin mínimo)", async () => {
    await clientesAgenda("org_a", "", "completo");
    expect(consultas.params[0]).toContain(51);
  });
});

describe("la grilla de los demás", () => {
  const fila = (id: string, professionalId: string) => ({
    id, professionalId, professionalNameSnapshot: professionalId === "pro_mio" ? "Yo" : "Otro", kind: "session", status: "agendada",
    contactId: "ct_1", contactName: "Ana Secreta", contactPhone: "0981 111 222", serviceId: "srv_1", serviceNameSnapshot: "Corte",
    priceAmountSnapshot: "50000", notes: "alérgica", conversationId: "cv_1", scheduledAt: new Date(), endsAtUtc: new Date(), occupiedUntilUtc: new Date(),
  });
  const agenda = { bookings: [fila("bk_1", "pro_mio"), fila("bk_2", "pro_otro")], range: {}, timezone: "America/Asuncion", policy: {} } as never;

  it("sin la opción del dueño, el profesional recibe solo sus turnos", () => {
    const r = recortarAgenda(agenda, { alcance: { tipo: "profesional", professionalId: "pro_mio" }, verOtros: false });
    expect(r.bookings.map((b) => b.id)).toEqual(["bk_1"]);
  });

  it("con la opción, los ajenos llegan como «Ocupado» sin ningún dato del cliente", () => {
    const r = recortarAgenda(agenda, { alcance: { tipo: "profesional", professionalId: "pro_mio" }, verOtros: true });
    expect(r.bookings).toHaveLength(2);
    const ajeno = r.bookings[1]!;
    expect(ajeno).toMatchObject({ kind: "block", notes: "Ocupado", professionalId: "pro_otro", contactName: null, contactPhone: null, serviceNameSnapshot: null, priceAmountSnapshot: null, conversationId: null });
    expect(ajeno.id).toMatch(/^oculto_/);
    const texto = JSON.stringify(ajeno);
    for (const secreto of ["Ana Secreta", "0981 111 222", "Corte", "50000", "alérgica", "bk_2", "ct_1", "cv_1"]) expect(texto).not.toContain(secreto);
    expect(r.bookings[0]).toMatchObject({ contactName: "Ana Secreta" });
  });

  it("comoOcupado no deja pasar campos que no estén en la lista blanca", () => {
    const o = comoOcupado({ ...fila("bk_9", "pro_otro"), campoNuevo: "dato" } as never, 0) as Record<string, unknown>;
    expect(o.campoNuevo).toBeNull();
  });

  it("catálogo y horarios: sin la opción, solo su perfil; con ella, todos", () => {
    const cat = { professionals: [{ id: "pro_mio" }, { id: "pro_otro" }], services: [{ id: "srv" }], assignments: [{ professionalId: "pro_mio", serviceId: "srv" }, { professionalId: "pro_otro", serviceId: "srv" }] } as never;
    const solo = recortarCatalogo(cat, { alcance: { tipo: "profesional", professionalId: "pro_mio" }, verOtros: false }) as { professionals: { id: string }[]; assignments: unknown[] };
    expect(solo.professionals.map((p) => p.id)).toEqual(["pro_mio"]);
    expect(solo.assignments).toHaveLength(1);
    expect(recortarCatalogo(cat, { alcance: { tipo: "profesional", professionalId: "pro_mio" }, verOtros: true })).toBe(cat);
    const h = { policy: {}, shop: [], professionals: [{ id: "pro_mio" }, { id: "pro_otro" }], exceptions: [{ professionalId: null }, { professionalId: "pro_otro" }, { professionalId: "pro_mio" }] } as never;
    const hs = recortarHorarios(h, { alcance: { tipo: "profesional", professionalId: "pro_mio" }, verOtros: false }) as { professionals: unknown[]; exceptions: { professionalId: string | null }[] };
    expect(hs.professionals).toHaveLength(1);
    expect(hs.exceptions.map((e) => e.professionalId)).toEqual([null, "pro_mio"]);
  });
});
