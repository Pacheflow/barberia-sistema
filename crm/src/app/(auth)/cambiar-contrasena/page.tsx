import { redirect } from "next/navigation";
import { requireSessionPermitiendoCambio } from "@/lib/auth/session";
import { CambiarContrasenaForm } from "@/components/perfil/cambiar-contrasena-form";
import { SalirBoton } from "@/components/perfil/salir-boton";

export const dynamic = "force-dynamic";

/**
 * Parte 3 — Primer ingreso con una contraseña temporal (o después de que el
 * dueño la regeneró): hay que cambiarla antes de usar el sistema. Las demás
 * páginas mandan acá y las APIs responden 403 `password_change_required`.
 */
export default async function CambiarContrasenaPage() {
  const session = await requireSessionPermitiendoCambio().catch(() => null);
  if (!session) redirect("/login");
  if (!session.mustChangePassword) redirect("/");
  return (
    <div className="space-y-5 rounded-lg border bg-card p-6 shadow-md">
      <div>
        <h2 className="text-[20px] font-bold tracking-tight">Cambiá tu contraseña</h2>
        <p className="mt-1 text-[14px] text-text-2">Entraste con una contraseña temporal. Elegí una nueva, que solo sepas vos, para empezar a usar el sistema.</p>
      </div>
      <CambiarContrasenaForm obligatorio />
      <SalirBoton />
    </div>
  );
}
