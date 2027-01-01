import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { withAuth, apiError } from "@/lib/api";
import { checkRateLimit } from "@/lib/rate-limit";
import { getDb, schema } from "@/lib/db";
import { CatalogoError } from "@/lib/barberia-error";
import { resumenInput } from "@/lib/barberia-gestion";
import { anularGastoInput, cierreInput, gastoInput } from "@/lib/barberia-finanzas";
import { catalogoEnabled } from "./http";
import { accesoFinanzas, anularGasto, cerrarCaja, crearGasto, resumenFinanzas, vistaCarga, type ActorFinanzas } from "./finanzas";

/**
 * Parte 6 — Las rutas de Finanzas. Sin el módulo en el plan, o sin acceso
 * por rol, 404: lo que no está no existe (tampoco por URL directa).
 *
 * - `resumen` (GET): dueño y administración, todo; Recepción habilitada, sus
 *   gastos de hoy y desde cuándo está abierta la caja.
 * - `gasto` (POST): los dos.
 * - `anular` (POST): solo dueño y administración.
 * - `cerrar` (POST): los dos; Recepción, a ciegas.
 */
export type RutaFinanzas = "resumen" | "gasto" | "anular" | "cerrar";

/** `id`: el gasto, solo en `anular` (lo pasa la ruta, como en `gestionHandler`). */
export function finanzasHandler(ruta: RutaFinanzas, id?: string) {
  return async (req: Request) => {
    if (!catalogoEnabled()) return new Response(null, { status: 404 });
    return withAuth(async (session) => {
      const acceso = await accesoFinanzas(session);
      if (!acceso || (ruta === "anular" && acceso !== "total")) return new Response(null, { status: 404 });
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        if (origin && origin !== new URL(process.env.APP_BASE_URL || req.url).origin) return apiError(403, "forbidden", "Origen no permitido");
        if (!checkRateLimit("finanzas:" + session.organizationId + ":" + session.userId, { windowMs: 60000, max: 60 }).allowed)
          return apiError(429, "rate_limited", "Demasiadas operaciones. Esperá un minuto.");
      }
      try {
        if (ruta === "resumen") {
          if (acceso === "carga") return Response.json({ modo: "carga", ...(await vistaCarga(await actorDe(session))) });
          const input = resumenInput.parse(Object.fromEntries(new URL(req.url).searchParams));
          return Response.json({ modo: "total", ...(await resumenFinanzas(session.organizationId, input)) });
        }
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return apiError(422, "invalid_body", "Mandá JSON válido");
        }
        const actor = await actorDe(session);
        if (ruta === "gasto") {
          const r = await crearGasto(actor, gastoInput.parse(body));
          return Response.json({ gasto: r.gasto }, { status: r.creado ? 201 : 200 });
        }
        if (ruta === "anular") {
          if (!id || id.length > 100) return apiError(404, "not_found", "Ese gasto no existe");
          return Response.json(await anularGasto(actor, id, anularGastoInput.parse(body)));
        }
        return Response.json(await cerrarCaja(actor, cierreInput.parse(body), acceso === "carga"), { status: 201 });
      } catch (e) {
        if (e instanceof ZodError) return apiError(422, "invalid_body", e.issues.map((i) => i.message).join("; "));
        if (e instanceof CatalogoError) return apiError(e.status, e.code, e.message);
        throw e;
      }
    })();
  };
}

async function actorDe(s: { organizationId: string; userId: string; role: string }): Promise<ActorFinanzas> {
  const [u] = await getDb().select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, s.userId));
  return { organizationId: s.organizationId, userId: s.userId, role: s.role, name: u?.name?.trim() || "Sin nombre" };
}
