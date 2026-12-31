import { getBranding } from "@/server/branding";
import { negocioPorSlug } from "@/server/barberia/reservas-web";
import { respuestaPortada } from "@/server/portada";

export const dynamic = "force-dynamic";

/** Brasa — La portada en la página pública de reservas de ese negocio. */
export async function GET(req: Request, { params }: { params: Promise<{ negocio: string }> }) {
  const n = await negocioPorSlug((await params).negocio);
  if (!n) return new Response(null, { status: 404 });
  const branding = await getBranding(n.id).catch(() => null);
  return respuestaPortada(n.id, branding, new URL(req.url).searchParams.has("v"));
}
