import {InicioBarberia} from "@/components/bookings/inicio-barberia";
import {getBranding} from "@/server/branding";
import {vocabularioDe} from "@/lib/vocabulario";
import {puede} from "@/lib/auth/permisos";
import {catalogoEnabled} from "@/server/barberia/http";
import {diaLocal} from "@/server/barberia/disponibilidad";
import { redirect } from "next/navigation";
import { getSessionOrNull, sesionDeAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * La raíz decide a dónde se entra: en modo agendamiento, el Inicio; si no,
 * la Bandeja (o Contactos para quien no atiende WhatsApp). Sin sesión,
 * `/inbox` manda al login.
 *
 * Parte 2 — Vive dentro de `(app)`: el marco (menú, SSE, no leídos) ya no se
 * desmonta y vuelve a montar cada vez que se entra o se sale de Inicio. Antes
 * importaba el layout a mano y era otro árbol para React.
 */
export default async function Home() {
  const session = await getSessionOrNull();
  // Parte 3 — Inicio para todo el equipo; qué muestra depende del rol.
  if (session && catalogoEnabled() && puede(session.role, "agenda.operar")) {
    const [usuario, branding] = await Promise.all([sesionDeAuth(), getBranding(session.organizationId)]);
    const modo = puede(session.role, "inicio.montos") ? "negocio" : puede(session.role, "agenda.todas") ? "recepcion" : "profesional";
    return <InicioBarberia initialDate={diaLocal(new Date(), "America/Asuncion")} nombre={usuario?.user.name} vocabulario={vocabularioDe(branding.rubro)} modo={modo} />;
  }
  redirect(!session || puede(session.role, "whatsapp") ? "/inbox" : "/contacts");
}
