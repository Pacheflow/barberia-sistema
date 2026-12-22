/**
 * Piedra — Las palabras del negocio. El sistema es el mismo para una
 * barbería, un spa o un consultorio; lo que cambia es cómo se llama a quien
 * atiende, a quien llega y a lo que se reserva. Cada negocio elige su rubro en
 * Configuración → Marca y la interfaz habla en esos términos.
 *
 * Puro y serializable: el servidor lo resuelve y lo pasa a las pantallas.
 */

export const RUBROS = ["barberia", "peluqueria", "spa", "estetica", "odontologia", "general"] as const;
export type Rubro = (typeof RUBROS)[number];
/** En esta rama (barberías) un negocio sin rubro guardado se muestra como Barbería. */
export const RUBRO_POR_DEFECTO: Rubro = "barberia";

/**
 * Regla de uso: en títulos, encabezados de columna y filtros se dice
 * «Profesional» (puede ser Ana o Carlos); la palabra del rubro («Barbero»,
 * «Terapeuta») queda para Configuración y textos generales que no nombran a
 * una persona concreta.
 */
export type Vocabulario = {
  rubro: Rubro;
  /** Nombre del rubro, para el selector («Barbería»). */
  nombre: string;
  profesional: string;
  profesionales: string;
  cliente: string;
  clientes: string;
  /** Lo que se reserva, en singular y plural («turno», «cita»). */
  turno: string;
  turnos: string;
  /** «Nueva reserva» / «Nueva cita». */
  nuevaReserva: string;
  /** Alguien que llega sin ficha («Cliente ocasional»). */
  ocasional: string;
  /** El color sugerido (uno de ACCENT_PRESETS). */
  acento: string;
};

const BASE = {
  cliente: "Cliente",
  clientes: "Clientes",
  turno: "turno",
  turnos: "turnos",
  nuevaReserva: "Nueva reserva",
  ocasional: "Cliente ocasional",
};

export const VOCABULARIOS: Record<Rubro, Vocabulario> = {
  barberia: { ...BASE, rubro: "barberia", nombre: "Barbería", profesional: "Barbero", profesionales: "Barberos", acento: "#9a4a26" },
  peluqueria: { ...BASE, rubro: "peluqueria", nombre: "Peluquería", profesional: "Estilista", profesionales: "Estilistas", acento: "#9a4a26" },
  spa: { ...BASE, rubro: "spa", nombre: "Spa", profesional: "Terapeuta", profesionales: "Terapeutas", acento: "#3f7458" },
  estetica: { ...BASE, rubro: "estetica", nombre: "Estética", profesional: "Esteticista", profesionales: "Esteticistas", acento: "#8b3a62" },
  odontologia: {
    rubro: "odontologia",
    nombre: "Odontología",
    profesional: "Profesional",
    profesionales: "Profesionales",
    cliente: "Paciente",
    clientes: "Pacientes",
    turno: "cita",
    turnos: "citas",
    nuevaReserva: "Nueva cita",
    ocasional: "Paciente sin ficha",
    acento: "#2459d6",
  },
  general: { ...BASE, rubro: "general", nombre: "Otro rubro", profesional: "Profesional", profesionales: "Profesionales", acento: "#1b1a17" },
};

export function esRubro(v: unknown): v is Rubro {
  return typeof v === "string" && (RUBROS as readonly string[]).includes(v);
}

export function vocabularioDe(rubro: unknown): Vocabulario {
  return VOCABULARIOS[esRubro(rubro) ? rubro : RUBRO_POR_DEFECTO];
}

/** «1 turno», «3 citas». */
export function cantidad(n: number, v: Pick<Vocabulario, "turno" | "turnos">): string {
  return `${n} ${n === 1 ? v.turno : v.turnos}`;
}

/** Primera letra en mayúscula («turnos» → «Turnos»). */
export function mayus(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
