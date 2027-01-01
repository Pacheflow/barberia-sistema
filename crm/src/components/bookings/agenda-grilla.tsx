"use client";
/**
 * Piedra — La grilla del día en computadora: una columna por profesional
 * (hasta 5; en tableta, 3; si hay más, se elige el grupo), filas de 30 min de
 * 60 px, la línea de «ahora» por detrás de las tarjetas y los bloqueos
 * rayados. Solo dibuja: abrir un turno lo decide quien la usa.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { HorariosDto } from "@/lib/barberia-horarios";
import { etiquetaMinuto, jornadaDe, minutoLocal, ocupa } from "@/lib/agenda-vista";
import { cantidad } from "@/lib/vocabulario";
import { Avatar, Segmentado, TarjetaGrilla, type TurnoTarjeta } from "./agenda-piezas";
import { cn } from "@/lib/utils";

const PX_POR_MIN = 2; // 30 min = 60 px

export type TurnoGrilla = TurnoTarjeta & { professionalId: string | null; occupiedUntilUtc?: string | null };

function useAncho(min: number) {
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const m = window.matchMedia(`(min-width: ${min}px)`);
    const f = () => setOk(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [min]);
  return ok;
}

export function AgendaGrilla({
  dia,
  profesionales,
  turnos,
  horarios,
  ahora,
  seleccionado,
  onAbrir,
  disabled,
  cliente,
  palabras = { turno: "turno", turnos: "turnos" },
}: {
  dia: string;
  profesionales: { id: string; name: string }[];
  turnos: TurnoGrilla[];
  horarios: HorariosDto;
  ahora: number;
  seleccionado: string | null;
  onAbrir: (id: string) => void;
  disabled?: boolean;
  /** Texto para quien no tiene ficha (`vocabulario.ocasional`). */
  cliente?: string;
  palabras?: { turno: string; turnos: string };
}) {
  const escritorio = useAncho(1024);
  const porGrupo = escritorio ? 5 : 3;
  const [grupo, setGrupo] = useState(0);
  const grupos = Math.max(1, Math.ceil(profesionales.length / porGrupo));
  const g = Math.min(grupo, grupos - 1);
  const visibles = profesionales.slice(g * porGrupo, g * porGrupo + porGrupo);
  const vivos = turnos.filter(ocupa);

  // El rango del día: la jornada más amplia y cualquier turno que se salga.
  const { inicio, fin } = useMemo(() => {
    let a = Infinity, z = -Infinity;
    for (const p of profesionales) for (const t of jornadaDe(horarios, p.id, dia)) { a = Math.min(a, t.start); z = Math.max(z, t.end); }
    for (const b of vivos) {
      a = Math.min(a, minutoLocal(b.scheduledAt, dia));
      z = Math.max(z, minutoLocal(b.endsAtUtc ?? b.scheduledAt, dia));
    }
    if (!Number.isFinite(a)) { a = 540; z = 1200; }
    return { inicio: Math.max(0, Math.floor(a / 30) * 30), fin: Math.min(1440, Math.ceil(z / 30) * 30) };
  }, [profesionales, horarios, dia, vivos]);
  const filas = Math.max(1, (fin - inicio) / 30);
  const alto = filas * 30 * PX_POR_MIN;
  const hoy = minutoLocal(new Date(ahora), dia);
  const verAhora = hoy >= inicio && hoy <= fin;

  // Al abrir el día, la vista arranca cerca de «ahora» (o del primer turno).
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const primero = vivos.length ? Math.min(...vivos.map((b) => minutoLocal(b.scheduledAt, dia))) : inicio;
    const objetivo = verAhora ? hoy - 60 : primero - 30;
    caja.current?.scrollTo({ top: Math.max(0, (objetivo - inicio) * PX_POR_MIN) });
    // Solo al cambiar de día: no salta mientras alguien mira.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia]);

  return (
    <div className="grilla-agenda flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border bg-background">
      {grupos > 1 && (
        <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
          <span className="text-[13px] text-text-3">Mostrando {visibles.length} de {profesionales.length}</span>
          <Segmentado
            etiqueta="Grupo de profesionales"
            valor={String(g)}
            onChange={(v) => setGrupo(Number(v))}
            opciones={Array.from({ length: grupos }, (_, i) => ({
              valor: String(i),
              texto: profesionales.slice(i * porGrupo, i * porGrupo + porGrupo).map((p) => p.name.split(" ")[0]).join(", "),
            }))}
          />
        </div>
      )}
      <div ref={caja} className="relative min-h-0 flex-1 overflow-auto">
        {/* Encabezado de columnas, fijo al desplazarse. */}
        <div className="sticky top-0 z-30 flex border-b bg-background">
          <div className="w-16 shrink-0 border-r" />
          {visibles.map((p) => {
            const n = vivos.filter((b) => b.professionalId === p.id && b.kind === "session").length;
            return (
              <div key={p.id} className="flex min-w-[180px] flex-1 items-center gap-2 border-r px-4 py-3 last:border-r-0">
                <Avatar nombre={p.name} className="h-7 w-7 text-[11px] lg:hidden" />
                <span className="nombre-columna texto-nombre truncate">{p.name}</span>
                <span className="shrink-0 whitespace-nowrap text-[13px] text-text-3">{cantidad(n, palabras)}</span>
              </div>
            );
          })}
        </div>

        <div className="relative flex" style={{ height: alto }}>
          {/* Horas */}
          <div className="sticky left-0 z-20 w-16 shrink-0 border-r bg-background">
            {Array.from({ length: filas }, (_, i) => (
              <span key={i} className="absolute right-2 text-[13px] text-text-3 tabular-nums" style={{ top: i * 60 + 6 }}>
                {etiquetaMinuto(inicio + i * 30)}
              </span>
            ))}
          </div>

          {/* Columnas */}
          {visibles.map((p) => {
            const tramos = jornadaDe(horarios, p.id, dia);
            // Lo no hábil del profesional, sombreado.
            const fuera: { start: number; end: number }[] = [];
            let c = inicio;
            for (const t of tramos) { if (t.start > c) fuera.push({ start: c, end: Math.min(t.start, fin) }); c = Math.max(c, t.end); }
            if (c < fin) fuera.push({ start: c, end: fin });
            return (
              <div
                key={p.id}
                className="cal-hours relative min-w-[180px] flex-1 border-r last:border-r-0"
                style={{ ["--cal-hour" as string]: "60px" } as React.CSSProperties}
              >
                {fuera.map((f, i) => (
                  <div key={i} className="cal-off absolute inset-x-0" style={{ top: (f.start - inicio) * PX_POR_MIN, height: (f.end - f.start) * PX_POR_MIN }} aria-hidden />
                ))}
                {vivos
                  .filter((b) => b.professionalId === p.id)
                  .map((b) => {
                    const a = minutoLocal(b.scheduledAt, dia), z = minutoLocal(b.endsAtUtc ?? b.scheduledAt, dia);
                    return (
                      <TarjetaGrilla
                        key={b.id}
                        b={b}
                        corta={z - a <= 30}
                        seleccionada={seleccionado === b.id}
                        disabled={disabled}
                        cliente={cliente}
                        onClick={() => onAbrir(b.id)}
                        style={{ top: (a - inicio) * PX_POR_MIN + 3, height: Math.max((z - a) * PX_POR_MIN - 6, 30) }}
                      />
                    );
                  })}
              </div>
            );
          })}

          {/* «Ahora»: por detrás de las tarjetas (z-0 < z-10). */}
          {verAhora && (
            // Avanza sola cada minuto, con transform (no `top`): fluida en
            // teléfonos de gama baja.
            <div
              className="linea-ahora pointer-events-none absolute inset-x-0 top-0 z-[5] transition-transform duration-1000 ease-linear"
              style={{ transform: `translateY(${(hoy - inicio) * PX_POR_MIN}px)` }}
              aria-hidden
            >
              <div className={cn("linea-ahora-trazo ml-16 border-t-2 border-danger")} />
              <span className="linea-ahora-punto absolute left-[58px] top-[-5px] h-3 w-3 rounded-full bg-danger" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
