import { DEFAULT_CURRENCY, isCurrency, type Currency } from "@/lib/money";
import { esRubro, RUBRO_POR_DEFECTO, type Rubro } from "@/lib/vocabulario";

/**
 * White-label: nombre del CRM, acento y moneda por organización.
 * Presets sobrios del sistema Atlas; para un color personalizado se derivan
 * hover/soft/tint/text y la tinta encima (blanca o casi negra) pasa AA.
 */

export type AccentSet = {
  accent: string;
  hover: string;
  soft: string;
  tint: string;
  text: string;
  /** Tinta legible ENCIMA del acento (botones, badges). */
  fg: string;
};

/** El acento se deriva distinto según el tema activo. */
export type ThemeMode = "light" | "dark";

/**
 * Icono subido. Solo el tipo y una versión: el binario vive en el volumen de
 * medios, porque `organization.metadata` se lee en CADA render de página y
 * meter ahí un archivo en base64 haría pagar ese peso en todas.
 */
export type BrandingFavicon = {
  mime: string;
  /**
   * Marca de tiempo de la carga. Es lo que hace que el navegador suelte el
   * icono anterior. No es un contador a propósito: al quitar el icono no queda
   * dónde recordar por cuál íbamos, y reiniciar en 1 repetiría una URL ya
   * cacheada con OTRO logo dentro.
   */
  version: number;
};

export type Branding = {
  name: string;
  accent: string; // hex del acento base elegido
  /** Moneda del negocio: la única que el tablero suma. */
  currency: Currency;
  /** `null` = se dibuja con la inicial sobre el acento (ver `lib/favicon`). */
  favicon: BrandingFavicon | null;
  /** Piedra — El rubro decide las palabras de la interfaz (ver `lib/vocabulario`). */
  rubro: Rubro;
  /** Ciudad o barrio, bajo el nombre en la barra lateral. Opcional. */
  ciudad: string | null;
  /**
   * Brasa — Foto del local o del barbero para el ingreso y la página de
   * reservas. Igual que el icono: solo tipo y versión, el archivo vive en el
   * volumen de medios. Sin foto se ve el degradado con el nombre.
   */
  portada: BrandingFavicon | null;
  /** Brasa — Dirección del local («Av. España 1234»). Opcional. */
  direccion: string | null;
  /** Brasa — Enlace «Cómo llegar» (Google Maps u otro mapa, https). Opcional. */
  mapsUrl: string | null;
  /** Brasa — Año de apertura: «Barbería desde 2016». Opcional. */
  apertura: number | null;
};

export const DEFAULT_BRANDING: Branding = {
  name: "Vocero",
  // Piedra: el producto no impone marca. Sin elección del negocio, el acento
  // es la tinta neutra; cada negocio elige el suyo en Configuración → Marca.
  accent: "#1b1a17",
  currency: DEFAULT_CURRENCY,
  favicon: null,
  rubro: RUBRO_POR_DEFECTO,
  ciudad: null,
  portada: null,
  direccion: null,
  mapsUrl: null,
  apertura: null,
};

/** El primer año aceptado como apertura (y el tope es el año en curso). */
export const APERTURA_MINIMA = 1900;

/** Solo enlaces https: se abren desde una página pública. */
export function esEnlaceMapa(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && value.length <= 500;
  } catch {
    return false;
  }
}

/**
 * Presets del diseño Piedra, uno por rubro (más la tinta por defecto). Todos
 * llevan texto blanco encima con ≥ 4.5:1 y su texto (el acento mismo) se lee
 * sobre su tinte (lo vigila tests/unit/contraste-temas.test.ts). Un acento
 * que no esté aquí se deriva con la misma receta de siempre.
 */
export const ACCENT_PRESETS: Record<string, { label: string; set: AccentSet }> = {
  "#d2301a": {
    label: "Barbería · Brasa",
    set: { accent: "#d2301a", hover: "#b02814", soft: "#f2c3bb", tint: "#fbe9e6", text: "#b02814", fg: "#ffffff" },
  },
  "#9a4a26": {
    label: "Barbería · Cobre",
    set: { accent: "#9a4a26", hover: "#82391a", soft: "#e6d2c9", tint: "#f6e9e2", text: "#9a4a26", fg: "#ffffff" },
  },
  "#3f7458": {
    label: "Spa · Salvia",
    set: { accent: "#3f7458", hover: "#325f48", soft: "#cfdcd5", tint: "#e4efe8", text: "#3f7458", fg: "#ffffff" },
  },
  "#2459d6": {
    label: "Odontología · Azul",
    set: { accent: "#2459d6", hover: "#1c47b0", soft: "#c8d6f5", tint: "#e5ecfb", text: "#2459d6", fg: "#ffffff" },
  },
  "#8b3a62": {
    label: "Estética · Ciruela",
    set: { accent: "#8b3a62", hover: "#722e50", soft: "#e2ced8", tint: "#f4e6ed", text: "#8b3a62", fg: "#ffffff" },
  },
  "#1b1a17": {
    label: "Por defecto · Tinta",
    set: { accent: "#1b1a17", hover: "#3a3833", soft: "#d2cec5", tint: "#efede8", text: "#1b1a17", fg: "#ffffff" },
  },
};

type Rgb = { r: number; g: number; b: number };

export function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex);
}

function hexToRgb(hex: string): Rgb {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Mezcla `color` hacia `target` en proporción t (0..1). */
function mix(color: Rgb, target: Rgb, t: number): Rgb {
  return {
    r: color.r + (target.r - color.r) * t,
    g: color.g + (target.g - color.g) * t,
    b: color.b + (target.b - color.b) * t,
  };
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const BLACK: Rgb = { r: 0, g: 0, b: 0 };

/** Luminancia relativa (WCAG). */
function luminance({ r, g, b }: Rgb): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Contraste WCAG entre dos colores. */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Fondo de referencia del tema oscuro (debe seguir a `--bg` de globals.css). */
const DARK_BG: Rgb = { r: 0x1a, g: 0x23, b: 0x20 };

/**
 * Fondo de referencia de la barra lateral (debe seguir a `--bg` de `.nav-dark`).
 * La barra es azul marino fijo en los dos temas, así que su acento se calcula
 * contra ella y no contra la página: si siguiera a DARK_BG, cambiar el tema
 * oscuro repintaría también la barra del tema claro.
 */
const NAV_BG: Rgb = { r: 0x0b, g: 0x13, b: 0x27 };

/** Tinta ENCIMA del acento: blanco solo si pasa AA (4.5:1), si no, casi negro. */
const INK_ON_LIGHT = "#0f1419";
const INK: Rgb = hexToRgb(INK_ON_LIGHT);
function inkOn(base: Rgb): string {
  return contrast(base, WHITE) >= 4.5 ? "#ffffff" : INK_ON_LIGHT;
}
/**
 * ¿Alguna de las dos tintas pasa AA? En los tonos medios (blanco entre 4.1 y
 * 4.5:1) ninguna llega, así que el relleno se sigue moviendo: se aclara en
 * oscuro (hasta que la tinta casi negra pase) y se oscurece en claro.
 */
function inkPasses(base: Rgb): boolean {
  return contrast(base, WHITE) >= 4.5 || contrast(base, INK) >= 4.5;
}

/**
 * Receta de un acento sobre fondo oscuro. `minContrast` es el del relleno
 * contra el fondo (botón, barra de selección: 3:1 basta para lo que no es
 * texto; el acento como TEXTO usa `text`, ver --accent-ink); `soft`/`tint`
 * son cuánto se hunden hacia el fondo, y `text` cuánto se aclara la tinta,
 * que además se sube hasta 4.5:1 sobre el tint.
 */
type DarkRecipe = { bg: Rgb; minContrast: number; soft: number; tint: number; text: number };

// Página oscura: con 3:1 el azul Vocero conserva la tinta blanca (4.5:1); el
// tint más denso (0.78) hace que la fila seleccionada se vea sin leer el color
// del texto (≥ 1.25:1 contra el fondo).
const PAGE_DARK: DarkRecipe = { bg: DARK_BG, minContrast: 3, soft: 0.56, tint: 0.72, text: 0.34 };
// Barra lateral: la receta de siempre, para que se vea igual que antes.
const NAV_DARK: DarkRecipe = { bg: NAV_BG, minContrast: 3.5, soft: 0.72, tint: 0.88, text: 0.28 };
/**
 * Piedra oscuro: la misma receta que la página oscura, pero contra SU fondo
 * (debe seguir a `--bg` de `piedra-oscuro` en lib/temas.ts). Con el fondo
 * verdoso de Noche, el tinte del acento salía verde sobre la piedra.
 */
export const PIEDRA_OSCURO_BG = "#1c1b18";
const PIEDRA_DARK: DarkRecipe = { ...PAGE_DARK, bg: hexToRgb(PIEDRA_OSCURO_BG) };

/**
 * Brasa (barbería): el rojo es el acento por defecto de una barbería. Un
 * negocio que nunca eligió acento (la tinta por defecto) ve la brasa.
 */
export const BRASA_ROJO = "#d2301a";
export const BRASA_BG = "#0d0c0b";
/** El acento de Brasa exacto de la guía (texto blanco encima, 5:1). */
const BRASA_SET: AccentSet & { glow: string } = {
  accent: "#d2301a",
  hover: "#bf2a15",
  soft: "#7a2414",
  tint: "#2a120c",
  text: "#ff5a3c",
  fg: "#ffffff",
  glow: "#ff4a2b",
};
// Para otro acento: relleno con tinta legible, el fondo de lo seleccionado
// hundido en el carbón y el texto aclarado hasta 4.5:1 sobre ese fondo.
// El relleno se mide contra la tarjeta (#171513), la más clara de las dos.
const BRASA_DARK: DarkRecipe = { bg: hexToRgb("#171513"), minContrast: 3, soft: 0.58, tint: 0.85, text: 0.3 };

/**
 * El acento sobre Brasa, con su brillo (`glow`: solo decorativo, nunca texto
 * chico). El brillo se deriva del acento: cambiar el acento en Marca cambia
 * también el resplandor.
 */
export function resolveBrasaAccentSet(accentHex: string): AccentSet & { glow: string } {
  const hex = isValidHex(accentHex) ? accentHex.toLowerCase() : BRASA_ROJO;
  const elegido = hex === DEFAULT_BRANDING.accent ? BRASA_ROJO : hex;
  if (elegido === BRASA_ROJO) return BRASA_SET;
  const s = darkAccentSet(elegido, BRASA_DARK);
  return { ...s, glow: rgbToHex(mix(hexToRgb(s.accent), WHITE, 0.18)) };
}

/** El acento sobre Piedra oscuro. */
export function resolvePiedraDarkAccentSet(accentHex: string): AccentSet {
  return darkAccentSet(accentHex, PIEDRA_DARK);
}

function darkAccentSet(accentHex: string, r: DarkRecipe): AccentSet {
  let base = hexToRgb(
    isValidHex(accentHex) ? accentHex.toLowerCase() : DEFAULT_BRANDING.accent
  );
  while (
    (contrast(base, r.bg) < r.minContrast || !inkPasses(base)) &&
    luminance(base) < 0.95
  ) {
    base = mix(base, WHITE, 0.1);
  }
  const tint = mix(base, r.bg, r.tint);
  let text = mix(base, WHITE, r.text);
  while (contrast(text, tint) < 4.5 && luminance(text) < 0.95) {
    text = mix(text, WHITE, 0.1);
  }
  return {
    accent: rgbToHex(base),
    hover: rgbToHex(mix(base, WHITE, 0.16)),
    soft: rgbToHex(mix(base, r.bg, r.soft)),
    tint: rgbToHex(tint),
    text: rgbToHex(text),
    fg: inkOn(base),
  };
}

/**
 * Set completo para cualquier acento, según el tema.
 *
 * Claro: preset exacto si existe; si no se deriva mezclando hacia blanco, y un
 * base demasiado claro se oscurece hasta contraste ≥ 3:1 con el fondo blanco.
 * La tinta encima es blanca solo si pasa AA; en un acento claro (un verde, un
 * amarillo) va casi negra.
 *
 * Oscuro: los presets NO aplican — un acento pensado para fondo blanco se
 * hunde en el fondo oscuro. Se aclara hasta despegarse del fondo y las
 * variantes soft/tint se mezclan hacia el fondo oscuro, no hacia blanco.
 */
export function resolveAccentSet(
  accentHex: string,
  mode: ThemeMode = "light"
): AccentSet {
  if (mode === "dark") return darkAccentSet(accentHex, PAGE_DARK);

  const preset = ACCENT_PRESETS[accentHex.toLowerCase()];
  if (preset) return preset.set;
  if (!isValidHex(accentHex)) return ACCENT_PRESETS[DEFAULT_BRANDING.accent]!.set;

  let base = hexToRgb(accentHex.toLowerCase());
  // contraste con blanco = (1.05) / (L + 0.05); exigir ≥ 3
  while (1.05 / (luminance(base) + 0.05) < 3 && luminance(base) > 0.005) {
    base = mix(base, BLACK, 0.12);
  }
  while (!inkPasses(base) && luminance(base) > 0.005) {
    base = mix(base, BLACK, 0.12);
  }
  return {
    accent: rgbToHex(base),
    hover: rgbToHex(mix(base, BLACK, 0.16)),
    soft: rgbToHex(mix(base, WHITE, 0.82)),
    tint: rgbToHex(mix(base, WHITE, 0.94)),
    text: rgbToHex(mix(base, BLACK, 0.28)),
    fg: inkOn(base),
  };
}

/** El acento de la barra lateral azul marino (`.nav-dark`), en cualquier tema. */
export function resolveNavAccentSet(accentHex: string): AccentSet {
  return darkAccentSet(accentHex, NAV_DARK);
}

function accentBlock(selector: string, s: AccentSet): string {
  return `${selector}{--accent:${s.accent};--accent-hover:${s.hover};--accent-soft:${s.soft};--accent-tint:${s.tint};--accent-text:${s.text};--accent-fg:${s.fg};}`;
}

/**
 * CSS de variables para inyectar en el <head> (SSR, sin flash). Emite los DOS
 * temas aunque el servidor ya sepa cuál está activo: el botón de tema cambia
 * `data-theme` en el cliente sin recargar, así que el CSS del otro tema tiene
 * que estar presente desde el primer pintado.
 *
 * El selector va duplicado (`:root:root`) a propósito: así gana en
 * especificidad a los bloques de globals.css sin depender del orden de carga.
 *
 * El tercer bloque (`.nav-dark`) es el sidebar: azul marino sin importar
 * `data-theme`, así que su acento se calcula SIEMPRE contra su propio fondo
 * (`NAV_BG`, ver `resolveNavAccentSet`), no con el que esté activo en el resto
 * de la página. Al declararse directamente sobre el `<aside>` (no sobre
 * `:root`), gana para ese elemento y sus hijos sin competir en especificidad
 * con los otros dos bloques, que solo tocan `<html>`.
 */
export function accentCssVariables(accentHex: string): string {
  return (
    accentBlock(":root:root", resolveAccentSet(accentHex, "light")) +
    accentBlock(
      ':root:root[data-theme="dark"]',
      resolveAccentSet(accentHex, "dark")
    ) +
    // Misma especificidad que el bloque oscuro: gana por ir después.
    accentBlock(
      ':root:root[data-tema="piedra-oscuro"]',
      resolvePiedraDarkAccentSet(accentHex)
    ) +
    accentBlock(".nav-dark", resolveNavAccentSet(accentHex)) +
    brasaBlock(resolveBrasaAccentSet(accentHex))
  );
}

/**
 * Brasa: el acento, su brillo y lo que sale de ellos. `--accent-ink` (el
 * acento como texto sobre el carbón) es el aclarado; el anillo de foco, igual.
 */
function brasaBlock(s: AccentSet & { glow: string }): string {
  const r = hexToRgb(s.glow);
  const rgba = (a: number) => `rgba(${r.r},${r.g},${r.b},${a})`;
  return (
    accentBlock(':root:root[data-tema="brasa"]', s).slice(0, -1) +
    `--accent-ink:${s.text};--ring:${s.text};--brillo:${s.glow};` +
    `--brillo-suave:${rgba(0.35)};--brillo-tenue:${rgba(0.16)};` +
    `--sombra-primario:0 8px 24px -8px ${rgba(0.55)};` +
    `--sombra-primario-hover:0 12px 30px -8px ${rgba(0.7)};` +
    `--portada:radial-gradient(120% 90% at 50% 100%, ${rgbToHex(mix(hexToRgb(s.accent), BLACK, 0.42))} 0%, ${rgbToHex(mix(hexToRgb(s.accent), hexToRgb(BRASA_BG), 0.8))} 45%, ${BRASA_BG} 100%);}`
  );
}

export function normalizeBranding(input: Partial<Branding> | null): Branding {
  const name = input?.name?.trim().slice(0, 30) || DEFAULT_BRANDING.name;
  const accent =
    input?.accent && isValidHex(input.accent)
      ? input.accent.toLowerCase()
      : DEFAULT_BRANDING.accent;
  const currency = isCurrency(input?.currency)
    ? input.currency
    : DEFAULT_BRANDING.currency;
  // El icono no se toca desde el formulario de marca: se sube y se quita por
  // su propia ruta. Un PUT de nombre/color no debe borrarlo de rebote.
  const archivo = (f: BrandingFavicon | null | undefined): BrandingFavicon | null =>
    f && typeof f.mime === "string" && Number.isFinite(f.version)
      ? { mime: f.mime, version: Math.max(1, Math.floor(f.version)) }
      : null;
  const favicon = archivo(input?.favicon);
  const portada = archivo(input?.portada);
  const rubro = esRubro(input?.rubro) ? input.rubro : DEFAULT_BRANDING.rubro;
  const ciudad = typeof input?.ciudad === "string" && input.ciudad.trim() ? input.ciudad.trim().slice(0, 40) : null;
  const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const direccion = texto(input?.direccion, 80);
  const mapsUrl = typeof input?.mapsUrl === "string" && esEnlaceMapa(input.mapsUrl.trim()) ? input.mapsUrl.trim() : null;
  const anio = input?.apertura;
  const apertura =
    typeof anio === "number" && Number.isInteger(anio) && anio >= APERTURA_MINIMA && anio <= new Date().getUTCFullYear()
      ? anio
      : null;
  return { name, accent, currency, favicon, rubro, ciudad, portada, direccion, mapsUrl, apertura };
}
