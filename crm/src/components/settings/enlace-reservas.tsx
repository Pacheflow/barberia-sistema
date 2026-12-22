"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * Parte 5 — El enlace de la página pública de reservas, para compartirlo
 * (Instagram, WhatsApp, un QR en el local).
 */
export function EnlaceReservas({ url, activa }: { url: string; activa: boolean }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sin portapapeles: queda el texto para seleccionar */ }
  }
  return (
    <section aria-labelledby="enlace-reservas" className="mb-6 rounded-xl border border-border bg-background p-4 sm:p-5">
      <h2 id="enlace-reservas" className="text-[16px] font-semibold">Tu página de reservas</h2>
      <p className="mt-1 text-[14px] text-text-2">
        {activa ? "Compartila donde quieras: tus clientes eligen servicio, profesional, día y hora, y el turno aparece en tu agenda." : "Se abre a tus clientes cuando actives la agenda."}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-subtle px-3 py-2.5 text-[14px]">{url}</code>
        {activa && (
          <div className="flex gap-2">
            <button type="button" onClick={() => void copiar()} className={cn("h-10 rounded-[var(--radio-control)] border border-border-strong bg-background px-4 text-[14px] font-semibold", FOCO)} aria-live="polite">{copiado ? "Copiado" : "Copiar"}</button>
            <a href={url} target="_blank" rel="noopener noreferrer" className={cn("flex h-10 items-center rounded-[var(--radio-control)] border border-border-strong bg-background px-4 text-[14px] font-semibold", FOCO)}>Abrir</a>
          </div>
        )}
      </div>
    </section>
  );
}
