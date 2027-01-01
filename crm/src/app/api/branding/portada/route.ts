import { getBrandingContext } from "@/server/branding";
import { respuestaPortada } from "@/server/portada";

export const dynamic = "force-dynamic";

/** Brasa — La portada para el ingreso (sin sesión: la única organización). */
export async function GET(req: Request) {
  const ctx = await getBrandingContext().catch(() => null);
  return respuestaPortada(ctx?.organizationId ?? null, ctx?.branding ?? null, new URL(req.url).searchParams.has("v"));
}
