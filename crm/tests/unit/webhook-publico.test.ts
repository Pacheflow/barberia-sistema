import { afterEach, describe, expect, it, vi } from "vitest";
const config = vi.hoisted(() => ({ APP_BASE_URL: "http://127.0.0.1:3700", META_WEBHOOK_VERIFY_TOKEN: "verify-sintetico", META_WHATSAPP_WEBHOOK_BASE_URL: undefined as string | undefined }));
vi.mock("@/lib/env", async original => ({ ...await original<typeof import("@/lib/env")>(), getEnv: () => config }));
import { envSchema } from "@/lib/env";
import { webhookUrl } from "@/server/whatsapp/webhook-url";
const required = { APP_BASE_URL: config.APP_BASE_URL, DATABASE_URL: "postgresql://qa:qa@postgres/qa", BETTER_AUTH_SECRET: "solo-fixture-de-prueba", ENCRYPTION_KEY: Buffer.alloc(32, 5).toString("base64"), META_WEBHOOK_VERIFY_TOKEN: config.META_WEBHOOK_VERIFY_TOKEN };
afterEach(() => { config.META_WHATSAPP_WEBHOOK_BASE_URL = undefined; });
describe("webhook público separado del acceso privado", () => {
  it("sin override conserva la URL existente", () => expect(webhookUrl()).toBe("http://127.0.0.1:3700/api/webhooks/wa/verify-sintetico"));
  it("solo WhatsApp usa el origen público; login y otros canales conservan su origen", () => {
    config.META_WHATSAPP_WEBHOOK_BASE_URL = "https://webhook.ejemplo.test/";
    expect(webhookUrl()).toBe("https://webhook.ejemplo.test/api/webhooks/wa/verify-sintetico");
    expect(webhookUrl("ig")).toBe("http://127.0.0.1:3700/api/webhooks/ig/verify-sintetico");
    expect(config.APP_BASE_URL).toBe("http://127.0.0.1:3700");
  });
  it("acepta un origen HTTPS sin rutas ni secretos", () => expect(envSchema.safeParse({ ...required, META_WHATSAPP_WEBHOOK_BASE_URL: "https://webhook.ejemplo.test" }).success).toBe(true));
  it.each(["http://webhook.ejemplo.test", "https://u:p@webhook.ejemplo.test", "https://webhook.ejemplo.test/login", "https://webhook.ejemplo.test/?key=x", "https://webhook.ejemplo.test/#x", "no-url"])("rechaza configuración insegura %s", value => expect(envSchema.safeParse({ ...required, META_WHATSAPP_WEBHOOK_BASE_URL: value }).success).toBe(false));
});
