import {
  CalendarDays,
  ChartColumn,
  FlaskConical,
  House,
  Inbox,
  MessageCircle,
  Settings,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { canConfigure } from "@/lib/auth/roles";
import { puede, rolLegible as rolLegibleDePermisos } from "@/lib/auth/permisos";
import { permitido } from "@/lib/planes/modulos";

/**
 * #87 — El modelo del menú, separado del componente que lo pinta.
 *
 * Qué entradas existen lo deciden dos cosas que el nav de cliente no puede
 * leer solo: las banderas de la instancia (`AGENDA`, `CHANNELS`, `ATRIBUCION`,
 * que bajan por prop desde el servidor) y el rol de quien mira. Tenerlo aquí,
 * sin React, deja que una prueba unitaria afirme qué aparece y qué no sin
 * dibujar nada.
 */

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Muestra el contador de no leídos (solo la Bandeja). */
  badge?: boolean;
};

export type NavGroup = {
  /** Encabezado pequeño; sin él, el grupo es una entrada suelta. */
  title?: string;
  items: NavItem[];
};

/** La única entrada que va abajo, separada del resto. */
export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Ajustes",
  icon: Settings,
};

/**
 * Grupos de la barra lateral, en el orden en que se leen: lo que se atiende
 * cada día, lo que configura al agente y, al final, cómo va el negocio.
 */
export function appNavGroups({
  agenda = false,
  barberia = false,
  role,
  modulos,
}: {
  /** Parte 4 — los módulos del plan del negocio (plan × rol). */
  modulos?: readonly string[];
  /** 015 — "Citas" solo existe si esta instancia encendió la agenda. */
  agenda?: boolean;
  barberia?: boolean;
  /** #86 — La guía de inicio solo para quien puede configurar. */
  role?: string | null;
}): NavGroup[] {
  // Parte 3 — lo que el rol no puede usar no aparece.
  const trabajo: NavItem[] = [
    ...(permitido(role, "whatsapp", modulos) ? [{ href: "/inbox", label: "Bandeja", icon: Inbox, badge: true }] : []),
    ...(puede(role, "agenda.operar") ? [{ href: "/contacts", label: "Contactos", icon: Users }] : []),
  ];
  if(barberia&&canConfigure(role))trabajo.unshift({href:"/",label:"Inicio",icon:ChartColumn});
  // Citas va después de Contactos: es el paso siguiente de un trato, no una
  // sección aparte.
  // La agenda clásica no tiene alcance por profesional: es de quien ve todas.
  if (agenda && puede(role, "agenda.todas")) trabajo.push({ href: "/bookings", label: "Citas", icon: CalendarDays });

  const agente: NavItem[] = [];
  // Parte 4 — Agente y Laboratorio son del módulo de IA del plan.
  if (permitido(role, "config.ia", modulos)) {
    agente.push(
      { href: "/agent", label: "Agente", icon: Sparkles },
      { href: "/lab", label: "Laboratorio", icon: FlaskConical }
    );
  }

  return [
    { title: "Trabajo", items: trabajo },
    ...(agente.length ? [{ title: "Agente", items: agente }] : []),
  ];
}

/**
 * Piedra — La navegación del modo agendamiento (barbería y demás rubros):
 * cuatro entradas y Configuración abajo. Pipeline, Laboratorio, Agente,
 * Resultados y la guía de inicio siguen existiendo (su ruta responde), solo
 * que no se ofrecen en el menú.
 *
 * Parte 3 — Por rol (ver `src/lib/auth/permisos.ts`):
 * - dueño y administración: Inicio, Agenda, Clientes, WhatsApp y Configuración;
 * - recepción: Inicio (los turnos del día), Agenda, Clientes, WhatsApp y «Mi perfil»;
 *   Finanzas solo si el dueño la habilitó (Parte 6);
 * - profesional: Inicio, «Mi agenda», «Mis clientes» y «Mi perfil».
 */
export function agendaNav({
  agenda = false,
  role,
  clientes = "Clientes",
  modulos,
  finanzasCarga = false,
}: {
  /** Parte 4 — los módulos del plan del negocio (plan × rol). */
  modulos?: readonly string[];
  agenda?: boolean;
  role?: string | null;
  /** Fase 5 — el nombre de quien viene, según el rubro. */
  clientes?: string;
  /** Parte 6 — Recepción habilitada por el dueño para cargar gastos y cerrar la caja. */
  finanzasCarga?: boolean;
}): { principales: NavItem[]; ajustes: NavItem } {
  const principales: NavItem[] = [];
  const todo = puede(role, "agenda.todas");
  if (puede(role, "agenda.operar")) principales.push({ href: "/", label: "Inicio", icon: House });
  if (agenda && puede(role, "agenda.operar")) principales.push({ href: "/bookings", label: todo ? "Agenda" : "Mi agenda", icon: CalendarDays });
  if (puede(role, "agenda.operar")) principales.push({ href: "/contacts", label: puede(role, "clientes.todos") ? clientes : `Mis ${clientes.toLowerCase()}`, icon: UserRound });
  if (permitido(role, "whatsapp", modulos)) principales.push({ href: "/inbox", label: "WhatsApp", icon: MessageCircle, badge: true });
  // Parte 6 — Finanzas: dueño y administración con el módulo; Recepción, si el dueño la habilitó.
  if (permitido(role, "finanzas.ver", modulos) || finanzasCarga) principales.push({ href: "/finanzas", label: "Finanzas", icon: Wallet });
  return { principales, ajustes: ajustesDe(role) };
}

/**
 * Activa en la navegación del modo agendamiento: Inicio es la raíz, así que
 * solo cuenta exacta (con `isNavActive`, «/» estaría activa en todas).
 */
export function isAgendaNavActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : isNavActive(pathname, href);
}

/**
 * Parte 3 — La entrada de abajo: Configuración para quien configura; «Mi
 * perfil» (su contraseña y, si es profesional, su horario) para el resto.
 */
export function ajustesDe(role: string | null | undefined): NavItem {
  return canConfigure(role)
    ? { href: "/settings", label: "Configuración", icon: Settings }
    : { href: "/perfil", label: "Mi perfil", icon: UserRound };
}

/** El rol como lo lee una persona (bloque del usuario). */
export const rolLegible = rolLegibleDePermisos;

export type SettingsLink = { href: string; label: string };

export type SettingsSection = {
  title: string;
  links: SettingsLink[];
};

/**
 * Ajustes en tres secciones: por dónde entran los mensajes, qué hace el agente
 * con ellos y lo que es del negocio. Una pestaña por canal no escala; una
 * sección por canal, sí: cada canal nuevo cae en "Canales" sin tocar el resto.
 */
export function settingsSections({
  barberia = false,
  role = "owner",
  modulos,
  superadmin = false,
}: {
  barberia?: boolean;
  /** Parte 4 — plan × rol: lo que el plan no incluye no aparece. */
  role?: string | null;
  modulos?: readonly string[];
  /** Parte 4 — la pantalla Plataforma, solo para el superadministrador. */
  superadmin?: boolean;
}): SettingsSection[] {
  const ve = (c: Parameters<typeof permitido>[1]) => permitido(role, c, modulos);
  const canales: SettingsLink[] = [];
  if (ve("config.whatsapp")) canales.push({ href: "/settings/whatsapp", label: "WhatsApp" });

  // #85 — el proveedor de IA se configura aquí; el entorno queda de respaldo.
  const agente: SettingsLink[] = ve("config.ia") ? [{ href: "/settings/ai", label: "IA" }] : [];

  const negocio: SettingsLink[] = [
    ...(barberia ? [{href: "/settings/barberos", label: "Barberos"}, {href: "/settings/servicios", label: "Servicios"}, {href: "/settings/horarios", label: "Horarios"}] : []),
    { href: "/settings/branding", label: "Marca" },
    // 062 — Tema, letra, tamaño y densidad (cada quien la suya).
    { href: "/settings/appearance", label: "Apariencia" },
    ...(ve("config.whatsapp") ? [{ href: "/settings/templates", label: "Plantillas" }] : []),
    // 049 — lo que el equipo inserta con «/atajo» en la Bandeja.
    ...(ve("whatsapp") ? [{ href: "/settings/quick-replies", label: "Respuestas rápidas" }] : []),
    { href: "/settings/team", label: "Usuarios" },
  ];

  const secciones: SettingsSection[] = [
    { title: "Canales", links: canales },
    { title: "Agente", links: agente },
    { title: "Negocio", links: negocio },
  ];
  if (superadmin) secciones.push({ title: "Plataforma", links: [{ href: "/settings/plataforma", label: "Planes y negocios" }] });
  return secciones.filter((x) => x.links.length > 0);
}

/** Activa si la ruta es la entrada o cuelga de ella (`/inbox/cv_123`). */
export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
