import { isVoceroName } from "@/lib/brand";
import { DEFAULT_BRANDING } from "@/lib/branding";
import { getBranding } from "@/server/branding";
import { enabledChannels } from "@/server/channels/enabled";
import { productName } from "@/lib/channels";
import { BrandLogo } from "@/components/brand-mark";
import { aparienciaActual } from "@/server/apariencia";
import { EscenaIngreso } from "@/components/escena-ingreso";

/**
 * Pantalla de entrada con la escenografía del hero de vocerocrm.com: papel
 * frío, rejilla difuminada y dos resplandores (azul y cian) detrás del
 * formulario. Con la marca Vocero se remata con el titular de la landing; una
 * instancia white-label ve su nombre y una descripción neutra.
 */
export default async function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [branding, tema] = await Promise.all([
    getBranding().catch(() => DEFAULT_BRANDING),
    aparienciaActual()
      .then((a) => a.apariencia.tema)
      .catch(() => null),
  ]);
  const vocero = isVoceroName(branding.name);
  // Brasa — La barbería entra por su propia puerta: el nombre gigante a la
  // izquierda (detrás de la foto de portada) y el formulario a la derecha.
  if (tema === "brasa") {
    return (
      <main className="grid min-h-dvh bg-subtle lg:grid-cols-2">
        <EscenaIngreso branding={branding} />
        <div className="flex items-center justify-center px-5 py-10 sm:px-8 lg:py-16">
          <div className="w-full max-w-[375px]">{children}</div>
        </div>
      </main>
    );
  }
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-subtle p-4">
      <div className="brand-grid absolute inset-0" aria-hidden />
      <div className="brand-glow brand-glow-a" aria-hidden />
      <div className="brand-glow brand-glow-b" aria-hidden />

      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <BrandLogo branding={branding} size="lg" />
          {vocero ? (
            <h1 className="text-[24px] font-bold leading-tight tracking-[-0.03em]">
              El CRM{" "}
              <span
                className="bg-clip-text font-serif text-[1.18em] font-normal italic tracking-[-0.01em] text-transparent"
                style={{
                  backgroundImage:
                    "linear-gradient(92deg, var(--accent) 12%, #00b4f0 88%)",
                }}
              >
                que es tuyo.
              </span>
            </h1>
          ) : (
            <div>
              <h1 className="sr-only">{branding.name}</h1>
              <p className="text-sm text-text-3">
                {productName([...enabledChannels()])} con agente de IA
              </p>
            </div>
          )}
        </div>
        {children}
      </div>
    </main>
  );
}
