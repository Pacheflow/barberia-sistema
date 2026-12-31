import { describe, expect, it } from "vitest";
import { normalizeBranding } from "@/lib/branding";
import { sniffPortadaMime, urlPortada } from "@/lib/portada";
import { resumenHorario } from "@/lib/reservas-web";

const t = (start: number, end: number) => [{ start, end }];
const semana = (dias: Record<number, { start: number; end: number }[]>) => Array.from({ length: 7 }, (_, d) => dias[d] ?? []);

describe("Brasa — resumen del horario del local", () => {
  it("agrupa los días seguidos con el mismo horario (domingo es el 0)", () => {
    const s = semana({ 1: t(540, 1140), 2: t(540, 1140), 3: t(540, 1140), 4: t(540, 1140), 5: t(540, 1140), 6: t(540, 1140) });
    expect(resumenHorario(s)).toBe("Lun a Sáb, 9:00 a 19:00");
  });
  it("separa los tramos distintos y usa «y» para dos días", () => {
    const s = semana({ 1: t(540, 1140), 2: t(540, 1140), 6: t(480, 780), 0: t(480, 780) });
    expect(resumenHorario(s)).toBe("Lun y Mar, 9:00 a 19:00 · Sáb y Dom, 8:00 a 13:00");
  });
  it("un día cerrado corta el grupo; con cortes al mediodía toma de la primera a la última hora", () => {
    const s = semana({ 1: [{ start: 540, end: 720 }, { start: 840, end: 1140 }], 3: t(540, 1140) });
    expect(resumenHorario(s)).toBe("Lun, 9:00 a 19:00 · Mié, 9:00 a 19:00");
  });
  it("sin días abiertos no hay línea", () => {
    expect(resumenHorario(semana({}))).toBeNull();
  });
});

describe("Brasa — campos nuevos de Marca", () => {
  it("vacíos o inválidos quedan en null (la línea no se muestra)", () => {
    const b = normalizeBranding({ name: "La Esquina", direccion: "  ", mapsUrl: "javascript:alert(1)", apertura: 1850 });
    expect(b.direccion).toBeNull();
    expect(b.mapsUrl).toBeNull();
    expect(b.apertura).toBeNull();
    expect(b.portada).toBeNull();
  });
  it("conserva los válidos", () => {
    const b = normalizeBranding({
      name: "La Esquina",
      direccion: " Av. España 1234 ",
      mapsUrl: "https://maps.app.goo.gl/abc",
      apertura: 2016,
      portada: { mime: "image/jpeg", version: 5 },
    });
    expect(b).toMatchObject({ direccion: "Av. España 1234", mapsUrl: "https://maps.app.goo.gl/abc", apertura: 2016, portada: { mime: "image/jpeg", version: 5 } });
  });
  it("no acepta un año futuro ni enlaces sin https", () => {
    const b = normalizeBranding({ name: "x", apertura: new Date().getUTCFullYear() + 1, mapsUrl: "http://maps.google.com" });
    expect(b.apertura).toBeNull();
    expect(b.mapsUrl).toBeNull();
  });
});

describe("Brasa — foto de portada", () => {
  it("acepta fotos por sus bytes y rechaza SVG", () => {
    expect(sniffPortadaMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffPortadaMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffPortadaMime(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
  });
  it("la URL pública lleva la versión y, en reservas, el negocio", () => {
    expect(urlPortada(null)).toBeNull();
    expect(urlPortada({ version: 7 })).toBe("/api/branding/portada?v=7");
    expect(urlPortada({ version: 7 }, "la-esquina")).toBe("/api/reservar/la-esquina/portada?v=7");
  });
});
