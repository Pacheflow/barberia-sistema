import { checkRateLimit } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { withAuth, apiError } from "@/lib/api";
import { alcanceDe, puede } from "@/lib/auth/permisos";
import { CatalogoError } from "@/lib/barberia-error";
import { walkInInput, inicioInput, ampliacionInput, corregirResultadoInput, cobrarInput, corregirPagoInput, anularPagoInput, resumenInput } from "@/lib/barberia-gestion";
import { crearSinTurno, iniciarAtencion, ampliarAtencion, corregirResultado } from "./atenciones";
import { cobrar, editarCobro, historialCobro } from "./cobros";
import { resumenGestion } from "./estadisticas";
import { catalogoEnabled } from "./http";
export type RutaGestion = "walk-ins" | "start" | "extend" | "correct-outcome" | "payment" | "payment-edit" | "payment-void" | "payment-history" | "summary";
export function gestionHandler(route: RutaGestion, id?: string) {
    return async (req: Request) => {
        if (!catalogoEnabled())
            return new Response(null, { status: 404 });
        return withAuth(async (actor) => {
            // Parte 3 — atender, finalizar y cobrar: todo el equipo, cada quien en su alcance.
            if (!puede(actor.role, "agenda.operar"))
                return apiError(403, "forbidden", "Tu rol no tiene acceso a atenciones ni cobros");
            const origin = req.headers.get("origin");
            if (req.method !== "GET" && origin && origin !== new URL(process.env.APP_BASE_URL || req.url).origin)
                return apiError(403, "forbidden", "Origen no permitido");
            if (req.method !== "GET" && !checkRateLimit("barberia:" + actor.organizationId + ":" + actor.userId, { windowMs: 60000, max: 120 }).allowed)
                return apiError(429, "rate_limited", "Demasiadas operaciones. Espera un minuto y conserva la clave para reintentar.");
            try {
                if (id && id.length > 100)
                    return apiError(404, "not_found", "Referencia no encontrada");
                if (route === "summary") {
                    // Los números de todo el negocio, solo dueño y administración;
                    // un profesional ve los suyos; recepción, ninguno.
                    const alcance = alcanceDe(actor), todo = puede(actor.role, "estadisticas");
                    if (!todo && !(alcance.tipo === "profesional" && alcance.professionalId))
                        return apiError(403, "forbidden", "Tu rol no ve los números del negocio");
                    const input = resumenInput.parse(Object.fromEntries(new URL(req.url).searchParams));
                    return Response.json(todo ? await resumenGestion(actor.organizationId, input) : await resumenGestion(actor.organizationId, input, new Date(), alcance.tipo === "profesional" ? alcance.professionalId! : undefined));
                }
                if (route === "payment-history")
                    return Response.json(await historialCobro(actor.organizationId, id!, alcanceDe(actor)));
                let body: unknown;
                try {
                    body = await req.json();
                }
                catch {
                    return apiError(422, "invalid_body", "Envía JSON válido");
                }
                // Compatibilidad con F3: operationKey en cuerpo; el encabezado, si existe, debe coincidir.
                const header = req.headers.get("idempotency-key");
                if (header && (!body || typeof body !== "object" || !("operationKey" in body) || body.operationKey !== header))
                    return apiError(422, "invalid_key", "La clave de operación no coincide");
                if (route === "walk-ins")
                    return Response.json(await crearSinTurno(actor, walkInInput.parse(body)), { status: 201 });
                if (route === "start")
                    return Response.json(await iniciarAtencion(actor, id!, inicioInput.parse(body)));
                if (route === "extend")
                    return Response.json(await ampliarAtencion(actor, id!, ampliacionInput.parse(body)));
                if (route === "correct-outcome")
                    return Response.json(await corregirResultado(actor, id!, corregirResultadoInput.parse(body)));
                if (route === "payment")
                    return Response.json(await cobrar(actor, id!, cobrarInput.parse(body)), { status: 201 });
                if (route === "payment-edit")
                    return Response.json(await editarCobro(actor, id!, corregirPagoInput.parse(body), "correct"));
                if (route === "payment-void")
                    return Response.json(await editarCobro(actor, id!, anularPagoInput.parse(body), "void"));
                return apiError(405, "method_not_allowed", "Operación no permitida");
            }
            catch (e) {
                if (e instanceof ZodError)
                    return apiError(422, "invalid_body", e.issues.map(i => i.message).join("; "));
                if (e instanceof CatalogoError)
                    return apiError(e.status, e.code, e.message);
                throw e;
            }
        })();
    };
}
