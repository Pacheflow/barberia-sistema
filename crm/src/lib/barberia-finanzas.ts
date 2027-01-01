import { z } from "zod";
import { importe } from "./barberia-gestion";

/**
 * Parte 6 — Finanzas básicas (plan Medio): gastos, ganancia y cierre de caja.
 * Lo puro vive aquí (lo usan la pantalla y el servidor); la base, en
 * `src/server/barberia/finanzas.ts`.
 *
 * Montos en guaraníes enteros, como texto (igual que los cobros): nunca
 * pasan por un `number` con decimales.
 */

export const CATEGORIAS_GASTO = ["productos", "alquiler", "servicios", "limpieza", "sueldos", "otros"] as const;
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number];

export const CATEGORIA_ETIQUETA: Record<CategoriaGasto, string> = {
  productos: "Productos",
  alquiler: "Alquiler",
  servicios: "Servicios (luz, agua, internet)",
  limpieza: "Limpieza",
  sueldos: "Sueldos",
  otros: "Otros",
};

/** La versión corta, para tablas. */
export const CATEGORIA_CORTA: Record<CategoriaGasto, string> = { ...CATEGORIA_ETIQUETA, servicios: "Servicios" };

export const MEDIOS_GASTO = ["cash", "other"] as const;
export type MedioGasto = (typeof MEDIOS_GASTO)[number];
export const MEDIO_GASTO_ETIQUETA: Record<MedioGasto, string> = {
  cash: "Efectivo de la caja",
  other: "Transferencia o tarjeta",
};

export const MEDIO_COBRO_ETIQUETA: Record<"cash" | "transfer" | "card", string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
};

const positivo = importe.refine((v) => /^[1-9][0-9]{0,13}$/.test(v), "El monto debe ser mayor que cero");
const clave = z.string().uuid();

export const gastoInput = z
  .object({
    amount: positivo,
    category: z.enum(CATEGORIAS_GASTO),
    detail: z
      .string()
      .trim()
      .max(120, "El detalle tiene hasta 120 letras")
      .optional()
      .transform((v) => (v ? v : null)),
    method: z.enum(MEDIOS_GASTO),
    operationKey: clave,
  })
  .strict();

export const anularGastoInput = z
  .object({ reason: z.string().trim().min(1, "Escribí por qué se anula").max(200, "Hasta 200 letras") })
  .strict();

export const cierreInput = z
  .object({
    counted: importe,
    withdrawn: importe,
    reason: z
      .string()
      .trim()
      .max(300, "Hasta 300 letras")
      .optional()
      .transform((v) => (v ? v : null)),
    /** Desde cuándo estaba abierta la caja que se vio: si otra persona la cerró mientras tanto, 409. */
    openedAt: z.string().datetime({ offset: true }),
    operationKey: clave,
  })
  .strict()
  .refine((v) => BigInt(v.withdrawn) <= BigInt(v.counted), { message: "No se puede sacar más de lo que se contó", path: ["withdrawn"] });

/**
 * Lo que escribe una persona («180.000», «Gs. 180 000», «180000») a guaraníes
 * enteros. Vacío o sin dígitos: null. Con decimales («180.000,50») tampoco
 * vale: el guaraní no tiene centavos.
 */
export function montoDesdeTexto(texto: string): string | null {
  const t = texto.trim();
  if (/[,]\d{1,2}$/.test(t)) return null;
  const d = t.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!d || d.length > 14) return null;
  return d;
}

/** «180000» → «180.000» (para el campo mientras se escribe). */
export function conPuntos(digitos: string): string {
  return digitos ? new Intl.NumberFormat("es-PY").format(BigInt(digitos)) : "";
}

export type Diferencia = { tipo: "justo" | "falta" | "sobra"; monto: string };

/** Contado contra lo que debería haber. */
export function diferenciaCaja(contado: string | bigint, deberia: string | bigint): Diferencia {
  const d = BigInt(contado) - BigInt(deberia);
  if (d === 0n) return { tipo: "justo", monto: "0" };
  return d < 0n ? { tipo: "falta", monto: (-d).toString() } : { tipo: "sobra", monto: d.toString() };
}

/** Debería haber = lo que quedó + cobros en efectivo − gastos en efectivo. */
export function deberiaHaber(quedo: string | bigint, entradas: string | bigint, salidas: string | bigint): string {
  return (BigInt(quedo) + BigInt(entradas) - BigInt(salidas)).toString();
}

/** Ganancia = cobrado − gastos (puede ser negativa). */
export function ganancia(cobrado: string | bigint, gastos: string | bigint): string {
  return (BigInt(cobrado) - BigInt(gastos)).toString();
}
