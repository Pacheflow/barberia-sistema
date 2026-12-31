import {catalogoEnabled} from "@/server/barberia/http";
import { redirect } from "next/navigation";
import { getSessionOrNull, sesionDeAuth } from "@/lib/auth/session";
import { aparienciaActual } from "@/server/apariencia";
import { getBranding } from "@/server/branding";
import { AppShell } from "@/components/app-shell";
import { PantallaCarga } from "@/components/pantalla-carga";
import { AvisosFlotantes } from "@/components/avisos-flotantes";
import { resolveCommit } from "@/lib/version";
import { agendaEnabled } from "@/server/agenda/flag";
import { enabledChannels } from "@/server/channels/enabled";
import { navKicker } from "@/lib/channels";
import { avisoIaDe } from "@/server/ai/aviso";
import { AvisoIaBanner } from "@/components/avisos/aviso-ia";
import { modulosDe } from "@/server/planes/modulos";
import { accesoFinanzas } from "@/server/barberia/finanzas";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  // Parte 2 — Lo que sigue no depende entre sí: va en paralelo (antes, cuatro
  // esperas en fila en cada navegación). La sesión de Better Auth ya está
  // memorizada por `getSessionOrNull`: no se vuelve a leer.
  const [branding, authSession, { apariencia }, aviso, modulos] = await Promise.all([
    getBranding(session.organizationId),
    sesionDeAuth(),
    // 062 — Para el botón de sol y luna: salta a la pareja del tema actual.
    aparienciaActual(session.organizationId),
    // El agente encendido y sin con qué pensar se ve desde fuera igual que un
    // bot roto. Se resuelve en el servidor y en el layout para que se vea desde
    // CUALQUIER pantalla, no solo desde el panel de un contacto (#85).
    avisoIaDe(session.organizationId),
    // Parte 4 — qué módulos tiene el plan del negocio (plan × rol en el menú).
    modulosDe(session.organizationId),
  ]);
  // Parte 6 — Recepción ve «Finanzas» solo si el dueño la habilitó (lo decide
  // una opción del negocio, no el rol): el menú lo recibe resuelto.
  const finanzasCarga = (await accesoFinanzas(session)) === "carga";

  return (
    <>
    {/* Brasa · Fase 5 — La primera entrada de la sesión (después del login). */}
    <PantallaCarga
      lugar="panel"
      branding={branding}
      subtitulo={branding.rubro === "barberia" ? "barber club" : branding.ciudad}
    />
    <AppShell
      branding={branding}
      userName={authSession?.user.name ?? "Usuario"}
      role={session.role}
      apariencia={apariencia}
      // Se resuelve aquí, en el servidor: el cliente no ve `SOURCE_COMMIT`.
      // Baja con su procedencia, para que la insignia no presente como
      // verificado un commit que no salió del build (#50).
      commit={resolveCommit()}
      // Qué módulos opcionales existen se decide en el servidor y baja por
      // prop, igual que los canales de la Bandeja. El nav es un componente de
      // cliente: no puede —ni debe— leer variables de entorno.
      agenda={agendaEnabled()} barberia={catalogoEnabled()} modulos={modulos} finanzasCarga={finanzasCarga}
      kicker={navKicker([...enabledChannels()])}
      aviso={<AvisoIaBanner aviso={aviso} />}
    >
      {children}
    </AppShell>
    {/* Fase 6 — Las confirmaciones cortas de todo el panel. */}
    <AvisosFlotantes />
    </>
  );
}
