import { redirect } from "next/navigation";
import { getSessionOrNull } from "@/lib/auth/session";
import { permitido } from "@/lib/planes/modulos";
import { catalogoEnabled } from "@/server/barberia/http";
import { modulosDe } from "@/server/planes/modulos";

/** La primera pestaña de Configuración que este negocio y este rol tienen. */
export default async function SettingsPage() {
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  const modulos = await modulosDe(session.organizationId);
  if (permitido(session.role, "config.whatsapp", modulos)) redirect("/settings/whatsapp");
  redirect(catalogoEnabled() ? "/settings/barberos" : "/settings/branding");
}
