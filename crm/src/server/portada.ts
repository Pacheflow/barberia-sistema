import type { Branding } from "@/lib/branding";
import { PORTADA_ASSET } from "@/lib/portada";
import { readMediaFile } from "@/server/whatsapp/media";

/**
 * Sirve la foto de portada del negocio. Pública (el ingreso y la página de
 * reservas no tienen sesión): en una instancia de un negocio su foto de
 * portada no es un secreto, igual que el logo.
 */
export async function respuestaPortada(
  organizationId: string | null,
  branding: Branding | null,
  cacheable: boolean
): Promise<Response> {
  if (!organizationId || !branding?.portada) return new Response(null, { status: 404 });
  try {
    const buf = await readMediaFile(organizationId, PORTADA_ASSET);
    return new Response(new Uint8Array(buf), {
      headers: {
        "content-type": branding.portada.mime,
        "content-security-policy": "default-src 'none'",
        "x-content-type-options": "nosniff",
        // La URL lleva `?v=` y cambia con cada foto: se puede cachear fuerte.
        "cache-control": cacheable ? "public, max-age=31536000, immutable" : "public, max-age=60",
      },
    });
  } catch {
    // Archivo perdido (volumen sin montar): la página cae al degradado.
    return new Response(null, { status: 404 });
  }
}
