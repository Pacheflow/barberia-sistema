"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NegocioMarca } from "@/components/brand-mark";
import { Titulo } from "@/components/ui/titulo";
import type { Branding } from "@/lib/branding";

/**
 * El formulario de ingreso. Con el tema Brasa va sin tarjeta, con la marca
 * del negocio arriba, «ENTRÁ A *tu panel*» y qué ve cada rol al entrar; en
 * los demás temas queda la tarjeta de siempre. La lógica es la misma.
 */
export function LoginForm({ brasa = null }: { brasa?: Pick<Branding, "name" | "accent" | "favicon"> | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: err } = await signIn.email({ email, password });
    setLoading(false);
    if (err) {
      setError(
        err.status === 429
          ? "Demasiados intentos. Espera unos minutos."
          : // Parte 3 — acceso quitado o profesional desactivado: el motivo.
            err.status === 403 && err.message
            ? err.message
            : "Correo o contraseña incorrectos."
      );
      return;
    }
    // A la raíz, no a la Bandeja: ahí se decide si toca la guía de inicio
    // (#86) o la Bandeja de siempre.
    router.push("/");
    router.refresh();
  }

  const campos = (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Correo</Label>
            <Input
              id="email"
              type="email"
              placeholder={brasa ? "vos@tunegocio.com" : undefined}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Entrando…" : "Entrar"}
          </Button>
          {!brasa && (
            <p className="text-center text-sm text-muted-foreground">
              ¿Primera vez aquí?{" "}
              <Link href="/register" className="text-primary hover:underline">
                Crear la cuenta inicial
              </Link>
            </p>
          )}
        </form>
  );

  if (brasa) {
    return (
      <div>
        <div className="mb-6 flex items-center gap-3">
          <NegocioMarca branding={brasa} className="h-10 w-10 rounded-xl text-[16px]" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight">{brasa.name}</p>
            <p className="text-[13px] text-text-3">Panel del negocio</p>
          </div>
        </div>
        <Titulo acento="tu panel" className="mb-6">
          Entrá a
        </Titulo>
        {campos}
        <p className="mt-6 text-[13px] leading-relaxed text-text-2">
          La primera vez entrás con la contraseña temporal que te dio el dueño, y el sistema te pide cambiarla.
        </p>
        <div className="mt-6 rounded-xl border border-dashed border-border-strong px-4 py-3 text-[13px] leading-relaxed text-text-2">
          <p className="font-semibold text-foreground">Qué ve cada uno al entrar</p>
          Dueño y Admin: todo. Recepción: agenda, clientes y WhatsApp. Profesional: su agenda, sus clientes y sus números.
        </div>
      </div>
    );
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>Iniciar sesión</CardTitle>
      </CardHeader>
      <CardContent>{campos}</CardContent>
    </Card>
  );
}
