import { notFound } from "next/navigation";
import { metaSimuladorHabilitado } from "@/server/barberia/meta-simulador";
import { BarberiaMetaSimulator } from "@/components/barberia-meta-simulator";
export const dynamic = "force-dynamic";
export default function MetaQaPage() { if (!metaSimuladorHabilitado()) notFound(); return <BarberiaMetaSimulator/>; }
