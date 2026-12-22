"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * Parte 4 — Configuración › Plataforma (solo superadmin): el plan de cada
 * negocio, sus módulos «a medida» y la definición de los planes. El servidor
 * exige todo igual (`src/server/planes/plataforma.ts`).
 */
type Modulo = { id: string; etiqueta: string; instalado: boolean };
type Plan = {
  id: string;
  name: string;
  position: number;
  modules: string[];
  maxProfessionals: number | null;
  aiMessagesPerMonth: number | null;
  broadcastsPerMonth: number | null;
};
type Negocio = { id: string; name: string; planId: string; extras: string[]; profesionalesActivos: number; usuarios: number };
type Datos = { planes: Plan[]; negocios: Negocio[]; modulos: Modulo[] };

const SELECT = "h-10 w-full rounded-md border border-input bg-card px-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

async function enviar(url: string, body: unknown): Promise<{ ok: boolean; mensaje?: string }> {
  const res = await fetch(url, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) return { ok: false, mensaje: "No hay conexión con el servidor" };
  if (res.ok) return { ok: true };
  const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return { ok: false, mensaje: j?.error?.message ?? "No se pudo guardar" };
}

const textoLimite = (n: number | null) => (n === null ? "" : String(n));
function leerLimite(v: string): number | null | "invalido" {
  const t = v.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return "invalido";
  return Number(t);
}

export function PlataformaClient() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const res = await fetch("/api/plataforma", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setError("No se pudo cargar Plataforma");
    setError(null);
    setDatos((await res.json()) as Datos);
  }, []);
  useEffect(() => void refetch(), [refetch]);

  if (error) return <p className="text-sm text-danger-text">{error}</p>;
  if (!datos) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Negocios</CardTitle>
          <CardDescription>
            El plan de cada negocio y los módulos «a medida» que se le suman. Bajar de plan no borra datos: solo deja de mostrar lo que el plan nuevo no incluye.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {datos.negocios.map((n) => (
            <FilaNegocio key={n.id} negocio={n} planes={datos.planes} modulos={datos.modulos} onGuardado={refetch} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Planes</CardTitle>
          <CardDescription>Nombre, módulos y límites de cada plan. Un límite vacío es «sin límite». Los cambios valen para todos los negocios de ese plan.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {datos.planes.map((p) => (
            <EditorPlan key={p.id} plan={p} modulos={datos.modulos} onGuardado={refetch} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function FilaNegocio({ negocio, planes, modulos, onGuardado }: { negocio: Negocio; planes: Plan[]; modulos: Modulo[]; onGuardado: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const plan = planes.find((p) => p.id === negocio.planId);
  const fueraDelPlan = modulos.filter((m) => !plan?.modules.includes(m.id));

  async function guardar(cambio: { planId?: string; extras?: string[] }) {
    setOcupado(true);
    setAviso(null);
    const r = await enviar(`/api/plataforma/negocios/${encodeURIComponent(negocio.id)}`, cambio);
    if (!r.ok) setAviso(r.mensaje ?? "No se pudo guardar");
    await onGuardado();
    setOcupado(false);
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{negocio.name}</p>
          <p className="text-xs text-muted-foreground">
            {negocio.profesionalesActivos} {negocio.profesionalesActivos === 1 ? "profesional activo" : "profesionales activos"}
            {plan?.maxProfessionals != null ? ` de ${plan.maxProfessionals}` : ""} · {negocio.usuarios} {negocio.usuarios === 1 ? "usuario" : "usuarios"}
          </p>
        </div>
        <label className="w-full text-[13px] font-medium text-text-2 sm:w-48">
          Plan
          <select
            className={`${SELECT} mt-1`}
            value={negocio.planId}
            disabled={ocupado}
            onChange={(e) => void guardar({ planId: e.target.value })}
          >
            {planes.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      </div>
      {fueraDelPlan.length > 0 && (
        <div className="space-y-2 border-t pt-3">
          <p className="text-[13px] font-medium text-text-2">A medida</p>
          <ul className="space-y-2">
            {fueraDelPlan.map((m) => {
              const activo = negocio.extras.includes(m.id);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3">
                  <span className="text-sm">
                    {m.etiqueta}
                    {!m.instalado && <span className="ml-2 text-xs text-text-3">(llega en una próxima versión)</span>}
                  </span>
                  <Switch
                    size="sm"
                    label={`${m.etiqueta} para ${negocio.name}`}
                    checked={activo}
                    disabled={ocupado}
                    onCheckedChange={(on) =>
                      void guardar({ extras: on ? [...negocio.extras, m.id] : negocio.extras.filter((x) => x !== m.id) })
                    }
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {aviso && <p className="text-[13px] text-danger-text">{aviso}</p>}
    </div>
  );
}

function EditorPlan({ plan, modulos, onGuardado }: { plan: Plan; modulos: Modulo[]; onGuardado: () => Promise<void> }) {
  const [name, setName] = useState(plan.name);
  const [modules, setModules] = useState<string[]>(plan.modules);
  const [maxProf, setMaxProf] = useState(textoLimite(plan.maxProfessionals));
  const [ia, setIa] = useState(textoLimite(plan.aiMessagesPerMonth));
  const [avisos, setAvisos] = useState(textoLimite(plan.broadcastsPerMonth));
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const idBase = `plan-${plan.id}`;

  async function guardar() {
    const limites = [leerLimite(maxProf), leerLimite(ia), leerLimite(avisos)];
    if (limites.includes("invalido")) return setAviso({ ok: false, texto: "Los límites son números enteros, o vacío para «sin límite»." });
    const [maxProfessionals, aiMessagesPerMonth, broadcastsPerMonth] = limites as (number | null)[];
    setOcupado(true);
    setAviso(null);
    const r = await enviar(`/api/plataforma/planes/${encodeURIComponent(plan.id)}`, { name, modules, maxProfessionals, aiMessagesPerMonth, broadcastsPerMonth });
    setAviso(r.ok ? { ok: true, texto: "Guardado" } : { ok: false, texto: r.mensaje ?? "No se pudo guardar" });
    await onGuardado();
    setOcupado(false);
  }

  return (
    <div className="space-y-4 rounded-lg border bg-card px-4 py-3">
      <div className="flex items-center gap-2">
        <Badge variant="secondary">{plan.id}</Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${idBase}-name`}>Nombre</Label>
          <Input id={`${idBase}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idBase}-prof`}>Profesionales activos</Label>
          <Input id={`${idBase}-prof`} inputMode="numeric" value={maxProf} onChange={(e) => setMaxProf(e.target.value)} placeholder="sin límite" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idBase}-ia`}>Mensajes de IA por mes</Label>
          <Input id={`${idBase}-ia`} inputMode="numeric" value={ia} onChange={(e) => setIa(e.target.value)} placeholder="sin límite" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idBase}-avisos`}>Avisos masivos por mes</Label>
          <Input id={`${idBase}-avisos`} inputMode="numeric" value={avisos} onChange={(e) => setAvisos(e.target.value)} placeholder="sin límite" />
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-[13px] font-medium text-text-2">Módulos</p>
        <ul className="space-y-2">
          {modulos.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3">
              <span className="text-sm">
                {m.etiqueta}
                {!m.instalado && <span className="ml-2 text-xs text-text-3">(llega en una próxima versión)</span>}
              </span>
              <Switch
                size="sm"
                label={`${m.etiqueta} en el plan ${plan.name}`}
                checked={modules.includes(m.id)}
                onCheckedChange={(on) => setModules((xs) => (on ? [...xs, m.id] : xs.filter((x) => x !== m.id)))}
              />
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={ocupado || !name.trim()} onClick={() => void guardar()}>
          {ocupado ? "Guardando…" : "Guardar plan"}
        </Button>
        {aviso && <p className={`text-[13px] ${aviso.ok ? "text-success-text" : "text-danger-text"}`}>{aviso.texto}</p>}
      </div>
    </div>
  );
}
