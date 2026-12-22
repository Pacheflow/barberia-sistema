import { beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/pg-proxy";

/**
 * Parte 2 — Rendimiento de la Bandeja.
 *
 * 1. La vista previa de cada conversación filtra el mensaje por organización
 *    además de por conversación: es lo que le permite usar el índice
 *    (organization_id, conversation_id, created_at). Sin eso, con 1500 chats y
 *    30 000 mensajes la lista tardaba 8 s y trababa el pool de la BD.
 * 2. El globito del menú usa `resumenNoLeidos` (totales), no la lista entera.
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

const { listConversations, resumenNoLeidos } = await import("@/server/inbox/queries");

beforeEach(() => {
  consultas.sql = [];
  consultas.params = [];
  consultas.filas = [];
});

describe("listConversations — vista previa con índice", () => {
  it("la subconsulta del último mensaje filtra por organización y conversación", async () => {
    await listConversations("org_a");
    const sql = consultas.sql[0]!;
    expect(sql).toMatch(/m\.organization_id = "conversation"\."organization_id"/);
    expect(sql).toMatch(/m\.conversation_id = "conversation"\."id"/);
    expect(sql).toMatch(/order by m\.created_at desc/);
    expect(consultas.params[0]).toContain("org_a");
  });
});

describe("resumenNoLeidos — lo que necesita el menú", () => {
  it("suma no leídos y cuenta chats con algo sin leer, solo de la organización y sin pruebas", async () => {
    consultas.filas.push([[7, 3]]);
    const r = await resumenNoLeidos("org_a");
    expect(r).toEqual({ unread: 7, chats: 3, conversation: null });
    const sql = consultas.sql[0]!;
    expect(sql).toMatch(/sum\("unread_count"\)/);
    expect(sql).toMatch(/count\(\*\) filter \(where "unread_count" > 0\)/);
    expect(sql).toMatch(/"conversation"\."organization_id" = \$1/);
    expect(sql).toMatch(/"conversation"\."is_test" = \$2/);
    expect(consultas.params[0]).toEqual(["org_a", false]);
    // Sin conversationId no se busca ningún nombre.
    expect(consultas.sql).toHaveLength(1);
  });

  it("con conversationId devuelve el nombre del contacto para el aviso", async () => {
    consultas.filas.push([[2, 1]], [["conv_1", "Ana Benítez"]]);
    const r = await resumenNoLeidos("org_a", "conv_1");
    expect(r.conversation).toEqual({ id: "conv_1", contactName: "Ana Benítez" });
    expect(consultas.params[1]).toEqual(["org_a", false, "conv_1", 1]);
  });

  it("una conversación que no está en la Bandeja (p. ej. del Laboratorio) no da nombre", async () => {
    consultas.filas.push([[0, 0]], []);
    const r = await resumenNoLeidos("org_a", "conv_lab");
    expect(r).toEqual({ unread: 0, chats: 0, conversation: null });
  });
});
