"use client";

import { useLayoutEffect, useState } from "react";
import { NegocioMarca } from "@/components/brand-mark";
import type { Branding } from "@/lib/branding";

type Lugar = "panel" | "reservas";
const clave = (lugar: Lugar) => `carga-vista:${lugar}`;
const MINIMO_MS = 700;
const MAXIMO_MS = 2500;
const SALIDA_MS = 320;

/**
 * La decisión se toma UNA vez por carga de la página: en desarrollo React
 * corre los efectos dos veces (modo estricto) y la segunda vuelta leería la
 * marca que dejó la primera y la cerraría al instante. Al terminar de
 * mostrarse queda en `false` para las navegaciones siguientes.
 */
const decision: Partial<Record<Lugar, boolean>> = {};
function debeMostrar(lugar: Lugar): boolean {
  const previa = decision[lugar];
  if (previa !== undefined) return previa;
  let mostrar = false;
  try {
    mostrar = sessionStorage.getItem(clave(lugar)) !== "1";
    sessionStorage.setItem(clave(lugar), "1");
  } catch {
    mostrar = false; // sin almacenamiento (modo privado estricto): no se muestra
  }
  decision[lugar] = mostrar;
  return mostrar;
}

/**
 * Brasa · Fase 5 — La pantalla de carga al entrar al panel o a la página de
 * reservas: logo, nombre en grande, subtítulo en la serif del acento, una
 * línea diagonal y una barra fina que se llena. CSS puro (ver
 * `.pantalla-carga` en globals.css).
 *
 * - Una vez por sesión del navegador (`sessionStorage`, por lugar).
 * - Nunca retrasa: se va en cuanto la página terminó de cargar, con un
 *   mínimo de ~700 ms para que no parpadee y un máximo de 2,5 s.
 * - Si ya se vio, un guion mínimo la esconde ANTES del primer pintado
 *   agregando una regla en <head> (React 19 tolera nodos ajenos ahí; tocar
 *   los atributos de <html> rompería la hidratación).
 * - Movimiento reducido: sin animación, solo un fundido corto.
 * - En los temas que no son Brasa usa la misma estructura con sus colores.
 */
export function PantallaCarga({
  lugar,
  branding,
  subtitulo,
}: {
  lugar: Lugar;
  branding: Pick<Branding, "name" | "accent" | "favicon">;
  subtitulo?: string | null;
}) {
  const [fase, setFase] = useState<"visible" | "saliendo" | "fuera">("visible");

  useLayoutEffect(() => {
    if (!debeMostrar(lugar)) {
      setFase("fuera");
      return;
    }
    const montada = performance.now();
    let salida = 0, fin = 0;
    const irse = () => {
      const espera = Math.max(0, MINIMO_MS - (performance.now() - montada));
      salida = window.setTimeout(() => {
        setFase("saliendo");
        fin = window.setTimeout(() => {
          decision[lugar] = false;
          setFase("fuera");
        }, SALIDA_MS);
      }, espera);
    };
    const tope = window.setTimeout(irse, MAXIMO_MS);
    const lista = () => { window.clearTimeout(tope); irse(); };
    if (document.readyState === "complete") lista();
    else window.addEventListener("load", lista, { once: true });
    return () => {
      window.removeEventListener("load", lista);
      window.clearTimeout(tope);
      window.clearTimeout(salida);
      window.clearTimeout(fin);
    };
  }, [lugar]);

  if (fase === "fuera") return null;
  const guion = `try{if(sessionStorage.getItem(${JSON.stringify(clave(lugar))})==="1"&&!document.getElementById("carga-oculta-${lugar}")){var s=document.createElement("style");s.id="carga-oculta-${lugar}";s.textContent='.pantalla-carga[data-lugar="${lugar}"]{display:none}';document.head.appendChild(s)}}catch(e){}`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: guion }} />
      <div
        className={fase === "saliendo" ? "pantalla-carga saliendo" : "pantalla-carga"}
        data-lugar={lugar}
        role="status"
        aria-label={`Cargando ${branding.name}`}
      >
        <span className="carga-linea" aria-hidden />
        <div className="carga-logo" aria-hidden>
          <NegocioMarca branding={branding} className="h-[72px] w-[72px] rounded-2xl text-[30px]" />
        </div>
        <p className="carga-nombre" aria-hidden>{branding.name}</p>
        {subtitulo && <p className="carga-subtitulo" aria-hidden>{subtitulo}</p>}
        <span className="carga-barra" aria-hidden><span /></span>
      </div>
    </>
  );
}
