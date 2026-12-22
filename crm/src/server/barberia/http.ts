import { apiError, parseBody, withAuth } from "@/lib/api";
import { puede } from "@/lib/auth/permisos";
import { contextoAlcance, recortarCatalogo } from "./alcance-http";
import { accesoSegunPerfil, perfilActivo } from "@/server/equipo/usuarios";
import { professionalInput, professionalEdit, serviceInput, serviceEdit } from "@/lib/barberia-catalogo";
import { CatalogoError, guardarProfesional, guardarServicio, listarCatalogo } from "./catalogo";
export function catalogoEnabled() { return process.env.BARBERIA_CATALOGO === "on"; }
export function catalogHandler(kind: "professional" | "service", operation: "read" | "create" | "edit", id?: string) {
  return async (req: Request): Promise<Response> => {
    if (!catalogoEnabled()) return new Response(null, {status: 404});
    return withAuth(async (session) => {
      // Parte 3 — leer el catálogo: todo el equipo (para reservar); cambiarlo: quien configura.
      if (!puede(session.role, operation === "read" ? "agenda.operar" : "config")) return apiError(403, "forbidden", "Solo el dueño o la administración puede gestionar el catálogo");
      if (operation !== "read") {
        const origin = req.headers.get("origin");
        if (origin && origin !== new URL(process.env.APP_BASE_URL || req.url).origin) return apiError(403, "forbidden", "Origen de solicitud no permitido");
      }
      try {
        if (operation === "read") return Response.json(recortarCatalogo(await listarCatalogo(session.organizationId), await contextoAlcance(session)));
        if (operation === "edit" && (!id || id.length > 100)) return apiError(404, "not_found", "Registro no encontrado");
        let saved: string;
        if (kind === "professional") {
          const parsed = await parseBody(req, operation === "edit" ? professionalEdit : professionalInput);
          if (!parsed.ok) return parsed.response;
          const expected = "expectedVersion" in parsed.data ? Number(parsed.data.expectedVersion) : undefined;
          const {name, active, serviceIds} = operation === "edit" ? professionalEdit.parse(parsed.data) : professionalInput.parse(parsed.data);
          // Parte 3 — el acceso de su cuenta sigue al perfil: desactivado, queda afuera en el pedido siguiente.
          const antes = operation === "edit" && id ? await perfilActivo(session.organizationId, id) : null;
          saved = await guardarProfesional(session.organizationId, {name, active, serviceIds}, id, expected);
          if (operation === "edit" && typeof active === "boolean") await accesoSegunPerfil(session, saved, active, antes);
        } else {
          const parsed = await parseBody(req, operation === "edit" ? serviceEdit : serviceInput);
          if (!parsed.ok) return parsed.response;
          const expected = "expectedVersion" in parsed.data ? Number(parsed.data.expectedVersion) : undefined;
          const {name, active, description, priceAmount, durationMinutes, bufferAfterMinutes, countsAsHaircut, isComplimentary, professionalIds} = operation === "edit" ? serviceEdit.parse(parsed.data) : serviceInput.parse(parsed.data);
          saved = await guardarServicio(session.organizationId, {name, active, description, priceAmount, durationMinutes, bufferAfterMinutes, countsAsHaircut, isComplimentary, professionalIds}, id, expected);
        }
        return Response.json({id: saved, ...await listarCatalogo(session.organizationId)}, {status: operation === "create" ? 201 : 200});
      } catch (error) {
        if (error instanceof CatalogoError) return apiError(error.status, error.code, error.message);
        throw error;
      }
    })();
  };
}
