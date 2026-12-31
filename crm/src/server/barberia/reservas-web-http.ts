import { ZodError } from "zod";
import { apiError } from "@/lib/api";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { CatalogoError } from "@/lib/barberia-error";
import {
  cancelarWeb,
  consultaCambioWeb,
  consultaWeb,
  moverWeb,
  ofertaCambioWeb,
  ofertaWeb as ofertaWebInput,
  reservaWeb,
} from "@/lib/reservas-web";
import {
  cancelarTurnoWeb,
  horariosCambio,
  horariosWeb,
  moverTurnoWeb,
  ofertaCambio,
  ofertaWeb,
  reservarWeb,
  verTurno,
} from "./reservas-web";

/**
 * Parte 5 — La API pública de `/reservar/{negocio}`. Sin sesión: la puerta
 * es el negocio (404 si no tiene reservas por la página) y, para gestionar,
 * el enlace firmado del turno. Límite por IP: consultar es barato; reservar,
 * mover y cancelar, bastante menos.
 */
export type RutaWeb = "horarios" | "ofertas" | "reservas" | "turno" | "turno-horarios" | "turno-ofertas" | "mover" | "cancelar";

const CONSULTAS = { windowMs: 60_000, max: 60 };
const ESCRITURAS = { windowMs: 10 * 60_000, max: 20 };

export function reservasWebHandler(ruta: RutaWeb) {
  return async (req: Request, ctx: { params: Promise<{ negocio: string; token?: string }> }): Promise<Response> => {
    const { negocio, token } = await ctx.params;
    const ip = clientIp(req.headers);
    const escribe = ruta === "reservas" || ruta === "mover" || ruta === "cancelar";
    if (!checkRateLimit(`reservar:${escribe ? "w" : "r"}:${ip}`, escribe ? ESCRITURAS : CONSULTAS).allowed)
      return apiError(429, "rate_limited", "Demasiados intentos. Esperá un momento y volvé a probar.");
    if (req.method !== "GET") {
      const origin = req.headers.get("origin");
      const permitidos = [process.env.APP_BASE_URL || req.url, process.env.RESERVAS_BASE_URL].filter((u): u is string => !!u).map(u => new URL(u).origin);
      if (origin && !permitidos.includes(origin)) return apiError(403, "forbidden", "Origen de solicitud no permitido");
    }
    try {
      if (ruta === "turno") return Response.json(await verTurno(negocio, token ?? ""));
      let body: unknown;
      try { body = await req.json(); } catch { return apiError(422, "invalid_body", "Envía JSON válido"); }
      switch (ruta) {
        case "horarios": return Response.json({ horarios: await horariosWeb(negocio, consultaWeb.parse(body)) });
        case "ofertas": return Response.json(await ofertaWeb(negocio, ofertaWebInput.parse(body)), { status: 201 });
        case "reservas": return Response.json(await reservarWeb(negocio, reservaWeb.parse(body)), { status: 201 });
        case "turno-horarios": return Response.json({ horarios: await horariosCambio(negocio, token ?? "", consultaCambioWeb.parse(body)) });
        case "turno-ofertas": return Response.json(await ofertaCambio(negocio, token ?? "", ofertaCambioWeb.parse(body)), { status: 201 });
        case "mover": return Response.json({ turno: await moverTurnoWeb(negocio, token ?? "", moverWeb.parse(body)) });
        case "cancelar": return Response.json({ turno: await cancelarTurnoWeb(negocio, token ?? "", cancelarWeb.parse(body)) });
      }
    } catch (e) {
      if (e instanceof ZodError) return apiError(422, "invalid_body", e.issues.map(i => i.message).join("; "));
      if (e instanceof CatalogoError) return apiError(e.status, e.code, mensajeCliente(e));
      throw e;
    }
  };
}

/** Los mensajes del motor hablan al equipo; acá habla el cliente. */
function mensajeCliente(e: CatalogoError): string {
  switch (e.code) {
    case "slot_taken":
    case "offer_changed":
    case "offer_expired":
    case "offer_consumed":
    case "invalid_offer":
      return "Ese horario se acaba de ocupar. Elegí otro, por favor.";
    case "version_conflict":
      return "Tu turno cambió hace un momento. Actualizá la página para ver cómo quedó.";
    case "outside_horizon":
      return "Ese día está fuera del plazo para reservar.";
    case "inactive_service":
      return "Ese servicio ya no está disponible.";
    case "agenda_not_active":
    case "forbidden":
      return "Esta página de reservas no está disponible.";
    case "idempotency_conflict":
      return "Ya recibimos esta operación con otros datos. Actualizá la página.";
    default:
      return e.message;
  }
}
