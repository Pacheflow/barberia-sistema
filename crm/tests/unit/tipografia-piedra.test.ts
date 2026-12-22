import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../../tailwind.config";

/**
 * Piedra — Inter para textos e Inter Tight para títulos, servidas por
 * next/font (self-hosted, sin CDN en runtime), y toda cifra tabular.
 */
const css = readFileSync("src/app/globals.css", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

describe("Piedra: tipografía", () => {
  it("Inter Tight 600/700 se carga con next/font y su variable va en <html>", () => {
    expect(layout).toMatch(/import \{[^}]*\bInter_Tight\b[^}]*\} from "next\/font\/google"/);
    expect(layout).toMatch(/Inter_Tight\(\{[^}]*weight: \["600", "700"\][^}]*variable: "--font-inter-tight"/s);
    expect(layout).toContain("${interTight.variable}");
    expect(layout).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  });

  it("con Piedra, el texto va en Inter y los títulos en Inter Tight", () => {
    const i = css.indexOf(':root[data-tema^="piedra"] {');
    expect(i).toBeGreaterThan(0);
    const bloque = css.slice(i, css.indexOf("}", i));
    expect(bloque).toMatch(/--font-sans:\s*var\(--font-inter\)/);
    expect(bloque).toMatch(/--font-display:\s*var\(--font-inter-tight\)/);
    // Antes de las letras de Apariencia: quien elige otra letra a mano gana.
    expect(i).toBeLessThan(css.indexOf(':root[data-letra="archivo"]'));
  });

  it("fuera de Piedra, los títulos usan la letra de la interfaz", () => {
    expect(css).toMatch(/--font-display:\s*var\(--font-sans\);/);
  });

  it("existe la utilidad font-display en Tailwind", () => {
    const familias = config.theme?.extend?.fontFamily as Record<string, string[]>;
    expect(familias.display?.[0]).toBe("var(--font-display)");
  });

  it("toda cifra es tabular y la escala de títulos respeta la guía", () => {
    expect(css).toMatch(/body \{[^}]*font-variant-numeric: tabular-nums;/s);
    const pagina = css.slice(css.indexOf(".titulo-pagina {"), css.indexOf("}", css.indexOf(".titulo-pagina {")));
    expect(pagina).toContain("clamp(26px");
    expect(pagina).toContain("32px)");
    expect(pagina).toContain("letter-spacing: -0.02em");
    const seccion = css.slice(css.indexOf(".titulo-seccion {"), css.indexOf("}", css.indexOf(".titulo-seccion {")));
    expect(seccion).toContain("clamp(17px");
    expect(seccion).toContain("20px)");
  });
});
