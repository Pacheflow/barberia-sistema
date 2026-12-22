import { redirect } from "next/navigation";
import { getSessionOrNull, sesionDeAuth } from "@/lib/auth/session";
import { rolLegible } from "@/lib/auth/permisos";
import { catalogoEnabled } from "@/server/barberia/http";
import { leerHorarios } from "@/server/barberia/horarios";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { eq } from "drizzle-orm";
import { diaLocal } from "@/server/barberia/disponibilidad";
import { fechaLarga } from "@/lib/agenda-vista";
import { CambiarContrasenaForm } from "@/components/perfil/cambiar-contrasena-form";
import type { Tramo } from "@/lib/barberia-horarios";

export const dynamic = "force-dynamic";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const tramos = (t: Tramo[]) => (t.length ? t.map((x) => `${hhmm(x.start)}–${hhmm(x.end)}`).join(" · ") : "No atiende");

/**
 * Parte 3 — «Mi perfil»: la cuenta, la contraseña y, si es profesional, su
 * propio horario en modo lectura (lo cambia el dueño en Configuración).
 */
export default async function PerfilPage() {
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  const auth = await sesionDeAuth();

  let horario: { nombre: string; semana: string[]; excepciones: { dia: string; texto: string }[] } | null = null;
  if (catalogoEnabled() && session.professionalId) {
    const [h, [perfil]] = await Promise.all([
      leerHorarios(session.organizationId),
      getDb().select({ name: schema.professional.name }).from(schema.professional).where(scoped(schema.professional.organizationId, session.organizationId, eq(schema.professional.id, session.professionalId))),
    ]);
    const propio = h.professionals.find((p) => p.id === session.professionalId);
    const semana = DIAS.map((_, wd) => tramos(propio?.hoursMode === "custom" ? propio.weekly[wd] ?? [] : h.shop[wd] ?? []));
    const hoy = diaLocal(new Date(), h.policy.timezone);
    const excepciones = h.exceptions
      .filter((e) => (e.professionalId === session.professionalId || e.professionalId === null) && e.day >= hoy)
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(0, 10)
      .map((e) => ({ dia: e.day, texto: `${e.mode === "closed" ? "Cerrado" : tramos(e.intervals)}${e.professionalId === null ? " (todo el local)" : ""}${e.reason ? ` · ${e.reason}` : ""}` }));
    horario = { nombre: perfil?.name ?? "", semana, excepciones };
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-5 sm:p-6">
      <header>
        <h1 className="titulo-pagina">Mi perfil</h1>
        <p className="mt-1 text-[15px] text-text-2">{auth?.user.name} · {rolLegible(session.role)}</p>
      </header>

      <section className="rounded-lg border bg-background">
        <header className="border-b px-4 py-3 sm:px-5"><h2 className="titulo-seccion">Tu cuenta</h2></header>
        <dl className="divide-y text-[14px]">
          {[["Nombre", auth?.user.name ?? ""], ["Correo", auth?.user.email ?? ""], ["Rol", rolLegible(session.role)], ...(horario ? [["Profesional", horario.nombre]] : [])].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 px-4 py-3 sm:px-5"><dt className="text-text-3">{k}</dt><dd className="min-w-0 truncate text-right font-medium">{v}</dd></div>
          ))}
        </dl>
      </section>

      {horario && (
        <section className="rounded-lg border bg-background">
          <header className="border-b px-4 py-3 sm:px-5">
            <h2 className="titulo-seccion">Mi horario</h2>
            <p className="mt-0.5 text-[13px] text-text-3">Solo lectura. Si hay que cambiarlo, avisale al dueño del negocio.</p>
          </header>
          <dl className="divide-y text-[14px]">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
              <div key={wd} className="flex items-baseline justify-between gap-3 px-4 py-3 sm:px-5"><dt className="text-text-2">{DIAS[wd]}</dt><dd className="text-right font-medium tabular-nums">{horario.semana[wd]}</dd></div>
            ))}
          </dl>
          {horario.excepciones.length > 0 && (
            <div className="border-t px-4 py-3 sm:px-5">
              <p className="rotulo mb-2">Próximos cambios</p>
              <ul className="space-y-1.5 text-[14px]">{horario.excepciones.map((e) => <li key={e.dia + e.texto}><span className="font-medium">{fechaLarga(e.dia)}</span> · <span className="text-text-2">{e.texto}</span></li>)}</ul>
            </div>
          )}
        </section>
      )}

      <section className="rounded-lg border bg-background">
        <header className="border-b px-4 py-3 sm:px-5"><h2 className="titulo-seccion">Contraseña</h2></header>
        <div className="p-4 sm:p-5"><CambiarContrasenaForm /></div>
      </section>
    </div>
  );
}
