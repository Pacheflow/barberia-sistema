"use client";

import { avisar } from "@/lib/avisos";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Trash2 } from "lucide-react";
import type { Branding } from "@/lib/branding";
import { MAX_PORTADA_BYTES, PORTADA_MIMES, urlPortada } from "@/lib/portada";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Brasa — La foto de portada: el local o el barbero, detrás del nombre grande
 * en el ingreso y en la página de reservas. Opcional; sin foto se ve el
 * degradado con el nombre (la vista previa muestra los dos casos tal cual).
 */
export function PortadaCard({ branding }: { branding: Branding }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actual, setActual] = useState(branding.portada);
  const src = urlPortada(actual);

  async function subir(file: File) {
    setError(null);
    if (file.size > MAX_PORTADA_BYTES) {
      setError(`La foto no puede pasar de ${MAX_PORTADA_BYTES / 1024 / 1024} MB.`);
      return;
    }
    setSubiendo(true);
    const res = await fetch("/api/settings/branding/portada", {
      method: "PUT",
      headers: { "content-type": file.type || "application/octet-stream" },
      body: file,
    }).catch(() => null);
    setSubiendo(false);
    if (!res?.ok) {
      const data = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(data?.error?.message ?? "No se pudo subir la foto");
      return;
    }
    const data = (await res.json()) as { portada: Branding["portada"] };
    setActual(data.portada);
    avisar("Foto de portada actualizada");
    router.refresh();
  }

  async function quitar() {
    setError(null);
    setSubiendo(true);
    const res = await fetch("/api/settings/branding/portada", { method: "DELETE" }).catch(() => null);
    setSubiendo(false);
    if (!res?.ok) {
      setError("No se pudo quitar la foto");
      return;
    }
    setActual(null);
    avisar("Foto de portada quitada");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Foto de portada</CardTitle>
        <p className="text-sm text-text-3">
          Opcional. Se ve detrás del nombre de tu negocio al entrar al panel y en tu página de reservas.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className="portada-escena relative flex h-40 items-end overflow-hidden rounded-lg border border-border"
          aria-label={actual ? "Vista previa de la foto de portada" : "Sin foto: se ve el degradado con el nombre"}
          role="img"
        >
          {src && (
            // Archivo de una ruta propia, ya liviano: sin el optimizador de imágenes.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="portada-foto absolute inset-0 h-full w-full object-cover" />
          )}
          <span aria-hidden className="portada-nombre relative px-4 pb-1 leading-none">
            {branding.name}
          </span>
        </div>

        <input
          ref={input}
          type="file"
          accept={PORTADA_MIMES.join(",")}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void subir(f);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={subiendo} onClick={() => input.current?.click()}>
            <ImageUp className="h-4 w-4" />
            {subiendo ? "Subiendo…" : actual ? "Cambiar foto" : "Subir foto"}
          </Button>
          {actual && (
            <Button variant="ghost" disabled={subiendo} onClick={() => void quitar()}>
              <Trash2 className="h-4 w-4" /> Quitar
            </Button>
          )}
        </div>
        <p className="text-xs text-text-3">
          JPG, PNG o WebP, hasta {MAX_PORTADA_BYTES / 1024 / 1024} MB. Vertical o cuadrada se ve mejor: la persona o el local en el centro.
        </p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
