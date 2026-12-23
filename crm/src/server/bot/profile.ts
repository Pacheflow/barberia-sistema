import type { schema } from "@/lib/db";
import { renderKb } from "@/server/ai/prompts";
import { herramientasEfectivas, rolDe } from "@/lib/agent-roles";

type AgentProfile = typeof schema.agentProfile.$inferSelect;
type KbEntry = typeof schema.kbEntry.$inferSelect;

/**
 * Payload del perfil del agente para un cerebro externo.
 *
 * `enabled` NO viaja: ese flag gobierna la IA in-process de Vocero; el bot
 * externo se pausa por conversación (`aiEnabled` del contexto y los handoffs),
 * no por este endpoint. `resources` nace vacío para que el shape del consumidor
 * no cambie cuando existan recursos alternativos reales.
 *
 * 034 — `role` y `tools`: qué hace el agente y con qué herramientas (las
 * claves de `src/lib/agent-roles.ts`; `escalar` siempre). Aditivas: un cerebro
 * que no las conozca las ignora y enciende todo, como antes.
 *
 * 036 — `llm`: con qué piensa el cerebro sin llave propia. `path` es el proxy
 * (`/api/bot/llm`, que le pone la llave de Ajustes → IA) y `model`, el que
 * eligió el negocio. `null` sin proveedor de IA configurado o con la llave
 * pausada: el cerebro no tiene con qué pensar por el CRM.
 */
export type BotLlm = { path: string; model: string } | null;

/**
 * Parte 5 — Qué hace la IA con la agenda de la barbería, según el plan:
 * - `agenda`: agenda dentro del chat (Profesional en adelante, `barberia_agenda_v1`).
 * - `menu`: manda a la página de reservas con el menú de dos mensajes (Medio, `barberia_menu_v1`).
 * - `null`: sin agenda de barbería en esta instalación.
 */
export type BarberiaModo = "agenda" | "menu" | null;

export function capacidadesBarberia(modo: BarberiaModo) {
  if (modo === "agenda") return { capabilities: ["barberia_agenda_v1"], barberiaContractVersion: 1 };
  if (modo === "menu") return { capabilities: ["barberia_menu_v1"], barberiaContractVersion: 1 };
  return {};
}

export function serializeBotProfile(profile: AgentProfile, kb: KbEntry[], llm: BotLlm = null, barberia: BarberiaModo = null) {
  return {
    profile: {
      name: profile.name,
      tone: profile.tone ?? null,
      instructions: profile.instructions ?? null,
      escalationRules: profile.escalationRules ?? null,
      greeting: profile.greeting ?? null,
      role: rolDe(profile.role).clave,
      tools: herramientasEfectivas(profile.tools),
    },
    kb: renderKb(kb),
    resources: [] as { label: string; url: string }[],
    ...capacidadesBarberia(barberia),
    llm,
  };
}
