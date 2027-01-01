import { z } from "zod";
import { apiError, parseBody, withAuth } from "@/lib/api";
import { getSessionOrNull } from "@/lib/auth/session";
import { APERTURA_MINIMA, esEnlaceMapa, isValidHex, resolveAccentSet } from "@/lib/branding";
import { CURRENCIES } from "@/lib/money";
import { RUBROS } from "@/lib/vocabulario";
import { getBranding, saveBranding } from "@/server/branding";

export const dynamic = "force-dynamic";

/** GET público: el login necesita la marca antes de autenticarse. */
export async function GET() {
  const session = await getSessionOrNull();
  const branding = await getBranding(session?.organizationId);
  return Response.json({ branding, accentSet: resolveAccentSet(branding.accent) });
}

const putSchema = z.object({
  name: z.string().trim().min(1).max(30),
  accent: z.string().refine(isValidHex, "Color hex inválido (#rrggbb)"),
  /** La moneda del negocio: la única que el tablero suma. */
  currency: z.enum(CURRENCIES),
  /** Piedra — Opcionales: un cliente que no los manda conserva los guardados. */
  rubro: z.enum(RUBROS).optional(),
  ciudad: z.string().trim().max(40).nullable().optional(),
  /** Brasa — Opcionales: vacíos (null) esconden su línea en ingreso y reservas. */
  direccion: z.string().trim().max(80).nullable().optional(),
  mapsUrl: z
    .string()
    .trim()
    .refine(esEnlaceMapa, "Pegá el enlace completo del mapa (empieza con https://)")
    .nullable()
    .optional(),
  apertura: z
    .number()
    .int()
    .min(APERTURA_MINIMA, `El año tiene que ser ${APERTURA_MINIMA} o después`)
    .refine(a => a <= new Date().getUTCFullYear(), "El año no puede ser futuro")
    .nullable()
    .optional(),
});

export const PUT = withAuth(async (session, req: Request) => {
  if (session.role !== "owner") {
    return apiError(403, "forbidden", "Solo el propietario puede cambiar la marca");
  }
  const body = await parseBody(req, putSchema);
  if (!body.ok) return body.response;
  // El icono se conserva: este formulario es de nombre, color y moneda, y se
  // sube y se quita por su propia ruta. Sin esto, guardar el nombre borraría
  // el logo sin que nadie lo pidiera.
  const actual = await getBranding(session.organizationId);
  await saveBranding(session.organizationId, {
    ...body.data,
    rubro: body.data.rubro ?? actual.rubro,
    ciudad: body.data.ciudad === undefined ? actual.ciudad : body.data.ciudad,
    direccion: body.data.direccion === undefined ? actual.direccion : body.data.direccion,
    mapsUrl: body.data.mapsUrl === undefined ? actual.mapsUrl : body.data.mapsUrl,
    apertura: body.data.apertura === undefined ? actual.apertura : body.data.apertura,
    // La portada, como el icono, se sube y se quita por su propia ruta.
    favicon: actual.favicon,
    portada: actual.portada,
  });
  return Response.json({ ok: true });
});
