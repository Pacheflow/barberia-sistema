import { exigirCapacidad } from "@/server/auth/paginas";
import { AgentClient } from "@/components/agent/agent-client";

export const dynamic = "force-dynamic";

export default async function AgentPage() {
  // Parte 3 — lo que el rol no puede usar no existe (404).
  await exigirCapacidad("config.ia");
  return <AgentClient />;
}
