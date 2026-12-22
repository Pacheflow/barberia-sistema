import { AgendaBarberiaClient } from "@/components/bookings/agenda-barberia-client";
import { getBranding } from "@/server/branding";
import { vocabularioDe } from "@/lib/vocabulario";
import { catalogoEnabled } from "@/server/barberia/http"; import { leerHorarios } from "@/server/barberia/horarios"; import { puede } from "@/lib/auth/permisos"; import { politicaEquipo } from "@/server/equipo/politica"; import { BUSQUEDA_PROFESIONAL } from "@/server/barberia/reservas-queries"; import { diaLocal } from "@/server/barberia/disponibilidad";
import { notFound, redirect } from "next/navigation";
import { getSessionOrNull } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/time/calendar";
import { agendaEnabled } from "@/server/agenda/flag";

export const dynamic = "force-dynamic";

type Params = { profesional?:string; vista?: string; fecha?: string; desde?: string; hasta?: string };

/**
 * 215 — Citas en calendario. La vista y la fecha viven en la URL
 * (`?vista=semana&fecha=2026-09-18`, o `desde`/`hasta` en la Lista) para que
 * recargar o compartir el enlace abra en el mismo sitio.
 *
 * "Hoy" se decide aquí, en la zona del NEGOCIO: el navegador de quien mira
 * puede estar en otra.
 */
export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  // Sin la bandera esta pantalla no existe en esta instancia.
  if (!agendaEnabled()) notFound();
  const session = await getSessionOrNull();
  if (!session) redirect("/login");

  if(catalogoEnabled()){
    const h=await leerHorarios(session.organizationId);
    if(h.policy.mode!=="legacy"){
      // Parte 3 — la agenda es de todo el equipo; un profesional ve la suya.
      if(!puede(session.role,"agenda.operar"))notFound();
      const verOtros=!puede(session.role,"agenda.todas")&&(await politicaEquipo(session.organizationId)).professionalsSeeOthers;
      const permisos={todas:puede(session.role,"agenda.todas"),bloquear:puede(session.role,"agenda.bloquear"),configurar:puede(session.role,"config"),professionalId:session.professionalId??null,verOtros,...(puede(session.role,"clientes.todos")?{}:{minimoBusqueda:BUSQUEDA_PROFESIONAL.minimo})};
      const p=await searchParams;return <AgendaBarberiaClient initialDate={isIsoDate(p.fecha)?p.fecha:diaLocal(new Date(),h.policy.timezone)} initialView={p.vista==="semana"||p.vista==="lista"?p.vista:"dia"} initialProfessional={permisos.todas||verOtros?p.profesional??"":""} permisos={permisos} vocabulario={vocabularioDe((await getBranding(session.organizationId)).rubro)}/>;
    }
  }
  // La agenda vieja de Vocero se podó: sin modo agendamiento (o con datos de
  // la agenda vieja sin transición) esta pantalla no existe.
  notFound();
}
