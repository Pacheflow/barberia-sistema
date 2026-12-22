import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReservarCliente } from "@/components/reservar/reservar-cliente";
import { clienteWeb, negocioWeb } from "@/server/barberia/reservas-web";

/**
 * Parte 5 — La página pública de reservas del negocio. Sin sesión. Existe
 * solo si el plan tiene «Reservas por la página» y la agenda está activa.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ negocio: string }>; searchParams: Promise<{ c?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const negocio = await negocioWeb((await params).negocio);
  return negocio ? { title: `Reservar en ${negocio.nombre}`, robots: { index: false } } : {};
}

export default async function ReservarPage({ params, searchParams }: Props) {
  const slug = (await params).negocio;
  const negocio = await negocioWeb(slug);
  if (!negocio) notFound();
  // Desde WhatsApp (`?c=`): el nombre y el celular ya vienen; un enlace vencido se ignora.
  const c = (await searchParams).c;
  const cliente = await clienteWeb(slug, typeof c === "string" ? c : undefined);
  return <ReservarCliente negocio={negocio} cliente={cliente} />;
}
