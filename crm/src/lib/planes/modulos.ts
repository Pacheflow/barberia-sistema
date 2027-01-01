import { puede, type Capacidad } from "@/lib/auth/permisos";

/**
 * Parte 4 — Los módulos que se venden por plan. Vive en `lib/` porque lo
 * consultan los dos lados (el menú es de cliente); no importa nada del
 * servidor. Qué módulos tiene un negocio lo resuelve el servidor
 * (`src/server/planes/modulos.ts`, `tieneModulo`) y baja al menú por prop.
 *
 * Regla: lo que no está en el plan NO se muestra (ni candados, ni «disponible
 * en un plan superior», ni botones deshabilitados) y su API responde como si
 * no existiera (404).
 */
export const MODULOS = [
  "agenda",
  "reservas_web",
  "whatsapp_ia",
  "reservar_en_chat",
  "bandeja",
  "confirmacion",
  "finanzas_basicas",
  "recordatorios",
  "lista_espera",
  "recuperar_inactivos",
  "avisos_masivos",
  "finanzas_avanzadas",
  "sucursales",
] as const;

export type Modulo = (typeof MODULOS)[number];

/** Cómo lo lee una persona (pantalla Plataforma). */
export const MODULO_ETIQUETA: Record<Modulo, string> = {
  agenda: "Agenda, profesionales, servicios, horarios, clientes, cobros e Inicio",
  reservas_web: "Página web de reservas",
  whatsapp_ia: "WhatsApp con IA (manda a la página de reservas)",
  reservar_en_chat: "La IA agenda dentro del chat de WhatsApp",
  bandeja: "Bandeja de WhatsApp con toma humana",
  confirmacion: "Confirmación «Confirmo / Necesito cambiar»",
  finanzas_basicas: "Finanzas básicas",
  recordatorios: "Recordatorios automáticos",
  lista_espera: "Lista de espera",
  recuperar_inactivos: "Recuperar clientes inactivos",
  avisos_masivos: "Avisos masivos",
  finanzas_avanzadas: "Finanzas avanzadas",
  sucursales: "Varias sucursales",
};

export function esModulo(valor: string): valor is Modulo {
  return (MODULOS as readonly string[]).includes(valor);
}

/**
 * Qué módulo necesita cada capacidad del rol (Parte 3). Una capacidad sin
 * módulo es del núcleo: la tienen todos los planes.
 */
const CAPACIDAD_MODULO: Partial<Record<Capacidad, Modulo>> = {
  whatsapp: "bandeja",
  "whatsapp.eliminar": "bandeja",
  "config.whatsapp": "bandeja",
  "config.ia": "whatsapp_ia",
  "finanzas.ver": "finanzas_basicas",
};

export function moduloDeCapacidad(capacidad: Capacidad): Modulo | null {
  return CAPACIDAD_MODULO[capacidad] ?? null;
}

/**
 * Plan × rol: alguien ve algo solo si su rol lo permite Y el plan de su
 * negocio incluye el módulo. Sin `modulos` (pruebas, actores internos) solo
 * cuenta el rol.
 */
export function permitido(
  role: string | null | undefined,
  capacidad: Capacidad,
  modulos?: readonly string[]
): boolean {
  if (!puede(role, capacidad)) return false;
  const modulo = moduloDeCapacidad(capacidad);
  return modulo === null || modulos === undefined || modulos.includes(modulo);
}

/** Texto fijo al llegar al tope de profesionales (sin mencionar otros planes). */
export const MENSAJE_TOPE_PROFESIONALES =
  "Llegaste al máximo de profesionales de tu plan. Escribinos para ampliarlo.";
