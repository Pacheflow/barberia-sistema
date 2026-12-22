import { and, eq } from "drizzle-orm";
import { CambioDeContrasenaPendiente, requireSession, UnauthorizedError } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { subscribe } from "@/server/events/bus";
import { eventoVisiblePara, type VisorSse } from "@/server/events/visibilidad";
import { politicaEquipo } from "@/server/equipo/politica";

/**
 * Canal SSE de la bandeja (contrato sse.md).
 * Headers exactos + heartbeat ~25s para sobrevivir detrás de Caddy/Traefik.
 * El servidor no garantiza replay: el cliente hace catch-up con `since=`.
 *
 * Parte 3 — Abierto a todos los roles, con un filtro por evento
 * (`eventoVisiblePara`): cada quien recibe solo lo que su rol puede ver. Si a
 * la persona le cambian el rol o el acceso, su conexión se cierra
 * (`access.changed`) y al reconectar rige lo nuevo.
 */
export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;
const encoder = new TextEncoder();

export async function GET(req: Request) {
  let session;
  try {
    session = await requireSession();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return new Response("No autenticado", { status: 401 });
    }
    if (err instanceof CambioDeContrasenaPendiente) {
      return new Response("Cambio de contraseña pendiente", { status: 403 });
    }
    throw err;
  }
  const { organizationId } = session;
  const visor: VisorSse = {
    userId: session.userId,
    role: session.role,
    professionalId: session.professionalId ?? null,
    verOtros: session.role === "profesional" ? (await politicaEquipo(organizationId)).professionalsSeeOthers : false,
  };
  const profesionalDelTurno = async (bookingId: string) => {
    const b = schema.booking;
    const [row] = await getDb()
      .select({ professionalId: b.professionalId })
      .from(b)
      .where(and(eq(b.organizationId, organizationId), eq(b.id, bookingId)));
    return row?.professionalId ?? null;
  };

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup?.();
        }
      };

      send(`: conectado\n\n`);

      const unsubscribe = subscribe(organizationId, (event) => {
        if (event.type === "access.changed") {
          if (event.data.userId === visor.userId) cleanup?.();
          return;
        }
        void eventoVisiblePara(visor, event, profesionalDelTurno)
          .then((visible) => {
            if (!visible) return;
            send(
              `event: ${event.type}\n` +
                `id: ${Date.now()}\n` +
                `data: ${JSON.stringify(event.data)}\n\n`
            );
          })
          .catch(() => {
            // Sin poder decidir, no se envía: el cliente se pone al día al reconectar.
          });
      });

      const heartbeat = setInterval(() => send(`: ping\n\n`), HEARTBEAT_MS);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // ya cerrado
        }
      };

      req.signal.addEventListener("abort", () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
