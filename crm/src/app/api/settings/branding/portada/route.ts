import { apiError, withAuth } from "@/lib/api";
import { MAX_PORTADA_BYTES, PORTADA_ASSET, sniffPortadaMime } from "@/lib/portada";
import { getBranding, saveBranding } from "@/server/branding";
import { deleteMediaFile, saveMediaFile } from "@/server/whatsapp/media";

export const dynamic = "force-dynamic";

/**
 * Brasa — Subir la foto de portada (Configuración › Marca). Mismo patrón que
 * el icono: cuerpo crudo con su `content-type`, tipo verificado por los bytes.
 */
export const PUT = withAuth(async (session, req: Request) => {
  if (session.role !== "owner") {
    return apiError(403, "forbidden", "Solo el propietario puede cambiar la marca");
  }
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength === 0) return apiError(422, "empty", "No llegó ningún archivo");
  if (buf.byteLength > MAX_PORTADA_BYTES) {
    return apiError(413, "too_large", `La foto no puede pasar de ${MAX_PORTADA_BYTES / 1024 / 1024} MB`);
  }
  const mime = sniffPortadaMime(buf);
  if (!mime) return apiError(422, "unsupported", "Formato no reconocido. Usá una foto JPG, PNG o WebP.");

  await saveMediaFile(session.organizationId, PORTADA_ASSET, buf, mime);
  const branding = await getBranding(session.organizationId);
  // Marca de tiempo, no contador: ver la ruta del icono.
  const portada = { mime, version: Date.now() };
  await saveBranding(session.organizationId, { ...branding, portada });
  return Response.json({ portada });
});

/** Quitar la foto: vuelve el degradado con el nombre. */
export const DELETE = withAuth(async (session) => {
  if (session.role !== "owner") {
    return apiError(403, "forbidden", "Solo el propietario puede cambiar la marca");
  }
  const branding = await getBranding(session.organizationId);
  await saveBranding(session.organizationId, { ...branding, portada: null });
  await deleteMediaFile(session.organizationId, PORTADA_ASSET).catch(() => null);
  return Response.json({ portada: null });
});
