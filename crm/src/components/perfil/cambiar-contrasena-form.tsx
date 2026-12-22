"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Parte 3 — Cambiar la propia contraseña. En «Mi perfil» y, obligatorio, al
 * primer ingreso con una contraseña temporal (`obligatorio`): al terminar,
 * entra al sistema.
 */
export function CambiarContrasenaForm({ obligatorio = false }: { obligatorio?: boolean }) {
  const router = useRouter();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const distintas = repetida.length > 0 && nueva !== repetida;
  const corta = nueva.length > 0 && nueva.length < 8;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (distintas || corta) return;
    setGuardando(true);
    setError(null);
    setListo(false);
    const res = await fetch("/api/account/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: actual, newPassword: nueva }),
    }).catch(() => null);
    setGuardando(false);
    if (!res?.ok) {
      const data = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(data?.error?.message ?? "No se pudo cambiar la contraseña");
      return;
    }
    setActual("");
    setNueva("");
    setRepetida("");
    if (obligatorio) {
      router.push("/");
      router.refresh();
      return;
    }
    setListo(true);
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void enviar(e)}>
      <div className="space-y-1.5">
        <Label htmlFor="pass-actual">{obligatorio ? "Contraseña temporal" : "Contraseña actual"}</Label>
        <Input id="pass-actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pass-nueva">Nueva contraseña</Label>
        <Input id="pass-nueva" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} aria-invalid={corta} aria-describedby="pass-nueva-ayuda" required />
        <p id="pass-nueva-ayuda" className={corta ? "text-[13px] font-medium text-danger-text" : "text-[13px] text-text-3"}>Al menos 8 caracteres.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pass-repetida">Repetí la nueva contraseña</Label>
        <Input id="pass-repetida" type="password" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} aria-invalid={distintas} aria-describedby={distintas ? "pass-repetida-error" : undefined} required />
        {distintas && <p id="pass-repetida-error" className="text-[13px] font-medium text-danger-text">No coincide con la nueva contraseña.</p>}
      </div>
      {error && <p role="alert" className="text-[14px] text-danger-text">{error}</p>}
      {listo && <p role="status" className="rounded-md border border-success-soft bg-success-tint p-3 text-[14px] text-success-text">Listo, tu contraseña quedó cambiada.</p>}
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={guardando || !actual || !nueva || !repetida || distintas || corta}>
        {guardando ? "Guardando…" : obligatorio ? "Cambiar y entrar" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
