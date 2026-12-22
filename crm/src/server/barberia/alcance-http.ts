import { alcanceDe, dentroDelAlcance, type Alcance } from "@/lib/auth/permisos";
import type { SessionContext } from "@/lib/auth/session";
import type { CatalogoDto } from "@/lib/barberia-catalogo";
import type { HorariosDto } from "@/lib/barberia-horarios";
import { politicaEquipo } from "@/server/equipo/politica";
import { comoOcupado, type listarReservas } from "./reservas-queries";

/**
 * Parte 3 — Lo que la API de la agenda le muestra a cada quien. Dueño,
 * administración y recepción: todo. Un profesional: lo suyo; con «ver la
 * grilla de los demás» encendido, también las columnas de los demás, pero
 * sus turnos llegan como bloques «Ocupado» (`comoOcupado`).
 */
export type ContextoAlcance = { alcance: Alcance; verOtros: boolean };

export async function contextoAlcance(actor: SessionContext): Promise<ContextoAlcance> {
  const alcance = alcanceDe(actor);
  if (alcance.tipo === "negocio") return { alcance, verOtros: false };
  return { alcance, verOtros: (await politicaEquipo(actor.organizationId)).professionalsSeeOthers };
}

const propio = (ctx: ContextoAlcance, professionalId: string | null) =>
  ctx.alcance.tipo === "negocio" || ctx.verOtros || dentroDelAlcance(ctx.alcance, professionalId);

export function recortarCatalogo<T extends CatalogoDto>(cat: T, ctx: ContextoAlcance): T {
  if (ctx.alcance.tipo === "negocio" || ctx.verOtros) return cat;
  return {
    ...cat,
    professionals: cat.professionals.filter((p) => propio(ctx, p.id)),
    assignments: cat.assignments.filter((a) => propio(ctx, a.professionalId)),
  };
}

export function recortarHorarios<T extends HorariosDto>(h: T, ctx: ContextoAlcance): T {
  if (ctx.alcance.tipo === "negocio" || ctx.verOtros) return h;
  return {
    ...h,
    professionals: h.professionals.filter((p) => propio(ctx, p.id)),
    exceptions: h.exceptions.filter((e) => e.professionalId === null || propio(ctx, e.professionalId)),
  };
}

type Agenda = Awaited<ReturnType<typeof listarReservas>>;
export function recortarAgenda(a: Agenda, ctx: ContextoAlcance): Agenda {
  if (ctx.alcance.tipo === "negocio") return a;
  let ocultos = 0;
  const bookings = a.bookings.flatMap((b) => {
    if (dentroDelAlcance(ctx.alcance, b.professionalId)) return [b];
    if (!ctx.verOtros) return [];
    // Un bloqueo ajeno también es solo «Ocupado»: su motivo es del equipo.
    return [comoOcupado(b, ocultos++)];
  });
  return { ...a, bookings };
}
