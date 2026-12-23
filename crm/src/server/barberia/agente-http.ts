import { ZodError } from "zod";
import { z } from "zod";
import { moduloApagado, tieneModulo } from "@/server/planes/modulos";
import { requireBotKey, resolveInstanceOrg } from "@/server/bot/auth";
import { apiError } from "@/lib/api";
import { CatalogoError } from "@/lib/barberia-error";
import { contextoCanal, consultaCanal, ofertaCanal, intencionCanal, ejecutarCanal, consumoCanal } from "@/lib/barberia-agent";
import { agenteHabilitado, catalogoAgente, disponibilidadAgente, ofertaAgente, reservasPropias, intencionAgente, consultarIntenciones, descartarIntencion, ejecutarIntencion, registrarConsumo, principal } from "./agente";
import { getDb, schema } from "@/lib/db";
import { enviarMenu } from "./menu-whatsapp";
import { scoped } from "@/lib/db/tenant";
import { eq } from "drizzle-orm";
const AGENDAR_EN_CHAT = new Set(["availability", "offers", "intents", "create", "reschedule", "cancel", "operations"]);
export function agenteHandler(route: string, id?: string) {
    return async (req: Request) => {
        if (!agenteHabilitado())
            return new Response(null, { status: 404 });
        const denied = requireBotKey(req);
        if (denied)
            return denied;
        const org = await resolveInstanceOrg();
        if (!org)
            return apiError(409, "no_org", "Instalación no preparada");
        if (!(await tieneModulo(org, "whatsapp_ia")))
            return moduloApagado();
        // Parte 5 — Agendar dentro del chat es de Profesional en adelante. En
        // Medio la IA solo consulta (catálogo, horarios, sus turnos) y manda el menú.
        if (AGENDAR_EN_CHAT.has(route) && !(await tieneModulo(org, "reservar_en_chat")))
            return moduloApagado();
        try {
            if (req.method === "GET") {
                const c = contextoCanal.parse(Object.fromEntries(new URL(req.url).searchParams));
                if (route === "catalog" || route === "professionals") {
                    const data = await catalogoAgente(org, c.conversationId);
                    return Response.json(route === "catalog" ? data : { professionals: data.professionals, serverNow: data.serverNow });
                }
                if (route === "bookings" || route === "booking")
                    return Response.json(await reservasPropias(org, c.conversationId, id));
                if (route === "intents")
                    return Response.json(await consultarIntenciones(org, c.conversationId, id));
                if (route === "operations") {
                    await principal(org, c.conversationId);
                    const o = schema.barberAgendaOperation;
                    const [r] = await getDb().select({ type: o.operationType, result: o.result }).from(o).where(scoped(o.organizationId, org, eq(o.actorId, "nea:" + c.conversationId), eq(o.key, z.string().uuid().parse(id))));
                    if (!r)
                        return apiError(404, "not_found", "Operación no encontrada");
                    return Response.json({ operation: r });
                }
            }
            let raw: unknown;
            try {
                raw = await req.json();
            }
            catch {
                return apiError(422, "invalid_body", "JSON inválido");
            }
            if (route === "menu")
                return Response.json(await enviarMenu(org, contextoCanal.parse(raw).conversationId), { status: 201 });
            if (route === "availability")
                return Response.json(await disponibilidadAgente(org, consultaCanal.parse(raw)));
            if (route === "offers")
                return Response.json(await ofertaAgente(org, ofertaCanal.parse(raw)), { status: 201 });
            if (route === "intents") {
                if (raw && typeof raw === "object" && "action" in raw && raw.action === "discard") {
                    const v = z.object({ action: z.literal("discard"), conversationId: z.string().min(1).max(100), intentId: z.string().min(1).max(100) }).strict().parse(raw);
                    return Response.json(await descartarIntencion(org, v.conversationId, v.intentId));
                }
                return Response.json(await intencionAgente(org, intencionCanal.parse(raw)), { status: 201 });
            }
            if (route === "create" || route === "reschedule" || route === "cancel") {
                const v = ejecutarCanal.parse(raw);
                return Response.json(await ejecutarIntencion(org, v.conversationId, v.intentId, route, id), { status: route === "create" ? 201 : 200 });
            }
            if (route === "usage")
                return Response.json(await registrarConsumo(org, consumoCanal.parse(raw)), { status: 201 });
            return apiError(405, "method_not_allowed", "Operación no permitida");
        }
        catch (e) {
            if (e instanceof ZodError)
                return apiError(422, "invalid_body", e.issues.map(i => i.message).join("; "));
            if (e instanceof CatalogoError)
                return apiError(e.status, e.code, e.message);
            throw e;
        }
    };
}
