"use client";

import { useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  cerrarAviso,
  leerAvisos,
  leerAvisosServidor,
  pausarAviso,
  reanudarAviso,
  suscribirAvisos,
  type Aviso,
} from "@/lib/avisos";

const ICONO = { exito: CircleCheck, info: Info, error: CircleAlert } as const;

/**
 * Brasa · Fase 6 — Dónde aparecen los avisos: abajo al centro en
 * computadora; en el celular, encima de la barra de navegación y del botón «Reservar». Entran
 * desde abajo y se van con fundido (`.aviso-flotante`). El de éxito e info
 * se anuncian con cortesía (`status`); el de error, enseguida (`alert`).
 */
export function AvisosFlotantes() {
  const avisos = useSyncExternalStore(suscribirAvisos, leerAvisos, leerAvisosServidor);
  return (
    <div className="avisos-flotantes pointer-events-none fixed inset-x-0 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {avisos.map((a) => (
        <AvisoFlotante key={a.id} aviso={a} />
      ))}
    </div>
  );
}

function AvisoFlotante({ aviso: a }: { aviso: Aviso }) {
  const Icono = ICONO[a.tipo];
  return (
    <div
      role={a.tipo === "error" ? "alert" : "status"}
      onMouseEnter={() => pausarAviso(a.id)}
      onMouseLeave={() => reanudarAviso(a.id)}
      onFocus={() => pausarAviso(a.id)}
      onBlur={() => reanudarAviso(a.id)}
      className={cn(
        "aviso-flotante pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[var(--radio-tarjeta,14px)] border border-border-strong bg-background py-2.5 pl-3.5 pr-2 text-[14px] text-foreground shadow-pop",
        `aviso-${a.tipo}`,
        a.saliendo && "aviso-saliendo"
      )}
    >
      <Icono
        aria-hidden
        className={cn(
          "h-[18px] w-[18px] shrink-0",
          a.tipo === "exito" && "text-success-text",
          a.tipo === "error" && "text-danger-text",
          a.tipo === "info" && "text-text-2"
        )}
        strokeWidth={2}
      />
      <p className="min-w-0 flex-1 leading-snug">{a.texto}</p>
      {a.accion && (
        <button
          type="button"
          onClick={() => {
            a.accion?.alHacer();
            cerrarAviso(a.id);
          }}
          className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold text-brand-text hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {a.accion.etiqueta}
        </button>
      )}
      <button
        type="button"
        onClick={() => cerrarAviso(a.id)}
        aria-label="Cerrar aviso"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-text-3 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
