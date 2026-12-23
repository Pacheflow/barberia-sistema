import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_GASTO,
  CATEGORIA_ETIQUETA,
  anularGastoInput,
  cierreInput,
  conPuntos,
  deberiaHaber,
  diferenciaCaja,
  ganancia,
  gastoInput,
  montoDesdeTexto,
} from "@/lib/barberia-finanzas";
import { agendaNav } from "@/lib/nav";
import { moduloInstalado } from "@/server/planes/modulos";
import { eventoVisiblePara } from "@/server/events/visibilidad";

const clave = "6f1c2a7e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";

describe("Parte 6 — montos", () => {
  it("lee lo que escribe una persona", () => {
    expect(montoDesdeTexto("180.000")).toBe("180000");
    expect(montoDesdeTexto("Gs. 180 000")).toBe("180000");
    expect(montoDesdeTexto("0")).toBe("0");
    expect(montoDesdeTexto("00500")).toBe("500");
    expect(montoDesdeTexto("")).toBeNull();
    expect(montoDesdeTexto("abc")).toBeNull();
    expect(montoDesdeTexto("180.000,50")).toBeNull();
    expect(montoDesdeTexto("1".repeat(15))).toBeNull();
  });
  it("muestra con puntos", () => {
    expect(conPuntos("1240000")).toBe("1.240.000");
    expect(conPuntos("")).toBe("");
  });
});

describe("Parte 6 — caja y ganancia", () => {
  it("debería haber = lo que quedó + cobros en efectivo − gastos en efectivo", () => {
    expect(deberiaHaber("100000", "520000", "225000")).toBe("395000");
    expect(deberiaHaber("0", "0", "45000")).toBe("-45000");
  });
  it("diferencia: justo, falta, sobra", () => {
    expect(diferenciaCaja("395000", "395000")).toEqual({ tipo: "justo", monto: "0" });
    expect(diferenciaCaja("385000", "395000")).toEqual({ tipo: "falta", monto: "10000" });
    expect(diferenciaCaja("400000", "395000")).toEqual({ tipo: "sobra", monto: "5000" });
  });
  it("ganancia puede ser negativa", () => {
    expect(ganancia("1240000", "310000")).toBe("930000");
    expect(ganancia("0", "85000")).toBe("-85000");
  });
});

describe("Parte 6 — lo que acepta la API", () => {
  it("gasto válido; detalle vacío queda null", () => {
    const g = gastoInput.parse({ amount: "180000", category: "productos", detail: "  ", method: "cash", operationKey: clave });
    expect(g.detail).toBeNull();
    expect(gastoInput.parse({ amount: "85000", category: "servicios", detail: "Luz", method: "other", operationKey: clave }).detail).toBe("Luz");
  });
  it("rechaza monto cero, con puntos, categoría inventada o campos de más", () => {
    expect(gastoInput.safeParse({ amount: "0", category: "productos", method: "cash", operationKey: clave }).success).toBe(false);
    expect(gastoInput.safeParse({ amount: "180.000", category: "productos", method: "cash", operationKey: clave }).success).toBe(false);
    expect(gastoInput.safeParse({ amount: "1000", category: "comida", method: "cash", operationKey: clave }).success).toBe(false);
    expect(gastoInput.safeParse({ amount: "1000", category: "otros", method: "card", operationKey: clave }).success).toBe(false);
    expect(gastoInput.safeParse({ amount: "1000", category: "otros", method: "cash", operationKey: clave, organizationId: "x" }).success).toBe(false);
  });
  it("anular pide motivo", () => {
    expect(anularGastoInput.safeParse({ reason: "  " }).success).toBe(false);
    expect(anularGastoInput.safeParse({ reason: "Se cargó dos veces" }).success).toBe(true);
  });
  it("cierre: no se saca más de lo contado; contar 0 vale", () => {
    const base = { openedAt: "2026-12-23T00:10:00.000Z", operationKey: clave };
    expect(cierreInput.safeParse({ ...base, counted: "385000", withdrawn: "300000" }).success).toBe(true);
    expect(cierreInput.safeParse({ ...base, counted: "0", withdrawn: "0" }).success).toBe(true);
    expect(cierreInput.safeParse({ ...base, counted: "100", withdrawn: "200" }).success).toBe(false);
    expect(cierreInput.safeParse({ ...base, counted: "-1", withdrawn: "0" }).success).toBe(false);
  });
  it("las seis categorías fijas del boceto", () => {
    expect(CATEGORIAS_GASTO.map((c) => CATEGORIA_ETIQUETA[c])).toEqual(["Productos", "Alquiler", "Servicios (luz, agua, internet)", "Limpieza", "Sueldos", "Otros"]);
  });
});

describe("Parte 6 — quién ve Finanzas", () => {
  const conModulo = ["agenda", "finanzas_basicas"];
  const tiene = (role: string, modulos: string[], finanzasCarga = false) =>
    agendaNav({ agenda: true, role, modulos, finanzasCarga }).principales.some((i) => i.href === "/finanzas");
  it("dueño y admin con el módulo", () => {
    expect(tiene("owner", conModulo)).toBe(true);
    expect(tiene("admin", conModulo)).toBe(true);
    expect(tiene("owner", ["agenda"])).toBe(false);
  });
  it("Recepción solo si el dueño la habilitó; profesional nunca", () => {
    expect(tiene("recepcion", conModulo)).toBe(false);
    expect(tiene("recepcion", conModulo, true)).toBe(true);
    expect(tiene("profesional", conModulo)).toBe(false);
  });
  it("el módulo existe con la agenda instalada", () => {
    expect(moduloInstalado("finanzas_basicas", { BARBERIA_CATALOGO: "on" })).toBe(true);
    expect(moduloInstalado("finanzas_basicas", {})).toBe(false);
    expect(moduloInstalado("finanzas_avanzadas", { BARBERIA_CATALOGO: "on" })).toBe(false);
  });
  it("el aviso del SSE llega a quien puede entrar (no trae datos)", async () => {
    const ev = { type: "finanzas.updated", data: {} } as const;
    const ver = (role: string) => eventoVisiblePara({ userId: "u", role, verOtros: false }, ev, async () => null);
    expect(await ver("owner")).toBe(true);
    expect(await ver("recepcion")).toBe(true);
    expect(await ver("profesional")).toBe(false);
  });
});
