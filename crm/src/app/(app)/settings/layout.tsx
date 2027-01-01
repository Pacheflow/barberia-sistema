import { catalogoEnabled } from "@/server/barberia/http";
import { exigirCapacidad } from "@/server/auth/paginas";
import { canConfigure } from "@/lib/auth/roles";
import { SettingsNav } from "@/components/settings/settings-nav";
import { modulosDe } from "@/server/planes/modulos";
import { superadminActual } from "@/server/planes/superadmin";

// La bandera se lee en cada petición: si esto se resolviera al construir, la
// imagen quedaría con la agenda apagada para siempre y encenderla en la
// plataforma no haría nada.
export const dynamic = "force-dynamic";

export default async function SettingsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Parte 3 — Configuración es de dueño y administración; el resto tiene «Mi perfil».
  const session = await exigirCapacidad("config");
  const [modulos, superadmin] = await Promise.all([modulosDe(session.organizationId), superadminActual()]);
  return (
    <div className="flex h-full flex-col">
      <header className="border-b px-4 py-3 sm:px-6 sm:py-4">
        <h2 className="titulo-columna text-[17px] font-bold tracking-tight">Configuración</h2>
      </header>
      {/* En móvil las pestañas van arriba (en fila), no como columna lateral. */}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <SettingsNav
          barberia={catalogoEnabled() && canConfigure(session.role)}
          role={session.role}
          modulos={modulos}
          superadmin={superadmin !== null}
        />
        <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
