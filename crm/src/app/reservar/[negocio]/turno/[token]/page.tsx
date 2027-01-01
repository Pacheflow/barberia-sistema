import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReservarCliente } from "@/components/reservar/reservar-cliente";
import { CatalogoError } from "@/lib/barberia-error";
import { negocioWeb, verTurno } from "@/server/barberia/reservas-web";

/**
 * Parte 5 — «Tu turno»: el enlace firmado que recibe quien reservó. Desde
 * acá se cambia o se cancela hasta 2 horas antes.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ negocio: string; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const negocio = await negocioWeb((await params).negocio);
  return negocio ? { title: `Tu turno en ${negocio.nombre}`, robots: { index: false } } : {};
}

export default async function TurnoPage({ params }: Props) {
  const { negocio: slug, token } = await params;
  const negocio = await negocioWeb(slug);
  if (!negocio) notFound();
  const turno = await verTurno(slug, token).catch((e: unknown) => {
    if (e instanceof CatalogoError && e.status === 404) return null;
    throw e;
  });
  if (!turno) notFound();
  return <ReservarCliente negocio={negocio} enlace={token} turno={turno} />;
}
