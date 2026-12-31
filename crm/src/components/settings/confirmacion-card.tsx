"use client";

import { Titulo } from "@/components/ui/titulo";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { HORAS_CONFIRMACION, type HorasConfirmacion } from "@/lib/barberia-confirmacion";
import { cn } from "@/lib/utils";

type Estado = {
  disponible: boolean;
  conectado: boolean;
  politica: { enabled: boolean; hoursBefore: HorasConfirmacion };
  plantilla: { status: "draft" | "pending" | "approved" | "rejected"; rejectionReason: string | null } | null;
};

const ROTULO_HORAS: Record<HorasConfirmacion, string> = { 2: "2 horas antes", 24: "24 horas antes", 48: "48 horas antes" };

/**
 * Parte 5 — La confirmación de turnos por WhatsApp (boceto aprobado el
 * 23/12). Sin el módulo en el plan la API responde 404 y la tarjeta no
 * aparece.
 */
export function ConfirmacionCard() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const res = await fetch("/api/settings/whatsapp/confirmacion").catch(() => null);
    if (res?.ok) setEstado((await res.json()) as Estado);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Mientras Meta revisa la plantilla, se mira cada 30 s.
  const enRevision = estado?.plantilla?.status === "pending";
  useEffect(() => {
    if (!enRevision) return;
    const t = setInterval(() => void cargar(), 30_000);
    return () => clearInterval(t);
  }, [enRevision, cargar]);

  async function pedir(init: RequestInit) {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/whatsapp/confirmacion", { ...init, headers: { "content-type": "application/json" } });
      const data = (await res.json().catch(() => null)) as (Estado & { error?: { message?: string } }) | null;
      if (res.ok && data) setEstado(data);
      else setError(data?.error?.message ?? "No se pudo guardar. Probá de nuevo.");
    } catch {
      setError("Sin conexión con el servidor.");
    } finally {
      setOcupado(false);
    }
  }

  if (!estado?.disponible) return null;
  const { politica } = estado;
  const guardar = (cambio: Partial<Estado["politica"]>) =>
    void pedir({ method: "PUT", body: JSON.stringify({ ...politica, ...cambio }) });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <Titulo nivel={2} acento="de turnos">Confirmación</Titulo>
            <CardDescription className="mt-1">
              Antes de cada turno le escribimos al cliente por WhatsApp para que confirme que viene. Si no puede, le
              mandamos el enlace para cambiarlo o cancelarlo.
            </CardDescription>
          </div>
          <Switch
            label="Confirmación de turnos"
            checked={politica.enabled}
            disabled={ocupado}
            onCheckedChange={(enabled) => guardar({ enabled })}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {politica.enabled && (
          <fieldset disabled={ocupado}>
            <legend className="text-sm font-medium">¿Con cuánta anticipación?</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Anticipación del pedido">
              {HORAS_CONFIRMACION.map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={politica.hoursBefore === h}
                  onClick={() => politica.hoursBefore !== h && guardar({ hoursBefore: h })}
                  className={cn(
                    "h-10 rounded-[var(--radio-control)] border px-4 text-sm font-medium transition-[background-color,border-color,box-shadow,transform] duration-[var(--dur-rapida)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    politica.hoursBefore === h ? "boton-primario border-brand bg-brand text-brand-fg" : "boton-secundario border-border-strong bg-background"
                  )}
                >
                  {ROTULO_HORAS[h]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-text-2">
              Un turno reservado con menos anticipación que esta no recibe el pedido: ya tiene su confirmación al reservar.
            </p>
          </fieldset>
        )}

        <EstadoPlantilla estado={estado} ocupado={ocupado} onPedir={() => void pedir({ method: "POST" })} />
        {error && <p className="text-sm text-danger-text" role="alert">{error}</p>}
      </CardContent>
    </Card>
  );
}

function EstadoPlantilla({ estado, ocupado, onPedir }: { estado: Estado; ocupado: boolean; onPedir: () => void }) {
  const t = estado.plantilla;
  const caja = "flex flex-wrap items-start gap-2 rounded-md border p-3 text-xs";
  if (!estado.conectado && t?.status !== "approved") {
    return (
      <p className={cn(caja, "border-warning-soft bg-warning-tint text-warning-text")}>
        <AlertTriangle className="h-4 w-4 shrink-0" />
        Conectá tu número de WhatsApp: al conectarlo se le pide a Meta el mensaje del pedido.
      </p>
    );
  }
  if (t?.status === "approved") {
    return (
      <p className={cn(caja, "border-success-soft bg-success-tint text-success-text")}>
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        Mensaje aprobado por Meta. Se pide solo al conectar el número; mientras Meta lo revisa (suele tardar minutos), no
        sale ningún pedido.
      </p>
    );
  }
  if (t?.status === "pending") {
    return (
      <p className={cn(caja, "border-border bg-subtle text-text-2")}>
        <Clock className="h-4 w-4 shrink-0" />
        Meta está revisando el mensaje del pedido (suele tardar minutos). Mientras tanto no sale ningún pedido.
      </p>
    );
  }
  return (
    <div className={cn(caja, "border-danger-soft bg-danger-tint text-danger-text")}>
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <p className="min-w-[12rem] flex-1">
        {t?.status === "rejected"
          ? `Meta rechazó el mensaje del pedido${t.rejectionReason ? ` (${t.rejectionReason})` : ""}. No sale ningún pedido hasta que lo apruebe.`
          : "Todavía no se le pidió a Meta el mensaje del pedido. No sale ningún pedido hasta que lo apruebe."}
      </p>
      <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={onPedir}>
        {t?.status === "rejected" ? "Volver a pedir" : "Pedir a Meta"}
      </Button>
    </div>
  );
}
