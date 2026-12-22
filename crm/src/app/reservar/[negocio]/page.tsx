import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReservarCliente } from "@/components/reservar/reservar-cliente";
import { negocioWeb } from "@/server/barberia/reservas-web";

/**
 * Parte 5 — La página pública de reservas del negocio. Sin sesión. Existe
 * solo si el plan tiene «Reservas por la página» y la agenda está activa.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ negocio: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const negocio = await negocioWeb((await params).negocio);
  return negocio ? { title: `Reservar en ${negocio.nombre}`, robots: { index: false } } : {};
}

export default async function ReservarPage({ params }: Props) {
  const negocio = await negocioWeb((await params).negocio);
  if (!negocio) notFound();
  return <ReservarCliente negocio={negocio} />;
}
