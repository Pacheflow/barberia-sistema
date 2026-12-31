"use client";
/**
 * Piedra — Piezas de la agenda: solo presentación. La lógica (cargar,
 * reservar, iniciar, cobrar…) vive en `agenda-barberia-client.tsx` y en
 * `gestion-atencion.tsx`, sin cambios de reglas.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import {
  estadoDe,
  ESTILO_ESTADO,
  ETIQUETA_CORTA,
  ETIQUETA_ESTADO,
  etiquetaMinuto,
  hora,
  origenCorto,
  rangoHoras,
  type Estado,
  type TurnoVista,
} from "@/lib/agenda-vista";
import { Pastilla, usePastillaDeslizante } from "@/components/ui/pastilla-deslizante";
import { cn, initials } from "@/lib/utils";

export const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

/** Lo que una tarjeta necesita además del estado. */
export type TurnoTarjeta = TurnoVista & {
  id: string;
  contactName?: string | null;
  serviceNameSnapshot?: string | null;
  professionalNameSnapshot?: string | null;
  notes?: string | null;
};

/** Quién viene; sin ficha, el texto del rubro («Cliente ocasional», «Paciente sin ficha»). */
export function nombreTurno(b: TurnoTarjeta, ocasional = "Cliente ocasional"): string {
  if (b.kind === "block") return b.notes?.trim() || "Bloqueo";
  return b.contactName || ocasional;
}

export function ChipEstado({ estado, className }: { estado: Estado; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12px] font-semibold", ESTILO_ESTADO[estado].chip, className)}>
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

export function Avatar({ nombre, className }: { nombre: string; className?: string }) {
  return (
    <span
      className={cn("avatar-contacto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold text-text-2", className)}
      aria-hidden
    >
      {initials(nombre)}
    </span>
  );
}

/** Tarjeta de la grilla: barra de estado de 3 px, horario, chip, cliente y servicio. */
/**
 * Brasa · Fase 5 — `true` durante 900 ms cuando el estado cambia después del
 * primer render (típicamente por SSE): la tarjeta destella con su color.
 */
function useDestello(estado: string): boolean {
  const previo = useRef(estado);
  const [activo, setActivo] = useState(false);
  useEffect(() => {
    if (previo.current === estado) return;
    previo.current = estado;
    setActivo(true);
    const t = setTimeout(() => setActivo(false), 900);
    return () => clearTimeout(t);
  }, [estado]);
  return activo;
}

export function TarjetaGrilla({
  b,
  corta,
  seleccionada,
  style,
  onClick,
  disabled,
  cliente,
}: {
  b: TurnoTarjeta;
  /** Turno de 30 min o menos: solo horario y cliente. */
  corta: boolean;
  seleccionada: boolean;
  style: React.CSSProperties;
  onClick: () => void;
  disabled?: boolean;
  cliente?: string;
}) {
  const e = estadoDe(b), s = ESTILO_ESTADO[e], origen = origenCorto(b);
  const destello = useDestello(e);
  if (e === "bloqueo") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        style={style}
        className={cn("booking-hatch absolute inset-x-1.5 z-10 overflow-hidden rounded-md px-3 py-2 text-left text-[13px] text-text-2", seleccionada && "ring-2 ring-brand", FOCO)}
      >
        <span className="font-medium">{nombreTurno(b)}</span>
        {b.notes?.trim() && <span className="text-text-3"> · Bloqueo</span>}
        <span className="sr-only">{b.notes?.trim() ? "" : " · Bloqueo"} · {rangoHoras(b.scheduledAt, b.endsAtUtc)}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={style}
      aria-label={`${nombreTurno(b, cliente)}, ${rangoHoras(b.scheduledAt, b.endsAtUtc)}, ${ETIQUETA_ESTADO[e]}`}
      className={cn(
        "tarjeta-clic absolute inset-x-1.5 z-10 flex overflow-hidden rounded-md border text-left hover:shadow-md",
        `estado-${e}`,
        destello && "destello-estado",
        s.tarjeta,
        seleccionada && "border-2 border-solid border-brand",
        FOCO
      )}
    >
      <span className={cn("my-2 ml-1.5 w-[3px] shrink-0 rounded-full", s.barra)} aria-hidden />
      <span className="tarjeta-turno flex min-w-0 flex-1 flex-col gap-0.5 px-2.5 py-1.5">
        <span className="flex items-start justify-between gap-2">
          <span className="truncate text-[13px] text-text-2">
            {hora(b.scheduledAt)}
            {b.endsAtUtc && <span className="tarjeta-turno-fin"> – {hora(b.endsAtUtc)}</span>}
          </span>
          {/* El estado siempre con palabra, también en las tarjetas cortas. */}
          <span className={cn("shrink-0 text-[12px] font-semibold", s.chip.split(" ").find((c) => c.startsWith("text-")))} aria-hidden>{ETIQUETA_CORTA[e]}</span>
        </span>
        <span className={cn("texto-nombre truncate", s.texto)}>{nombreTurno(b, cliente)}</span>
        {!corta && (
          <span className="truncate text-[13px] text-text-2">
            {b.serviceNameSnapshot}
            {origen && ` · ${origen}`}
          </span>
        )}
      </span>
    </button>
  );
}

/** Fila de la lista del día: hora a la izquierda y tarjeta con barra de estado. */
export function FilaLista({
  b,
  onClick,
  disabled,
  seleccionada,
  cliente,
}: {
  b: TurnoTarjeta;
  onClick: () => void;
  disabled?: boolean;
  seleccionada?: boolean;
  cliente?: string;
}) {
  const e = estadoDe(b), s = ESTILO_ESTADO[e], origen = origenCorto(b);
  const destello = useDestello(e);
  return (
    <li className="flex gap-3">
      <span className={cn("w-12 shrink-0 pt-3.5 text-[15px] font-semibold tabular-nums", e === "en_curso" ? "text-brand-text" : e === "realizada" ? "text-text-3" : "text-foreground")}>
        {hora(b.scheduledAt)}
      </span>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn("tarjeta-clic flex min-h-[64px] min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-lg border text-left", `estado-${e}`, destello && "destello-estado", s.tarjeta, seleccionada && "border-2 border-solid border-brand", FOCO)}
      >
        <span className={cn("ml-0 h-full w-[3px] shrink-0 self-stretch", s.barra)} aria-hidden />
        <span className="min-w-0 flex-1 py-3">
          <span className={cn("texto-nombre block truncate", s.texto)}>{nombreTurno(b, cliente)}</span>
          <span className="block truncate text-[14px] text-text-2">
            {e === "bloqueo"
              ? rangoHoras(b.scheduledAt, b.endsAtUtc)
              : [b.serviceNameSnapshot, b.professionalNameSnapshot].filter(Boolean).join(" · ")}
            {origen && e !== "bloqueo" ? ` · ${origen}` : ""}
          </span>
        </span>
        <ChipEstado estado={e} className="mr-3" />
      </button>
    </li>
  );
}

/** Un hueco libre: tarjeta punteada que invita a reservar. */
export function FilaHueco({ inicio, fin, profesional, onReservar }: { inicio: number; fin: number; profesional?: string; onReservar: () => void }) {
  return (
    <li className="flex gap-3">
      <span className="w-12 shrink-0 pt-3.5 text-[15px] font-semibold tabular-nums text-text-3">{etiquetaMinuto(inicio)}</span>
      <button
        type="button"
        onClick={onReservar}
        className={cn("flex min-h-[56px] flex-1 items-center justify-between gap-3 rounded-lg border border-dashed border-border-strong px-4 text-left text-[14px] text-text-2 hover:bg-background", FOCO)}
      >
        <span>
          <span className="font-semibold text-foreground">Hueco disponible</span>
          <span className="block text-[13px]">
            {etiquetaMinuto(inicio)} – {etiquetaMinuto(fin)}
            {profesional ? ` · ${profesional}` : ""}
          </span>
        </span>
        <span className="text-[13px] font-semibold text-brand-text">Reservar</span>
      </button>
    </li>
  );
}

/** Selector segmentado (Día / Semana / Lista; Hoy / Semana / Mes). */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onChange,
  etiqueta,
  disabled,
  tono = "neutro",
}: {
  opciones: { valor: T; texto: string }[];
  valor: T;
  onChange: (v: T) => void;
  etiqueta: string;
  disabled?: boolean;
  /** Brasa: lo elegido en crema (`neutro`) o en el acento (`acento`). */
  tono?: "neutro" | "acento";
}) {
  // La pastilla de lo elegido se desliza entre opciones (Brasa · movimiento).
  const pastilla = usePastillaDeslizante<HTMLDivElement>(valor);
  return (
    <div
      ref={pastilla.ref}
      role="radiogroup"
      aria-label={etiqueta}
      data-pastilla={pastilla.caja ? "lista" : undefined}
      className="segmentado group/seg relative inline-flex rounded-md bg-secondary p-1"
    >
      <Pastilla
        caja={pastilla.caja}
        animar={pastilla.animar}
        className={cn("segmentado-pastilla rounded-sm", tono === "acento" ? "segmentado-pastilla-acento" : "")}
      />
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          data-activo={valor === o.valor ? "true" : undefined}
          disabled={disabled}
          onClick={() => onChange(o.valor)}
          className={cn(
            "segmentado-opcion relative z-10 h-9 rounded-sm px-4 text-[14px] font-medium transition-colors duration-[var(--dur-media)]",
            valor === o.valor
              ? cn("text-foreground", tono === "acento" ? "segmentado-activo-acento" : "segmentado-activo")
              : "text-text-2 hover:text-foreground",
            FOCO
          )}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/**
 * El panel lateral: columna fija desde 1280 px; por debajo, hoja a pantalla
 * completa (teléfono) o cajón a la derecha (tableta, también 1024 px) sobre un
 * velo: a 1024 px una columna fija de 400 px dejaba la grilla en ~390 px.
 */
export function PanelLateral({
  titulo,
  tituloRef,
  onCerrar,
  ancho = "angosto",
  pie,
  children,
}: {
  titulo: string;
  tituloRef?: React.Ref<HTMLHeadingElement>;
  onCerrar: () => void;
  /** angosto = 312 px (detalle del turno); ancho = 400 px (formularios). */
  ancho?: "angosto" | "ancho";
  pie?: React.ReactNode;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-overlay xl:static xl:z-auto xl:block xl:shrink-0 xl:bg-transparent">
      <section
        ref={panel}
        aria-label={titulo}
        className={cn(
          "panel-lateral flex h-full w-full flex-col bg-background sm:w-[420px] sm:border-l sm:shadow-pop xl:h-auto xl:max-h-full xl:rounded-lg xl:border xl:shadow-none",
          ancho === "ancho" ? "xl:w-[400px]" : "xl:w-[312px]"
        )}
      >
        <header className="flex items-center gap-2 px-4 pb-2 pt-3 sm:px-6 sm:pt-5">
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Volver"
            className={cn("-ml-2 flex h-11 w-11 items-center justify-center rounded-md text-foreground hover:bg-accent sm:hidden", FOCO)}
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          </button>
          <h2 ref={tituloRef} tabIndex={-1} className="titulo-seccion min-w-0 flex-1 truncate focus:outline-none">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar panel"
            className={cn("hidden h-9 w-9 items-center justify-center rounded-md text-text-3 hover:bg-accent hover:text-foreground sm:flex", FOCO)}
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-6">{children}</div>
        {pie && <footer className="border-t bg-background px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 sm:px-6">{pie}</footer>}
      </section>
    </div>
  );
}

/** Esqueleto de carga (en vez de «Cargando…»). */
export function Esqueleto({ className }: { className?: string }) {
  return <div className={cn("esqueleto rounded-md", className)} aria-hidden />;
}
