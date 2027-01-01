import { notFound } from "next/navigation";
import { PlataformaClient } from "@/components/settings/plataforma-client";
import { superadminActual } from "@/server/planes/superadmin";

export const dynamic = "force-dynamic";

/** Parte 4 — Plataforma: planes y negocios. Solo superadmin (`SUPERADMIN_EMAILS`); para el resto no existe. */
export default async function PlataformaPage() {
  if (!(await superadminActual())) notFound();
  return <PlataformaClient />;
}
