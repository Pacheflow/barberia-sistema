"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Ellipsis, LogOut, X } from "lucide-react";
import { NegocioMarca } from "@/components/brand-mark";
import { Pastilla, usePastillaDeslizante } from "@/components/ui/pastilla-deslizante";
import { BotonInstalar } from "@/components/pwa";
import { BotonActivarAvisos } from "@/components/activar-avisos";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Branding } from "@/lib/branding";
import type { Apariencia } from "@/lib/temas";
import { agendaNav, isAgendaNavActive, rolLegible, type NavItem } from "@/lib/nav";
import { cn, initials } from "@/lib/utils";
import { vocabularioDe } from "@/lib/vocabulario";

/**
 * Piedra — La navegación del modo agendamiento, en tres tamaños:
 *
 * - ≥ 1024 px: barra lateral de 232 px (negocio arriba, usuario abajo).
 * - 640–1023 px: la misma barra, solo iconos (72 px).
 * - < 640 px: sin barra lateral; barra inferior fija con Inicio, Agenda,
 *   Clientes, WhatsApp y «Más».
 *
 * La lógica (no leídos, sonido, avisos, cerrar sesión) sigue en `AppNav`:
 * aquí solo se pinta.
 */

export type PropsNavegacionAgenda = {
  branding: Branding;
  ciudad?: string | null;
  pathname: string;
  unread: number;
  userName: string;
  role: string;
  apariencia: Apariencia;
  agenda: boolean;
  /** Parte 4 — módulos del plan del negocio. */
  modulos: readonly string[];
  /** Parte 6 — Recepción habilitada en Finanzas. */
  finanzasCarga?: boolean;
  campana: React.ReactNode;
  version: React.ReactNode;
  versionTitulo: string;
  onSalir: () => void;
};

const foco = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

/** El contador de no leídos (lleno: barra lateral; punto: rail e inferior). */
function NoLeidos({ unread, punto = false }: { unread: number; punto?: boolean }) {
  if (unread <= 0) return null;
  if (punto) {
    return (
      <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full border-2 border-barra bg-brand" aria-hidden />
    );
  }
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-brand-fg">
      {unread > 99 ? "99+" : unread}
    </span>
  );
}

function ItemLateral({ item, activo, unread }: { item: NavItem; activo: boolean; unread: number }) {
  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={activo ? "page" : undefined}
      className={cn(
        "relative z-10 flex h-11 w-11 items-center justify-center gap-3 rounded-md text-[15px] font-medium transition-[color,background-color] duration-[var(--dur-media)] ease-[var(--curva)] lg:h-10 lg:w-full lg:justify-start lg:px-3",
        foco,
        activo
          ? "bg-riel-activo text-riel-activo-texto group-data-[pastilla=lista]/nav:bg-transparent"
          : "text-text-2 hover:bg-accent hover:text-foreground"
      )}
    >
      <item.icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
      <span className="sr-only lg:not-sr-only">{item.label}</span>
      {item.badge && (
        <>
          {unread > 0 && <span className="sr-only">, {unread} sin leer</span>}
          <span className="hidden lg:contents">
            <NoLeidos unread={unread} />
          </span>
          <span className="lg:hidden">
            <NoLeidos unread={unread} punto />
          </span>
        </>
      )}
    </Link>
  );
}

/** Lo de la cuenta: tema, sonido, avisos, instalar, salir y la versión. */
function OpcionesCuenta({
  apariencia,
  campana,
  version,
  versionTitulo,
  onSalir,
}: Pick<PropsNavegacionAgenda, "apariencia" | "campana" | "version" | "versionTitulo" | "onSalir">) {
  const fila = cn("flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-[14px] text-text-2 hover:bg-accent hover:text-foreground", foco);
  return (
    <>
      <div className="flex min-h-11 items-center justify-between rounded-md px-3 text-[14px] text-text-2">
        Tema
        <ThemeToggle initial={apariencia} />
      </div>
      <div className="flex min-h-11 items-center justify-between rounded-md px-3 text-[14px] text-text-2">
        Sonido de mensajes
        {campana}
      </div>
      <BotonActivarAvisos className={fila} />
      <BotonInstalar className={fila} />
      <button type="button" onClick={onSalir} className={fila}>
        <LogOut className="h-5 w-5 shrink-0 text-text-3" strokeWidth={1.8} aria-hidden />
        Cerrar sesión
      </button>
      <p className="px-3 pb-1 pt-1.5 font-mono text-[11px] tracking-[0.04em] text-text-3" title={versionTitulo}>
        {version}
      </p>
    </>
  );
}

/** Cierra con Escape o con un clic afuera. */
function useCerrarAfuera(abierto: boolean, cerrar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) cerrar();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto, cerrar]);
  return ref;
}

/**
 * Bajo el nombre del negocio: la ciudad. En Brasa, la barbería se presenta
 * como «Barber club · Asunción» (la guía de la marca).
 */
function subtituloNegocio(branding: Branding, apariencia: Apariencia, ciudad?: string | null): string | null {
  const lugar = ciudad ?? branding.ciudad;
  if (apariencia.tema === "brasa" && branding.rubro === "barberia") return ["Barber club", lugar].filter(Boolean).join(" · ");
  return lugar ?? null;
}

export function BarraLateralAgenda(p: PropsNavegacionAgenda) {
  const { principales, ajustes } = agendaNav({ agenda: p.agenda, role: p.role, modulos: p.modulos, finanzasCarga: p.finanzasCarga, clientes: vocabularioDe(p.branding.rubro).clientes });
  const [cuenta, setCuenta] = useState(false);
  const ref = useCerrarAfuera(cuenta, () => setCuenta(false));
  const activo = (href: string) => isAgendaNavActive(p.pathname, href);
  const pastilla = usePastillaDeslizante<HTMLElement>(p.pathname);
  const subtitulo = subtituloNegocio(p.branding, p.apariencia, p.ciudad);

  return (
    <aside
      className="hidden w-[72px] shrink-0 flex-col items-center border-r bg-barra px-3 pb-4 pt-5 text-foreground sm:flex lg:w-[232px] lg:items-stretch lg:px-4"
      aria-label="Navegación"
    >
      {/* El negocio: iniciales (o logo) en el acento, nombre y ciudad. */}
      <div className="flex items-center gap-3 lg:px-1" title={p.branding.name}>
        <NegocioMarca branding={p.branding} />
        <div className="hidden min-w-0 lg:block">
          <p className="nombre-negocio line-clamp-2 text-[15px] font-semibold leading-tight">{p.branding.name}</p>
          {subtitulo && <p className="truncate text-[13px] text-text-3">{subtitulo}</p>}
        </div>
      </div>

      <nav
        ref={pastilla.ref}
        data-pastilla={pastilla.caja ? "lista" : undefined}
        className="group/nav relative mt-7 flex flex-col items-center gap-1.5 lg:items-stretch"
        aria-label="Secciones"
      >
        <Pastilla caja={pastilla.caja} animar={pastilla.animar} className="rounded-md bg-riel-activo" />
        {principales.map((item) => (
          <ItemLateral key={item.href} item={item} activo={activo(item.href)} unread={p.unread} />
        ))}
      </nav>

      <div className="flex-1" />

      <div className="flex flex-col items-center lg:items-stretch">
        <ItemLateral item={ajustes} activo={activo(ajustes.href)} unread={0} />
      </div>

      <div ref={ref} className="relative mt-3 w-full border-t pt-3">
        <button
          type="button"
          onClick={() => setCuenta((v) => !v)}
          aria-expanded={cuenta}
          aria-haspopup="dialog"
          aria-label={`Tu cuenta: ${p.userName}, ${rolLegible(p.role)}`}
          className={cn("flex w-full items-center justify-center gap-3 rounded-md p-1 text-left hover:bg-accent lg:justify-start lg:px-1.5 lg:py-1.5", foco)}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold text-text-2">
            {initials(p.userName)}
          </span>
          <span className="hidden min-w-0 lg:block">
            <span className="block truncate text-[14px] font-semibold">{p.userName}</span>
            <span className="block truncate text-[13px] text-text-3">{rolLegible(p.role)}</span>
          </span>
        </button>
        {cuenta && (
          <div
            role="dialog"
            aria-label="Tu cuenta"
            className="absolute bottom-0 left-full z-50 ml-3 w-64 space-y-0.5 rounded-lg border bg-popover p-2 text-popover-foreground shadow-pop lg:bottom-full lg:left-0 lg:mb-2 lg:ml-0"
          >
            <OpcionesCuenta {...p} />
          </div>
        )}
      </div>
    </aside>
  );
}

export function BarraInferiorAgenda(p: PropsNavegacionAgenda) {
  const { principales, ajustes } = agendaNav({ agenda: p.agenda, role: p.role, modulos: p.modulos, finanzasCarga: p.finanzasCarga, clientes: vocabularioDe(p.branding.rubro).clientes });
  const [mas, setMas] = useState(false);
  const ref = useCerrarAfuera(mas, () => setMas(false));
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const activo = (href: string) => isAgendaNavActive(p.pathname, href);

  useEffect(() => {
    setMas(false);
  }, [p.pathname]);
  useEffect(() => {
    if (mas) cerrarRef.current?.focus();
  }, [mas]);

  const celda = (contenido: React.ReactNode, act: boolean, etiqueta: string) => (
    <>
      <span
        className={cn(
          "relative flex h-8 w-14 items-center justify-center rounded-full transition-colors",
          act ? "bg-riel-activo text-riel-activo-texto" : "text-text-3"
        )}
      >
        {contenido}
      </span>
      <span className={cn("text-[12px] leading-none", act ? "font-semibold text-foreground" : "text-text-3")}>
        {etiqueta}
      </span>
    </>
  );

  return (
    <>
      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-barra pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {principales.map((item) => {
          const act = activo(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={act ? "page" : undefined}
              className={cn("flex min-h-16 flex-1 flex-col items-center justify-center gap-1 py-2", foco)}
            >
              {celda(
                <>
                  <item.icon className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />
                  {item.badge && <NoLeidos unread={p.unread} punto />}
                </>,
                act,
                item.label
              )}
              {item.badge && p.unread > 0 && <span className="sr-only">, {p.unread} sin leer</span>}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMas(true)}
          aria-expanded={mas}
          aria-haspopup="dialog"
          className={cn("flex min-h-16 flex-1 flex-col items-center justify-center gap-1 py-2", foco)}
        >
          {celda(<Ellipsis className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />, mas || activo(ajustes.href), "Más")}
        </button>
      </nav>

      {mas && (
        <div className="fixed inset-0 z-50 bg-overlay sm:hidden">
          <div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label="Más opciones"
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-lg border-t bg-popover px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 text-popover-foreground shadow-pop"
          >
            <div className="flex items-center gap-3 px-2 pb-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold text-text-2">
                {initials(p.userName)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{p.userName}</span>
                <span className="block truncate text-[13px] text-text-3">{rolLegible(p.role)}</span>
              </span>
              <button
                ref={cerrarRef}
                type="button"
                onClick={() => setMas(false)}
                aria-label="Cerrar"
                className={cn("flex h-11 w-11 items-center justify-center rounded-md text-text-3 hover:bg-accent", foco)}
              >
                <X className="h-5 w-5" strokeWidth={1.8} aria-hidden />
              </button>
            </div>
            <Link
              href={ajustes.href}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-md px-3 text-[14px] font-medium hover:bg-accent",
                activo(ajustes.href) ? "bg-accent text-foreground" : "text-text-2",
                foco
              )}
            >
              <ajustes.icon className="h-5 w-5 shrink-0 text-text-3" strokeWidth={1.8} aria-hidden />
              {ajustes.label}
            </Link>
            <div className="my-2 border-t" />
            <OpcionesCuenta {...p} />
          </div>
        </div>
      )}
    </>
  );
}
