import { notFound, redirect } from "next/navigation";
import { HorariosClient } from "@/components/settings/horarios-client";
import { getSessionOrNull } from "@/lib/auth/session";
import { canConfigure } from "@/lib/auth/roles";
import { catalogoEnabled } from "@/server/barberia/http";
import { EnlaceReservas } from "@/components/settings/enlace-reservas";
import { enlacePagina } from "@/server/barberia/reservas-web";
export const dynamic = "force-dynamic";
export default async function CatalogoPage() {
  if (!catalogoEnabled()) notFound();
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  if (!canConfigure(session.role)) return <p role="alert">Solo el propietario o administrador puede gestionar el catálogo.</p>;
  const pagina = await enlacePagina(session.organizationId);
  return <>{pagina && <EnlaceReservas url={pagina.url} activa={pagina.activa} />}<HorariosClient /></>;
}
