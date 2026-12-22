import { notFound, redirect } from "next/navigation";
import { CatalogoClient } from "@/components/settings/catalogo-client";
import { getSessionOrNull } from "@/lib/auth/session";
import { canConfigure } from "@/lib/auth/roles";
import { catalogoEnabled } from "@/server/barberia/http";
export const dynamic = "force-dynamic";
export default async function CatalogoPage() {
  if (!catalogoEnabled()) notFound();
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  if (!canConfigure(session.role)) return <p role="alert">Solo el propietario o administrador puede gestionar el catálogo.</p>;
  return <CatalogoClient kind="professionals" />;
}
