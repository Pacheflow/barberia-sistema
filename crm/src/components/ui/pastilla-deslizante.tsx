"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Brasa · movimiento — La pastilla del ítem activo que SE DESLIZA al nuevo
 * ítem (barra lateral, selectores segmentados) en lugar de saltar.
 *
 * Se mide el hijo marcado (`aria-current="page"`, `aria-pressed="true"`,
 * `aria-selected="true"` o `data-activo="true"`) y la pastilla viaja con
 * `transform`. Mientras no se midió (primer pintado del servidor), el ítem
 * activo pinta su propio fondo: el contenedor recibe `data-pastilla="lista"`
 * recién cuando la pastilla ya está en su lugar, y los ítems sueltan su fondo
 * con `group-data-[pastilla=lista]:bg-transparent`.
 */
const ACTIVO = '[aria-current="page"],[aria-pressed="true"],[aria-selected="true"],[data-activo="true"]';

export function usePastillaDeslizante<T extends HTMLElement>(clave: unknown) {
  const ref = useRef<T>(null);
  const [caja, setCaja] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [animar, setAnimar] = useState(false);

  useLayoutEffect(() => {
    const cont = ref.current;
    if (!cont) return;
    const medir = () => {
      const el = cont.querySelector<HTMLElement>(ACTIVO);
      if (!el) return setCaja(null);
      const c = cont.getBoundingClientRect(), r = el.getBoundingClientRect();
      setCaja({ x: r.left - c.left + cont.scrollLeft, y: r.top - c.top + cont.scrollTop, w: r.width, h: r.height });
    };
    medir();
    // Recién después del primer lugar se anima: al cargar no viaja desde 0.
    const id = requestAnimationFrame(() => setAnimar(true));
    const obs = new ResizeObserver(medir);
    obs.observe(cont);
    return () => {
      cancelAnimationFrame(id);
      obs.disconnect();
    };
  }, [clave]);

  return { ref, caja, animar };
}

export function Pastilla({
  caja,
  animar,
  className,
}: {
  caja: { x: number; y: number; w: number; h: number } | null;
  animar: boolean;
  className?: string;
}) {
  if (!caja) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-0 top-0 z-0 rounded-[inherit]",
        animar && "transition-[transform,width,height] duration-[var(--dur-lenta)] ease-[var(--curva)]",
        className
      )}
      style={{ transform: `translate3d(${caja.x}px, ${caja.y}px, 0)`, width: caja.w, height: caja.h }}
    />
  );
}
