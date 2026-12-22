import { beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/pg-proxy";
import type { SseEvent } from "@/server/events/bus";

/**
 * Parte 3 — El SSE solo envía a cada persona los eventos que su rol puede
 * ver, y cierra la conexión de quien pierde el acceso o cambia de rol.
 */
const consultas = vi.hoisted(() => ({ filas: [] as unknown[][][] }));
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const db = drizzle(async () => ({ rows: consultas.filas.shift() ?? [] }), { schema });
  return { getDb: () => db, schema };
});
const estado = vi.hoisted(() => ({ role: "owner", professionalId: null as string | null }));
vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  requireSession: async () => ({ userId: "usr_yo", organizationId: "org_a", role: estado.role, professionalId: estado.professionalId }),
}));

const { eventoVisiblePara } = await import("@/server/events/visibilidad");
const { publish } = await import("@/server/events/bus");
const { GET } = await import("@/app/api/events/route");

const EVENTOS: SseEvent[] = [
  { type: "message.new", data: { conversationId: "cv", message: {} } },
  { type: "message.status", data: { conversationId: "cv", messageId: "m", status: "read" } },
  { type: "conversation.updated", data: { conversation: {} } },
  { type: "note.new", data: { conversationId: "cv", note: {} } },
  { type: "lab.run", data: { runId: "r", status: "done", progress: { done: 1, total: 1 } } },
];

describe("qué ve cada rol", () => {
  const turnoDe = (pro: string) => async () => pro;
  const visor = (role: string, extra: Partial<{ professionalId: string | null; verOtros: boolean }> = {}) => ({ userId: "u", role, professionalId: null, verOtros: false, ...extra });

  it("dueño: todo", async () => {
    for (const e of EVENTOS) expect(await eventoVisiblePara(visor("owner"), e, turnoDe("x"))).toBe(true);
  });

  it("recepción: Bandeja y agenda, no el Laboratorio", async () => {
    for (const e of EVENTOS) expect(await eventoVisiblePara(visor("recepcion"), e, turnoDe("x"))).toBe(e.type !== "lab.run");
    expect(await eventoVisiblePara(visor("recepcion"), { type: "booking.updated", data: { bookingId: "b" } }, turnoDe("pro_otro"))).toBe(true);
  });

  it("profesional: ni Bandeja ni Laboratorio; de la agenda, solo sus turnos", async () => {
    const p = visor("profesional", { professionalId: "pro_mio" });
    for (const e of EVENTOS) expect(await eventoVisiblePara(p, e, turnoDe("x"))).toBe(false);
    expect(await eventoVisiblePara(p, { type: "booking.updated", data: { bookingId: "b" } }, turnoDe("pro_mio"))).toBe(true);
    expect(await eventoVisiblePara(p, { type: "booking.updated", data: { bookingId: "b" } }, turnoDe("pro_otro"))).toBe(false);
    // Con «ver la grilla de los demás», también los ajenos (el aviso es solo un id).
    expect(await eventoVisiblePara({ ...p, verOtros: true }, { type: "booking.updated", data: { bookingId: "b" } }, turnoDe("pro_otro"))).toBe(true);
    // Sin perfil vinculado, nada.
    expect(await eventoVisiblePara(visor("profesional"), { type: "booking.updated", data: { bookingId: "b" } }, turnoDe("pro_mio"))).toBe(false);
  });

  it("el aviso interno de cambio de acceso nunca sale; un rol desconocido no recibe nada", async () => {
    expect(await eventoVisiblePara(visor("owner"), { type: "access.changed", data: { userId: "u" } }, turnoDe("x"))).toBe(false);
    for (const e of [...EVENTOS, { type: "booking.updated", data: { bookingId: "b" } } as SseEvent]) expect(await eventoVisiblePara(visor("otro"), e, turnoDe("x"))).toBe(false);
  });
});

// Una sola lectura pendiente por stream: si se abandonara una por tiempo, se
// comería el siguiente evento.
const pendientes = new WeakMap<object, Promise<ReadableStreamReadResult<Uint8Array>>>();
async function leerHasta(reader: ReadableStreamDefaultReader<Uint8Array>, ms = 150): Promise<{ texto: string; cerrado: boolean }> {
  const dec = new TextDecoder();
  let texto = "";
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const lectura = pendientes.get(reader) ?? reader.read();
    pendientes.set(reader, lectura);
    const r = await Promise.race([lectura, new Promise<null>((res) => setTimeout(() => res(null), Math.max(0, fin - Date.now())))]);
    if (!r) break;
    pendientes.delete(reader);
    if (r.done) return { texto, cerrado: true };
    texto += dec.decode(r.value);
  }
  return { texto, cerrado: false };
}

describe("la ruta del SSE", () => {
  beforeEach(() => { consultas.filas = []; });

  it("un profesional recibe sus turnos, no la Bandeja ni los turnos ajenos, y se corta al perder el acceso", async () => {
    estado.role = "profesional";
    estado.professionalId = "pro_mio";
    consultas.filas.push([]); // ajustes del equipo: «ver a los demás» apagado
    const ac = new AbortController();
    const res = await GET(new Request("http://x/api/events", { signal: ac.signal }));
    expect(res.status).toBe(200);
    const reader = res.body!.getReader();
    await leerHasta(reader, 30);

    publish("org_a", { type: "message.new", data: { conversationId: "cv", message: { text: "secreto" } } });
    consultas.filas.push([["pro_otro"]]);
    publish("org_a", { type: "booking.updated", data: { bookingId: "bk_ajeno" } });
    await new Promise((r) => setTimeout(r, 20));
    consultas.filas.push([["pro_mio"]]);
    publish("org_a", { type: "booking.updated", data: { bookingId: "bk_mio" } });
    const { texto } = await leerHasta(reader);
    expect(texto).toContain("bk_mio");
    expect(texto).not.toContain("bk_ajeno");
    expect(texto).not.toContain("secreto");

    publish("org_a", { type: "access.changed", data: { userId: "usr_otro" } });
    expect((await leerHasta(reader, 60)).cerrado).toBe(false);
    publish("org_a", { type: "access.changed", data: { userId: "usr_yo" } });
    expect((await leerHasta(reader)).cerrado).toBe(true);
    ac.abort();
  });

  it("recepción se conecta (antes el modo agendamiento la rechazaba) y recibe la Bandeja", async () => {
    vi.stubEnv("BARBERIA_CATALOGO", "on");
    estado.role = "recepcion";
    estado.professionalId = null;
    const ac = new AbortController();
    const res = await GET(new Request("http://x/api/events", { signal: ac.signal }));
    expect(res.status).toBe(200);
    const reader = res.body!.getReader();
    await leerHasta(reader, 30);
    publish("org_a", { type: "message.new", data: { conversationId: "cv_1", message: {} } });
    publish("org_a", { type: "lab.run", data: { runId: "run_x", status: "done", progress: { done: 1, total: 1 } } });
    const { texto } = await leerHasta(reader);
    expect(texto).toContain("cv_1");
    expect(texto).not.toContain("run_x");
    ac.abort();
    vi.unstubAllEnvs();
  });
});
