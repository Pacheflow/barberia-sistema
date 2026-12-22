import { beforeEach, describe, expect, it, vi } from "vitest";

/** Parte 2 — El globito del menú: GET /api/conversations/unread. */
const mocks = vi.hoisted(() => ({ session: vi.fn(), resumen: vi.fn() }));

vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  requireSession: mocks.session,
}));
vi.mock("@/server/inbox/queries", () => ({ resumenNoLeidos: mocks.resumen }));

import { GET } from "@/app/api/conversations/unread/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ userId: "u", organizationId: "org_b", role: "owner" });
  mocks.resumen.mockResolvedValue({ unread: 4, chats: 2, conversation: null });
});

describe("GET /api/conversations/unread", () => {
  it("responde los totales de la organización de la sesión", async () => {
    const res = await GET(new Request("http://localhost/api/conversations/unread"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unread: 4, chats: 2, conversation: null });
    expect(mocks.resumen).toHaveBeenCalledWith("org_b", undefined);
  });

  it("pasa la conversación pedida para el nombre del aviso", async () => {
    await GET(new Request("http://localhost/api/conversations/unread?conversationId=conv_9"));
    expect(mocks.resumen).toHaveBeenCalledWith("org_b", "conv_9");
  });

  it("sin sesión responde 401 y no consulta nada", async () => {
    const { UnauthorizedError } = await import("@/lib/auth/session");
    mocks.session.mockRejectedValue(new UnauthorizedError());
    const res = await GET(new Request("http://localhost/api/conversations/unread"));
    expect(res.status).toBe(401);
    expect(mocks.resumen).not.toHaveBeenCalled();
  });
});
