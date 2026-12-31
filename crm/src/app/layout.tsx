import type { Metadata, Viewport } from "next";
import { Anton, Archivo, IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif, Inter, Inter_Tight, Urbanist } from "next/font/google";
import { accentCssVariables, DEFAULT_BRANDING } from "@/lib/branding";
import { faviconHref } from "@/lib/favicon";
import { appIconHref, NAV_INK, shortAppName } from "@/lib/pwa";
import { RegistrarServiceWorker } from "@/components/pwa";
import { APARIENCIA_POR_DEFECTO, atributosHtml, cssDePropio, cssDeTemas } from "@/lib/temas";
import { aparienciaActual } from "@/server/apariencia";
import { getBranding } from "@/server/branding";
import { enabledChannels } from "@/server/channels/enabled";
import { productName } from "@/lib/channels";
import "./globals.css";

// Parte 2 — Solo Inter e Inter Tight (Piedra, la letra por defecto) se
// precargan; las demás quedan declaradas y el navegador las baja recién si
// alguien elige esa letra o tema en Apariencia.
// Las voces de la marca. next/font las descarga en BUILD y las sirve
// self-hosted (sin CDN en runtime: soberanía). 061 — La interfaz va en
// Urbanist (geométrica y ligera, como la referencia del diseño de tarjetas);
// Archivo, la de vocerocrm.com, queda cargada para elegirla (062).
// `--font-sans` se arma en globals.css a partir de estas.
const urbanist = Urbanist({
  subsets: ["latin"],
  variable: "--font-urbanist",
  preload: false,
  display: "swap",
});
const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  preload: false,
  display: "swap",
});
// 062 — Las otras dos letras que se eligen en Ajustes → Apariencia.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  preload: true,
  display: "swap",
});
// Piedra — Inter Tight para títulos de página y de sección (`font-display`).
const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-inter-tight",
  preload: true,
  display: "swap",
});
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  preload: false,
  display: "swap",
});
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  preload: false,
  display: "swap",
});
// Brasa (barbería) — Anton para los títulos. Solo la pide el tema Brasa
// (`--font-display`), así que en Piedra el navegador nunca la descarga.
const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  preload: false,
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  preload: false,
  display: "swap",
});

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getBranding().catch(() => DEFAULT_BRANDING);
  const producto = productName([...enabledChannels()]);
  return {
    title: `${branding.name} — ${producto}`,
    description: `${producto} con agente de IA y Laboratorio de auto-evaluación`,
    // El `?v=` cambia con la marca: los navegadores guardan el favicon con una
    // insistencia notable y, sin eso, el logo nuevo tarda días en aparecer.
    icons: {
      icon: faviconHref(branding),
      // 048 — El icono de «Agregar a inicio» del iPhone: PNG de 180, a sangre.
      apple: appIconHref(branding, 180),
    },
    // 048 — Instalada desde Safari, abre sin la barra del navegador. Barra de
    // estado negra y no translúcida: la página no tiene margen para el notch.
    appleWebApp: { capable: true, title: shortAppName(branding.name), statusBarStyle: "black" },
  };
}

/** 048 — La barra de estado de la app instalada, del color de la barra lateral. */
export const viewport: Viewport = { themeColor: NAV_INK };

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // 062 · D6 — La apariencia (tema, letra, tamaño y densidad) se resuelve en
  // el servidor: el primer pintado ya la trae, sin parpadeo. Parte 2 — marca
  // y apariencia en paralelo (y memorizadas: los metadatos leen la misma marca).
  const [branding, { apariencia }] = await Promise.all([
    getBranding().catch(() => DEFAULT_BRANDING),
    aparienciaActual().catch(() => ({ apariencia: APARIENCIA_POR_DEFECTO })),
  ]);
  return (
    <html
      lang="es"
      className={`${urbanist.variable} ${archivo.variable} ${inter.variable} ${interTight.variable} ${plexSans.variable} ${instrumentSerif.variable} ${plexMono.variable} ${anton.variable}`}
      // La preferencia siempre es explícita: viaja resuelta en el HTML del
      // servidor, así que no hay divergencia con el cliente ni parpadeo.
      {...atributosHtml(apariencia)}
    >
      <head>
        {/* Acento white-label inyectado en SSR: sin flash de tema */}
        <style
          dangerouslySetInnerHTML={{ __html: accentCssVariables(branding.accent) }}
        />
        {/* 062 — Los temas listos (todos, para cambiar en vivo) y el propio. */}
        <style
          id="vocero-temas"
          dangerouslySetInnerHTML={{ __html: cssDeTemas() + cssDePropio(apariencia) }}
        />
      </head>
      <body className="font-sans">
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
