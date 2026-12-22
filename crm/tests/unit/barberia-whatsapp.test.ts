import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { isValidSignature } from "@/server/inbox/webhook";
import { botonesBarberia, leerBotonBarberia, origenReserva } from "@/lib/barberia-whatsapp";
import { metaSimuladorHabilitado } from "@/server/barberia/meta-simulador";
import { avisoCerebro } from "@/server/ai/aviso";
import { cargaMeta, destinoMeta, sobreMeta, abrirSobreMeta } from "@/server/whatsapp/entrada-segura";
import { GET, POST } from "@/app/api/webhooks/wa/[webhookToken]/route";
vi.mock("@/server/whatsapp/credentials", () => ({
  getCredentialsByPhoneNumberId: vi.fn(async (id: string) => id === "pn" ? { organizationId: "org", wabaId: "waba" } : id === "otro" ? { organizationId: "otra", wabaId: "otro-waba" } : null),
  getCredentialsByWabaId: vi.fn(async (id: string) => id === "waba" ? { organizationId: "org", wabaId: "waba" } : null),
}));
const receive = vi.hoisted(() => vi.fn(async () => Response.json({ received: true })));
vi.mock("@/server/webhooks/recibir", () => ({ recibirEvento: receive }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ META_WEBHOOK_VERIFY_TOKEN: "verify-qa", META_APP_SECRET: process.env.META_APP_SECRET, ENCRYPTION_KEY: process.env.ENCRYPTION_KEY }) }));
const secret = "solo-fixture-no-es-un-secreto-real";
const payload = { object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { metadata: { phone_number_id: "pn" }, messages: [{ from: "595000000001", id: "wamid.qa", timestamp: "1793610000", type: "text", text: { body: "Corte ñ 🪒" } }] } }] }] };
const sign = (raw: string | Uint8Array) => "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
const params = { params: Promise.resolve({ webhookToken: "verify-qa" }) };
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("frontera Meta sin red externa", () => {
  it("GET válido reproduce challenge; token/modo/challenge inválidos no", async () => {
    const url = "http://localhost/api/webhooks/wa/verify-qa?hub.mode=subscribe&hub.verify_token=verify-qa&hub.challenge=123";
    expect(await (await GET(new Request(url), params)).text()).toBe("123");
    expect((await GET(new Request(url.replace("hub.verify_token=verify-qa", "hub.verify_token=otro")), params)).status).toBe(403);
    expect((await GET(new Request(url.replace("&hub.challenge=123", "")), params)).status).toBe(403);
    expect((await GET(new Request(url), { params: Promise.resolve({ webhookToken: "otro" }) })).status).toBe(404);
  });
  it.each([null, "sha256=" + "0".repeat(64), "sha256=mal", "sha1=abc"])("POST rechaza firma %s", async signature => {
    vi.stubEnv("META_APP_SECRET", secret);
    const r = await POST(new Request("http://localhost", { method: "POST", headers: signature ? { "x-hub-signature-256": signature } : {}, body: JSON.stringify(payload) }), params);
    expect(r.status).toBe(401); expect(receive).not.toHaveBeenCalled();
  });
  it("sin App Secret se cierra, incluso si hay token de ruta", async () => {
    vi.stubEnv("META_APP_SECRET", "");
    expect((await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(payload) }), params)).status).toBe(503);
    expect(isValidSignature("{}", null, undefined, true)).toBe(false);
  });
  it("firma válida sobre bytes Unicode, sin reserializar; almacena sobre cifrado", async () => {
    vi.stubEnv("META_APP_SECRET", secret); vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    const raw = JSON.stringify(payload, null, 2);
    const r = await POST(new Request("http://localhost", { method: "POST", headers: { "x-hub-signature-256": sign(raw) }, body: raw }), params);
    expect(r.status).toBe(200); expect(receive).toHaveBeenCalledOnce();
    const args = (receive.mock.calls as unknown as unknown[][])[0]!;
    expect(args[2]).toBe(raw); expect(JSON.stringify(args[4])).not.toContain("Corte");
    expect(abrirSobreMeta(args[4], "org").payload).toEqual(payload);
    expect(() => abrirSobreMeta(args[4], "ajena")).toThrow();
    expect(isValidSignature(new TextEncoder().encode(raw + " "), sign(raw), secret, true)).toBe(false);
  });
  it("rechaza JSON y estructura inválidos antes de persistir", async () => {
    vi.stubEnv("META_APP_SECRET", secret);
    for (const raw of ["{", "null", '{"object":"otro","entry":[]}']) {
      expect((await POST(new Request("http://localhost", { method: "POST", headers: { "x-hub-signature-256": sign(raw) }, body: raw }), params)).status).toBe(400);
    }
    expect(receive).not.toHaveBeenCalled();
  });
  it("receptor desconocido, WABA incoherente y lote mixto no eligen un tenant", async () => {
    expect(await destinoMeta(cargaMeta.parse(payload))).toBe("org");
    expect(await destinoMeta(cargaMeta.parse({ ...payload, entry: [{ ...payload.entry[0], id: "ajena" }] }))).toBeNull();
    expect(await destinoMeta(cargaMeta.parse({ ...payload, entry: [...payload.entry, { id: "otro-waba", changes: [{ field: "messages", value: { metadata: { phone_number_id: "otro" } } }] }] }))).toBeNull();
  });
  it("sobre adulterado y firma inválida fallan cerrado", () => {
    vi.stubEnv("META_APP_SECRET", secret); vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    const raw = JSON.stringify(payload), s = sobreMeta(raw, sign(raw), "org");
    expect(() => abrirSobreMeta({ metaFirmadoV1: { ...s.metaFirmadoV1, cipher: "00" } })).toThrow();
    expect(() => abrirSobreMeta(sobreMeta(raw, sign(raw + " "), "org"))).toThrow();
  });
});
describe("contrato botones, estado IA y origen", () => {
  it("IDs oficiales acotados y títulos distintos; rótulos y sí no autorizan", () => {
    const b = botonesBarberia("bi_qa", "a".repeat(64), "Reservar Corte con Ana"), id = b.action.buttons[0]!.reply.id;
    expect(id.length).toBeLessThanOrEqual(256); expect(b.body.text.length).toBeLessThanOrEqual(1024);
    expect(leerBotonBarberia(id)).toEqual({ action: "confirm", intentId: "bi_qa", token: "a".repeat(64) });
    for (const text of ["sí", "Confirmar", "barberia:v1:confirm:bi_qa:inventado", undefined]) expect(leerBotonBarberia(text)).toBeNull();
    expect(() => botonesBarberia("i", "x", "s")).toThrow();
  });
  it("proveedor propio conectado no depende del proveedor CRM; caída no se oculta", () => {
    const h = { reachable: true, host: "nea", checkedAt: "2026-11-02T00:00:00Z" };
    expect(avisoCerebro({ ...h, llm: "propia" })).toBeNull();
    expect(avisoCerebro({ ...h, llm: "crm" })).toBeUndefined();
    expect(avisoCerebro({ ...h, reachable: false, llm: "propia" })?.mensaje).toContain("No se pudo comprobar");
    expect(avisoCerebro({ ...h, simulation: true })?.mensaje).toContain("pruebas");
    expect(avisoCerebro(h)?.mensaje).toContain("no informa");
  });
  it("el arnés Meta siempre está cerrado en producción y en la base del dueño", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("WA_MOCK_ENABLED", "true"); vi.stubEnv("BARBERIA_META_SIMULATOR", "on"); vi.stubEnv("BARBERIA_AGENT", "on"); vi.stubEnv("BARBERIA_CATALOGO", "on"); vi.stubEnv("DATABASE_URL", "postgresql://u:p@postgres/barberia_fase5_meta_http_test"); vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3700"); vi.stubEnv("META_GRAPH_BASE_URL", "http://meta-mock:3100"); vi.stubEnv("META_APP_SECRET", "qa-meta-only-fixture");
    expect(metaSimuladorHabilitado()).toBe(false);
    vi.stubEnv("NODE_ENV", "development"); expect(metaSimuladorHabilitado()).toBe(true);
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@postgres/barberia_dev"); expect(metaSimuladorHabilitado()).toBe(false);
  });
  it("origen utiliza canal persistido y distingue mostrador/legado", () => {
    expect(origenReserva({ creationChannel: "whatsapp_ai" })).toBe("WhatsApp · IA");
    expect(origenReserva({ creationChannel: "whatsapp_human" })).toContain("humana");
    expect(origenReserva({ creationChannel: "panel_manual" })).toBe("Panel manual");
    expect(origenReserva({ entryKind: "walk_in" })).toBe("Sin turno");
    expect(origenReserva({})).toBe("Legado");
  });
});
