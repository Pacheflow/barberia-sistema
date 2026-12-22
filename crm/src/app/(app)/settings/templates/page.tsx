import { exigirCapacidad } from "@/server/auth/paginas";
import { TemplatesClient } from "@/components/settings/templates-client";

export const dynamic = "force-dynamic";

export default async function TemplatesSettingsPage() {
  // Parte 4 — sin el módulo en el plan, esta pantalla no existe.
  await exigirCapacidad("config.whatsapp");
  return <TemplatesClient />;
}
