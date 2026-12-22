import { MODULOS, MODULO_ETIQUETA } from "@/lib/planes/modulos";
import { moduloInstalado } from "@/server/planes/modulos";
import { listarNegocios, listarPlanes } from "@/server/planes/plataforma";
import { conSuperadmin } from "@/server/planes/superadmin";

export const dynamic = "force-dynamic";

/** Parte 4 — Plataforma: planes, negocios y el catálogo de módulos. Solo superadmin (si no, 404). */
export const GET = conSuperadmin(async () => {
  const [planes, negocios] = await Promise.all([listarPlanes(), listarNegocios()]);
  const modulos = MODULOS.map((id) => ({ id, etiqueta: MODULO_ETIQUETA[id], instalado: moduloInstalado(id) }));
  return Response.json({ planes, negocios, modulos });
});
