import {notFound,redirect} from "next/navigation";
import {simuladorHabilitado} from "@/server/barberia/agente";
import {getSessionOrNull} from "@/lib/auth/session";
import {canConfigure} from "@/lib/auth/roles";
import {BarberiaSimulator} from "@/components/barberia-simulator";
export const dynamic="force-dynamic";
export default async function Simulator(){if(!simuladorHabilitado())notFound();const actor=await getSessionOrNull();if(!actor)redirect("/login");if(!canConfigure(actor.role))notFound();return <BarberiaSimulator/>;}