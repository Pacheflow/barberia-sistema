import { z } from "zod";
import { fechaSchema } from "./barberia-horarios";
const id = z.string().min(1).max(100), version = z.number().int().positive(), key = z.string().uuid();
export const fechaHora = z.string().datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)), "Fecha/hora inválida");
export const importe = z.string().regex(/^(0|[1-9][0-9]{0,13})$/, "Usa guaraníes enteros sin separadores");
export const pagoCampos = z.object({ amount: importe.refine(v => /^[1-9][0-9]{0,13}$/.test(v), "El cobro debe ser positivo"), method: z.enum(["cash", "transfer", "card"]), paidAt: fechaHora, adjustmentReason: z.string().trim().max(300).default("") }).strict();
export const walkInInput = z.object({ mode: z.enum(["now", "completed"]), professionalId: id, serviceId: id, contactId: id.nullable().default(null), actualStartedAt: fechaHora.optional(), actualEndedAt: fechaHora.optional(), priceAmount: importe.optional(), countsAsHaircut: z.boolean().optional(), reason: z.string().trim().max(300).default(""), operationKey: key }).strict().superRefine((v, c) => { if (v.mode === "now" && (v.actualStartedAt || v.actualEndedAt || v.priceAmount !== undefined || v.countsAsHaircut !== undefined))
    c.addIssue({ code: "custom", message: "El inicio inmediato usa el reloj y catálogo actuales" }); if (v.mode === "completed" && (!v.actualStartedAt || !v.actualEndedAt || v.priceAmount === undefined || v.countsAsHaircut === undefined))
    c.addIssue({ code: "custom", message: "Declara horas, precio y clasificación históricos" }); });
export const inicioInput = z.object({ expectedVersion: version, operationKey: key, reason: z.string().trim().max(300).default("") }).strict();
export const ampliacionInput = inicioInput.extend({ until: fechaHora, reason: z.string().trim().min(1).max(300) });
export const corregirResultadoInput = inicioInput.extend({ status: z.enum(["cancelada", "no_show"]), reason: z.string().trim().min(1).max(300) });
export const cobrarInput = pagoCampos.extend({ expectedVersion: version, operationKey: key });
export const corregirPagoInput = cobrarInput.extend({ reason: z.string().trim().min(1).max(300), revalidate: z.boolean().default(false) });
export const anularPagoInput = inicioInput.extend({ reason: z.string().trim().min(1).max(300) });
export const resumenInput = z.object({ period: z.enum(["today", "week", "month"]).default("today"), date: fechaSchema.optional() }).strict();
/** Provisional: límite operativo configurable, no una decisión comercial definitiva. */
export function retrospectivaDias() { const v = Number(process.env.BARBERIA_RETROSPECTIVE_DAYS ?? 31); if (!Number.isInteger(v) || v < 1 || v > 365)
    throw Error("BARBERIA_RETROSPECTIVE_DAYS debe estar entre 1 y 365"); return v; }
