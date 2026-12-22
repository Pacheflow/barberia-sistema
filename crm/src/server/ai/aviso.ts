import { getBrainHealth } from "@/server/bot/status";
import { despachoActivo, urlSaludCerebro } from "@/server/brains/config";
import type { BrainHealthDto } from "@/lib/brain-status";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { estadoIaDe, mensajeDeEstado } from "@/lib/ai/provider";

/**
 * ¿Hay que avisarle al dueño de que su agente no puede contestar?
 * (puerto de `aviso-ia` de Vocero Cloud, issue #85)
 *
 * El caso que esto cierra: una organización con el agente encendido y sin
 * proveedor de IA (o con la llave rechazada). El mensaje entra, el turno no
 * tiene con qué pensar y la conversación se queda en la bandeja. Desde fuera
 * se ve exactamente igual que un bot roto — y el único sitio donde se
 * explicaba era un recuadro dentro del panel de UN contacto.
 *
 * Se exige que el agente esté ENCENDIDO: sin IA y con el agente apagado no
 * hay nada que avisar. Lo que se señala es la contradicción.
 */
export type AvisoIa = { mensaje: string; accion: string; href?: string } | null;

export function avisoCerebro(health: BrainHealthDto | null): AvisoIa | undefined {
  if (!health?.reachable) return { mensaje: "No se pudo comprobar la conexión con Nea. Las conversaciones requieren revisión del equipo; este estado no confirma ninguna reserva.", accion: "Revisar el agente", href: "/agent" };
  if (health.simulation) return { mensaje: "Nea está conectado con un proveedor de pruebas. Esto no valida IA ni WhatsApp reales.", accion: "Revisar el agente", href: "/agent" };
  if (health.llm === "propia") return null;
  if (health.llm === "crm") return undefined;
  return { mensaje: "El cerebro está conectado, pero no informa qué proveedor utiliza. Revisá su configuración antes de activar atención real.", accion: "Revisar el agente", href: "/agent" };
}

export async function avisoIaDe(organizationId: string): Promise<AvisoIa> {
  const estado = await estadoIaDe(organizationId);

  const db = getDb();
  const filas = await db
    .select({ enabled: schema.agentProfile.enabled })
    .from(schema.agentProfile)
    .where(scoped(schema.agentProfile.organizationId, organizationId))
    .limit(1);
  if (!filas[0]?.enabled) return null;

  if (despachoActivo()) {
    const aviso = avisoCerebro(await getBrainHealth(urlSaludCerebro() ?? undefined));
    if (aviso !== undefined) return aviso;
  }
  if (estado.activa) return null;
  const mensaje = mensajeDeEstado(estado);
  if (!mensaje) return null;

  return {
    mensaje,
    // Sin configurar se va a pegar la llave; pausada, a revisar la conexión.
    // Las dos acaban en la misma pantalla, y decirlo evita el «¿y dónde?».
    accion:
      estado.motivo === "sin_configurar"
        ? "Configurar la IA"
        : "Revisar mi conexión",
  };
}
