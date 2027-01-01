import { vi } from "vitest";

/**
 * Parte 4 — Las pruebas que no son de planes simulan la base a mano y no
 * saben nada de `plan` ni de `organization_plan`. Para ellas cada negocio
 * tiene todos los módulos y ningún tope, como antes de existir los planes.
 * Las pruebas de planes usan el módulo real con `vi.unmock`.
 */
vi.mock("@/server/planes/modulos", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/planes/modulos")>();
  const { MODULOS } = await import("@/lib/planes/modulos");
  const plan = {
    planId: "premium",
    planName: "Premium",
    contratados: [...MODULOS],
    extras: [],
    modulos: [...MODULOS],
    limites: { maxProfessionals: null, maxUsers: null, aiMessagesPerMonth: null, broadcastsPerMonth: null },
  };
  return {
    ...real,
    planDe: async () => plan,
    modulosDe: async () => plan.modulos,
    tieneModulo: async (_org: string, m: string) => (plan.modulos as string[]).includes(m),
  };
});
