import { afterEach, describe, expect, it, vi } from "vitest";
import { origenReservas } from "@/server/barberia/reservas-web";

/**
 * Fase 6B: con el panel solo en la PC (túnel), los enlaces de la página de
 * reservas que manda WhatsApp tienen que salir con la dirección pública.
 */
describe("dirección pública de la página de reservas", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sin RESERVAS_BASE_URL es la del panel, sin barra final", () => {
    vi.stubEnv("APP_BASE_URL", "https://turnos.ejemplo.test/");
    vi.stubEnv("RESERVAS_BASE_URL", "");
    expect(origenReservas()).toBe("https://turnos.ejemplo.test");
  });

  it("con RESERVAS_BASE_URL, los enlaces salen con esa", () => {
    vi.stubEnv("APP_BASE_URL", "https://localhost:8448");
    vi.stubEnv("RESERVAS_BASE_URL", "https://algo.trycloudflare.com/");
    expect(origenReservas()).toBe("https://algo.trycloudflare.com");
  });
});
