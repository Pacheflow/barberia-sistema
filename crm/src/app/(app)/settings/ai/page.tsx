import { exigirCapacidad } from "@/server/auth/paginas";
import { AiClient } from "@/components/settings/ai-client";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  // Parte 4 — sin el módulo en el plan, esta pantalla no existe.
  await exigirCapacidad("config.ia");
  return <AiClient />;
}
