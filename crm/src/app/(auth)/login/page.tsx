import { DEFAULT_BRANDING } from "@/lib/branding";
import { getBranding } from "@/server/branding";
import { aparienciaActual } from "@/server/apariencia";
import { LoginForm } from "@/components/login-form";

export default async function LoginPage() {
  const [branding, tema] = await Promise.all([
    getBranding().catch(() => DEFAULT_BRANDING),
    aparienciaActual()
      .then((a) => a.apariencia.tema)
      .catch(() => null),
  ]);
  return <LoginForm brasa={tema === "brasa" ? branding : null} />;
}
