import { sniffFaviconMime } from "./favicon";

/**
 * Brasa — La foto de portada del negocio (Configuración › Marca): el local o
 * el barbero, detrás del nombre gigante en el ingreso y en la página de
 * reservas. Opcional: sin foto queda el degradado con el nombre.
 */

/** Nombre fijo dentro del volumen de medios: una portada por negocio. */
export const PORTADA_ASSET = "portada";

/** 3 MB: alcanza para una foto de celular comprimida; no es un almacén. */
export const MAX_PORTADA_BYTES = 3 * 1024 * 1024;

export const PORTADA_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export type PortadaMime = (typeof PORTADA_MIMES)[number];

/**
 * El tipo sale de los BYTES. Solo fotos: un SVG (que el icono sí acepta) es
 * un documento, y esta imagen se muestra en una página pública.
 */
export function sniffPortadaMime(bytes: Uint8Array): PortadaMime | null {
  const mime = sniffFaviconMime(bytes);
  return (PORTADA_MIMES as readonly string[]).includes(mime ?? "") ? (mime as PortadaMime) : null;
}

/** La dirección pública de la portada, con la versión para soltar la anterior. */
export function urlPortada(portada: { version: number } | null, negocio?: string): string | null {
  if (!portada) return null;
  return negocio
    ? `/api/reservar/${negocio}/portada?v=${portada.version}`
    : `/api/branding/portada?v=${portada.version}`;
}
