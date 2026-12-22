/**
 * Parte 3 — Quién puede qué. Un solo lugar para todo el sistema: páginas,
 * APIs, acciones, workers, SSE y el menú. Vive en `lib/` porque lo consultan
 * los dos lados (el menú es un componente de cliente); no importa nada del
 * servidor.
 *
 * Regla de la interfaz: lo que un rol no puede usar NO aparece (ni en el
 * menú, ni como botón deshabilitado, ni por URL directa). El servidor lo
 * exige igual: el menú solo evita ofrecerlo.
 *
 * Parte 4 — Esto se multiplica por el plan: lo que ve una persona es
 * plan × rol (`permitido` en `src/lib/planes/modulos.ts`).
 */

export const ROLES = ["owner", "admin", "recepcion", "profesional"] as const;
export type Rol = (typeof ROLES)[number];

/**
 * El rol guardado, normalizado. «member» es el valor de antes de la Parte 3
 * (la migración 0032 lo pasó a «recepcion»; Better Auth todavía puede
 * escribirlo por defecto en algún camino propio). Un valor desconocido no es
 * ningún rol: no puede nada.
 */
export function rolDe(role: string | null | undefined): Rol | null {
  if (role === "member") return "recepcion";
  return (ROLES as readonly string[]).includes(role ?? "") ? (role as Rol) : null;
}

export type Capacidad =
  /** Inicio con los montos cobrados del negocio. */
  | "inicio.montos"
  /** Operar la agenda (reservar, reprogramar, cancelar, atender, cobrar). Con alcance. */
  | "agenda.operar"
  /** Ver y operar la agenda de todos los profesionales. */
  | "agenda.todas"
  /** Bloquear horarios. */
  | "agenda.bloquear"
  /** La lista completa de clientes y su historial. */
  | "clientes.todos"
  /** Importar o exportar clientes. */
  | "clientes.importar"
  /** La Bandeja de WhatsApp (si el plan lo incluye, Parte 4). */
  | "whatsapp"
  /** Eliminar una conversación. */
  | "whatsapp.eliminar"
  /** Finanzas con totales (Parte 6). */
  | "finanzas.ver"
  /** Configuración del negocio: profesionales, servicios, horarios, marca… */
  | "config"
  /** Parte 4 — Configuración de WhatsApp: conexión, plantillas, webhook (módulo bandeja). */
  | "config.whatsapp"
  /** Parte 4 — Configuración de la IA: proveedor, agente, conocimiento, Laboratorio (módulo whatsapp_ia). */
  | "config.ia"
  /** Configuración › Usuarios. */
  | "usuarios"
  /** Estadísticas y cobros de todo el negocio. */
  | "estadisticas"
  /** Cambiar el plan (Parte 4). */
  | "plan"
  /** Borrar el negocio. */
  | "negocio.borrar";

const TABLA: Record<Capacidad, readonly Rol[]> = {
  "inicio.montos": ["owner", "admin"],
  "agenda.operar": ["owner", "admin", "recepcion", "profesional"],
  "agenda.todas": ["owner", "admin", "recepcion"],
  "agenda.bloquear": ["owner", "admin", "recepcion"],
  "clientes.todos": ["owner", "admin", "recepcion"],
  "clientes.importar": ["owner", "admin", "recepcion"],
  whatsapp: ["owner", "admin", "recepcion"],
  "whatsapp.eliminar": ["owner", "admin"],
  "finanzas.ver": ["owner", "admin"],
  config: ["owner", "admin"],
  "config.whatsapp": ["owner", "admin"],
  "config.ia": ["owner", "admin"],
  usuarios: ["owner", "admin"],
  estadisticas: ["owner", "admin"],
  plan: ["owner"],
  "negocio.borrar": ["owner"],
};

export function puede(role: string | null | undefined, capacidad: Capacidad): boolean {
  const rol = rolDe(role);
  return rol !== null && TABLA[capacidad].includes(rol);
}

/**
 * Sobre qué turnos y clientes actúa alguien: todo el negocio, o solo un
 * profesional. Un profesional sin perfil vinculado no ve ningún turno
 * (`professionalId: null`).
 */
export type Alcance = { tipo: "negocio" } | { tipo: "profesional"; professionalId: string | null };

export function alcanceDe(actor: { role: string; professionalId?: string | null }): Alcance {
  return puede(actor.role, "agenda.todas")
    ? { tipo: "negocio" }
    : { tipo: "profesional", professionalId: actor.professionalId ?? null };
}

/** ¿Entra este profesional en el alcance? */
export function dentroDelAlcance(alcance: Alcance, professionalId: string | null | undefined): boolean {
  return alcance.tipo === "negocio" || (!!alcance.professionalId && alcance.professionalId === professionalId);
}

/** El rol como lo lee una persona. */
export function rolLegible(role: string | null | undefined): string {
  const rol = rolDe(role);
  if (rol === "owner") return "Dueño";
  if (rol === "admin") return "Administrador";
  if (rol === "recepcion") return "Recepción";
  if (rol === "profesional") return "Profesional";
  return "Sin rol";
}

/**
 * Configuración › Usuarios: qué cuentas puede tocar quien gestiona. El dueño,
 * todas menos dejar al negocio sin dueño (eso lo cuida el servidor). El
 * administrador solo gestiona recepción y profesionales: no toca al dueño ni
 * a otros administradores, y no puede nombrar a nadie administrador o dueño.
 */
export function puedeGestionarCuenta(actorRole: string, objetivoRole: string, nuevoRole?: string): boolean {
  const actor = rolDe(actorRole);
  if (actor === "owner") return rolDe(objetivoRole) !== "owner" && (nuevoRole === undefined || rolesAsignables("owner").includes(rolDe(nuevoRole) as Rol));
  if (actor !== "admin") return false;
  const operables: (Rol | null)[] = ["recepcion", "profesional"];
  return operables.includes(rolDe(objetivoRole)) && (nuevoRole === undefined || operables.includes(rolDe(nuevoRole)));
}

/** Roles que quien gestiona puede asignar en un alta o un cambio. */
export function rolesAsignables(actorRole: string): Rol[] {
  const actor = rolDe(actorRole);
  if (actor === "owner") return ["admin", "recepcion", "profesional"];
  if (actor === "admin") return ["recepcion", "profesional"];
  return [];
}
