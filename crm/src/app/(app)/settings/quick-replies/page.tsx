import { exigirCapacidad } from "@/server/auth/paginas";
import { QuickRepliesClient } from "@/components/settings/quick-replies-client";

export const dynamic = "force-dynamic";

export default async function QuickRepliesSettingsPage() {
  // Parte 4 — sin el módulo en el plan, esta pantalla no existe.
  await exigirCapacidad("whatsapp");
  return <QuickRepliesClient />;
}
