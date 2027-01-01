"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { ContactAvatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { puedeGestionarCuenta, rolLegible, type Rol } from "@/lib/auth/permisos";

/**
 * Parte 3 — Configuración › Usuarios: crear cuentas con su rol, vincular a
 * un profesional, cambiar el rol, quitar o devolver el acceso, regenerar la
 * contraseña temporal, la opción «ver la grilla de los demás» y el registro
 * de cambios. El servidor exige todo igual (`src/server/equipo/usuarios.ts`).
 */
type Member = {
  id: string;
  userId: string;
  role: string;
  roleLabel: string;
  name: string;
  email: string;
  createdAt: string;
  sinAcceso: string | null;
  mustChangePassword: boolean;
  professional: { id: string; name: string; active: boolean } | null;
};
type Perfil = { id: string; name: string; active: boolean; userId: string | null };
type Auditoria = { id: string; actorLabel: string; targetLabel: string | null; action: string; detail: Record<string, unknown>; createdAt: string };
type Datos = {
  members: Member[];
  profesionales: Perfil[];
  politica: { professionalsSeeOthers: boolean; receptionFinanceEntry: boolean };
  /** Parte 6 — el plan incluye finanzas básicas. */
  finanzas: boolean;
  auditoria: Auditoria[];
  yo: { userId: string; role: string };
  rolesAsignables: Rol[];
};

const SELECT = "h-10 w-full rounded-md border border-input bg-card px-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function generar(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

const nombreDe = (label: string | null) => (label ?? "").replace(/\s*<[^>]*>$/, "") || "Alguien";
function textoAuditoria(a: Auditoria): string {
  const quien = nombreDe(a.actorLabel), aQuien = nombreDe(a.targetLabel), d = a.detail;
  switch (a.action) {
    case "user.created": return `${quien} creó la cuenta de ${aQuien} como ${rolLegible(String(d.role))}`;
    case "user.role_changed": return `${quien} cambió el rol de ${aQuien}: ${rolLegible(String(d.from))} → ${rolLegible(String(d.to))}`;
    case "user.professional_linked": return `${quien} vinculó a ${aQuien} con el profesional ${String(d.professionalName ?? "")}`;
    case "user.professional_unlinked": return `${quien} desvinculó a ${aQuien} del profesional ${String(d.professionalName ?? "")}`;
    case "user.access_removed": return d.motivo ? `${aQuien} quedó sin acceso: ${String(d.motivo).toLowerCase()} (por ${quien})` : `${quien} le quitó el acceso a ${aQuien}`;
    case "user.access_restored": return d.motivo ? `${aQuien} recuperó el acceso: ${String(d.motivo).toLowerCase()} (por ${quien})` : `${quien} le devolvió el acceso a ${aQuien}`;
    case "user.password_reset": return `${quien} generó una contraseña temporal nueva para ${aQuien}`;
    case "user.password_changed": return `${aQuien} cambió su contraseña`;
    case "team.policy_changed": return d.receptionFinanceEntry !== undefined && d.professionalsSeeOthers === undefined
      ? `${quien} ${d.receptionFinanceEntry ? "encendió" : "apagó"} «Recepción carga gastos y cierra la caja»`
      : `${quien} ${d.professionalsSeeOthers ? "encendió" : "apagó"} «Los profesionales ven la grilla de los demás»`;
    // Parte 4 — cambios hechos desde Plataforma.
    case "plan.changed": return `${quien} cambió el plan del negocio: ${String(d.from)} → ${String(d.to)}`;
    case "plan.modules_changed": return `${quien} cambió los módulos a medida del negocio`;
    case "plan.definition_changed": return `${quien} editó el plan ${String(d.plan)}`;
    default: return a.action;
  }
}
const cuando = (iso: string) => new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

async function enviar(url: string, method: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (res?.ok) return null;
  const data = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
  return data?.error?.message ?? "No se pudo guardar";
}

export function TeamClient() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ titulo: string; email: string; password: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Alta
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Rol>("recepcion");
  const [perfil, setPerfil] = useState("");
  const [tempPassword, setTempPassword] = useState("");

  const refetch = useCallback(async () => {
    const res = await fetch("/api/settings/team", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    setDatos((await res.json()) as Datos);
  }, []);
  useEffect(() => void refetch(), [refetch]);

  async function accion(fn: () => Promise<string | null>) {
    setOcupado(true);
    setError(null);
    const e = await fn();
    setOcupado(false);
    if (e) setError(e);
    await refetch();
    return !e;
  }

  async function crear() {
    const ok = await accion(() => enviar("/api/settings/team", "POST", { name, email, password: tempPassword, role, professionalId: role === "profesional" ? perfil : null }));
    if (!ok) return;
    setAviso({ titulo: "Cuenta creada", email, password: tempPassword });
    setName(""); setEmail(""); setTempPassword(""); setPerfil(""); setRole("recepcion");
  }

  async function nuevaContrasena(m: Member) {
    const password = generar();
    const ok = await accion(() => enviar(`/api/settings/team/${m.id}/password`, "POST", { password }));
    if (ok) setAviso({ titulo: `Contraseña temporal nueva para ${m.name}`, email: m.email, password });
  }

  if (!datos) return <div className="max-w-3xl text-[14px] text-text-2" role="status">Cargando usuarios…</div>;
  const libres = datos.profesionales.filter((p) => !p.userId);

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Crear cuenta</CardTitle>
          <CardDescription>Sin correos ni invitaciones: compartí vos la contraseña temporal (se muestra UNA sola vez). Al entrar, la persona la cambia por una propia.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="team-name">Nombre</Label><Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="team-email">Correo</Label><Input id="team-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label htmlFor="team-role">Rol</Label>
              <select id="team-role" className={SELECT} value={role} onChange={(e) => setRole(e.target.value as Rol)}>
                {datos.rolesAsignables.map((r) => <option key={r} value={r}>{rolLegible(r)}</option>)}
              </select>
            </div>
            {role === "profesional" && (
              <div className="space-y-1.5">
                <Label htmlFor="team-perfil">Profesional</Label>
                <select id="team-perfil" className={SELECT} value={perfil} onChange={(e) => setPerfil(e.target.value)}>
                  <option value="">Elegí a quién corresponde</option>
                  {libres.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : " (inactivo)"}</option>)}
                </select>
                {libres.length === 0 && <p className="text-[13px] text-text-3">Todos los profesionales ya tienen cuenta. Agregá uno en Configuración › Barberos.</p>}
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-password">Contraseña temporal</Label>
            <div className="flex gap-2">
              <Input id="team-password" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} placeholder="mínimo 8 caracteres" />
              <Button variant="outline" onClick={() => setTempPassword(generar())}>Generar</Button>
            </div>
          </div>
          <Button disabled={ocupado || !name.trim() || !email.trim() || tempPassword.length < 8 || (role === "profesional" && !perfil)} onClick={() => void crear()}>
            <UserPlus className="h-4 w-4" />
            {ocupado ? "Guardando…" : "Crear cuenta"}
          </Button>
        </CardContent>
      </Card>

      {aviso && (
        <div role="status" className="rounded-md border border-success-soft bg-success-tint p-4 text-[14px] text-success-text">
          <p className="font-semibold">{aviso.titulo} ✓</p>
          <p className="mt-1">Compartí estos datos ahora (no se vuelven a mostrar): <code>{aviso.email}</code> · contraseña <code>{aviso.password}</code></p>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAviso(null)}>Listo, ya los compartí</Button>
        </div>
      )}
      {error && <p role="alert" className="rounded-md border border-danger-soft bg-danger-tint p-3 text-[14px] text-danger-text">{error}</p>}

      <Card>
        <CardContent className="flex items-start justify-between gap-4 pt-6">
          <div>
            <p className="texto-nombre">Los profesionales ven la grilla de los demás</p>
            <p className="mt-1 text-[14px] text-text-2">Ven los turnos de sus compañeros solo como bloques «Ocupado», sin cliente ni servicio. Apagado, cada profesional ve únicamente su agenda.</p>
          </div>
          <Switch
            checked={datos.politica.professionalsSeeOthers}
            label="Los profesionales ven la grilla de los demás"
            disabled={ocupado}
            onCheckedChange={(v) => void accion(() => enviar("/api/settings/team/policy", "PUT", { professionalsSeeOthers: v }))}
          />
        </CardContent>
      </Card>

      {datos.finanzas && (
        <Card>
          <CardContent className="flex items-start justify-between gap-4 pt-6">
            <div>
              <p className="texto-nombre">Recepción carga gastos y cierra la caja</p>
              <p className="mt-1 text-[14px] text-text-2">Recepción ve «Finanzas» solo para cargar gastos y contar la caja al cerrar, sin ver cuánto debería haber. No ve totales ni ganancia. Para que le aparezca, tiene que volver a entrar o recargar la página.</p>
            </div>
            <Switch
              checked={datos.politica.receptionFinanceEntry}
              label="Recepción carga gastos y cierra la caja"
              disabled={ocupado}
              onCheckedChange={(v) => void accion(() => enviar("/api/settings/team/policy", "PUT", { receptionFinanceEntry: v }))}
            />
          </CardContent>
        </Card>
      )}

      <section className="space-y-2" aria-label="Usuarios">
        <p className="rotulo">Usuarios</p>
        {datos.members.map((m) => {
          const yo = m.userId === datos.yo.userId;
          const gestiona = !yo && puedeGestionarCuenta(datos.yo.role, m.role);
          const perfilesDe = datos.profesionales.filter((p) => !p.userId || p.userId === m.userId);
          return (
            <div key={m.id} className="space-y-3 rounded-lg border bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <ContactAvatar name={m.name} seed={m.id} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.name}{yo ? " (vos)" : ""}</p>
                  <p className="truncate text-xs text-muted-foreground">{m.email}{m.professional ? ` · ${m.professional.name}` : ""}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={m.role === "owner" ? "default" : "secondary"}>{m.roleLabel}</Badge>
                  {m.sinAcceso && <Badge variant="destructive">Sin acceso · {m.sinAcceso}</Badge>}
                  {!m.sinAcceso && m.mustChangePassword && <Badge variant="warning">Falta cambiar la contraseña</Badge>}
                  {m.role === "profesional" && !m.professional && <Badge variant="warning">Sin profesional vinculado</Badge>}
                </div>
              </div>
              {gestiona && (
                <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                  <label className="min-w-[150px] flex-1 text-[13px] font-medium text-text-2">
                    Rol
                    <select className={SELECT + " mt-1"} disabled={ocupado} value={m.role}
                      onChange={(e) => {
                        const nuevo = e.target.value as Rol;
                        if (nuevo === "profesional") {
                          const libre = perfilesDe[0];
                          if (!libre) { setError("Para que sea profesional, primero agregá un profesional sin cuenta en Configuración › Barberos."); return; }
                          void accion(() => enviar(`/api/settings/team/${m.id}`, "PATCH", { role: nuevo, professionalId: libre.id }));
                        } else void accion(() => enviar(`/api/settings/team/${m.id}`, "PATCH", { role: nuevo }));
                      }}>
                      {[...new Set([m.role as Rol, ...datos.rolesAsignables])].map((r) => <option key={r} value={r}>{rolLegible(r)}</option>)}
                    </select>
                  </label>
                  {m.role === "profesional" && (
                    <label className="min-w-[150px] flex-1 text-[13px] font-medium text-text-2">
                      Profesional
                      <select className={SELECT + " mt-1"} disabled={ocupado} value={m.professional?.id ?? ""}
                        onChange={(e) => void accion(() => enviar(`/api/settings/team/${m.id}`, "PATCH", { professionalId: e.target.value || null }))}>
                        {!m.professional && <option value="">Elegí a quién corresponde</option>}
                        {perfilesDe.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : " (inactivo)"}</option>)}
                      </select>
                    </label>
                  )}
                  <Button variant="outline" className="h-10" disabled={ocupado} onClick={() => void nuevaContrasena(m)}>
                    <KeyRound className="h-4 w-4" />Nueva contraseña temporal
                  </Button>
                  {m.sinAcceso === "Acceso quitado"
                    ? <Button variant="outline" className="h-10" disabled={ocupado} onClick={() => void accion(() => enviar(`/api/settings/team/${m.id}`, "PATCH", { acceso: "restaurar" }))}>Devolver acceso</Button>
                    : <Button variant="outline" className="h-10 text-danger-text" disabled={ocupado} onClick={() => void accion(() => enviar(`/api/settings/team/${m.id}`, "PATCH", { acceso: "quitar" }))}>Quitar acceso</Button>}
                </div>
              )}
              {m.sinAcceso === "Perfil de profesional desactivado" && (
                <p className="text-[13px] text-text-2">No puede entrar mientras su perfil esté desactivado. Para devolverle el acceso, reactivá a {m.professional?.name} en Configuración › Barberos.</p>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-2" aria-label="Registro de cambios">
        <p className="rotulo">Registro de cambios</p>
        {datos.auditoria.length === 0
          ? <p className="rounded-lg border border-dashed px-4 py-6 text-center text-[14px] text-text-2">Todavía no hay cambios de usuarios registrados.</p>
          : <ol className="divide-y rounded-lg border bg-card">{datos.auditoria.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-[14px]">
                <span className="min-w-0">{textoAuditoria(a)}</span>
                <time className="shrink-0 text-[13px] text-text-3 tabular-nums" dateTime={a.createdAt}>{cuando(a.createdAt)}</time>
              </li>
            ))}</ol>}
      </section>
    </div>
  );
}
