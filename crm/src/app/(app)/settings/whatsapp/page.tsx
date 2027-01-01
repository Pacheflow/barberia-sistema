import { exigirCapacidad } from "@/server/auth/paginas";
import { WhatsappWizard } from "@/components/settings/whatsapp-wizard";

export const dynamic = "force-dynamic";

export default async function WhatsappSettingsPage() {
  // Parte 4 — sin el módulo en el plan, esta pantalla no existe.
  await exigirCapacidad("config.whatsapp");
  return <WhatsappWizard />;
}
