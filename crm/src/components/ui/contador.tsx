"use client";

import { useEffect, useRef, useState } from "react";

const NUMERO = /\d{1,3}(?:\.\d{3})+|\d+/;
const conPuntos = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * Brasa · Fase 5 — Un número de indicador que cuenta hasta su valor al
 * cargar (≤ 600 ms), y desde el anterior cuando cambia. Toma el primer
 * número del texto («Gs. 1.230.000», «8», «75 %») y respeta lo de alrededor
 * y los puntos de miles. Con movimiento reducido, o si el texto no trae un
 * entero, se muestra directo. Los lectores de pantalla leen el valor final.
 */
export function Contador({ texto, duracion = 600 }: { texto: string; duracion?: number }) {
  const m = texto.match(NUMERO);
  const crudo = m?.[0] ?? "";
  const objetivo = m ? Number(crudo.replace(/\./g, "")) : NaN;
  const puntos = crudo.includes(".") || objetivo >= 1000;
  const [actual, setActual] = useState<number | null>(null);
  const previo = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(objetivo) || objetivo === 0) {
      previo.current = Number.isFinite(objetivo) ? objetivo : 0;
      setActual(null);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      previo.current = objetivo;
      setActual(null);
      return;
    }
    const desde = previo.current, inicio = performance.now();
    let id = 0;
    const paso = (t: number) => {
      const k = Math.min(1, (t - inicio) / duracion);
      const suave = 1 - Math.pow(1 - k, 3);
      setActual(Math.round(desde + (objetivo - desde) * suave));
      if (k < 1) id = requestAnimationFrame(paso);
      else { previo.current = objetivo; setActual(null); }
    };
    id = requestAnimationFrame(paso);
    return () => { cancelAnimationFrame(id); previo.current = objetivo; };
  }, [objetivo, duracion]);

  if (actual === null || !m) return <>{texto}</>;
  const visible = texto.replace(crudo, puntos ? conPuntos(actual) : String(actual));
  return (
    <>
      <span aria-hidden>{visible}</span>
      <span className="sr-only">{texto}</span>
    </>
  );
}
