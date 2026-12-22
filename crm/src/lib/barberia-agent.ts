import { z } from "zod";
import { consultaReserva, ofertaInput } from "./barberia-reservas";
const id = z.string().min(1).max(100);
export const contextoCanal = z.object({ conversationId: id }).strict();
export const consultaCanal = z.object({ ...consultaReserva.innerType().innerType().shape, conversationId: id, day: z.enum(["today", "tomorrow"]).optional() }).partial({ from: true, to: true }).strict().superRefine((v, c) => { if (v.day && (v.from || v.to) || !v.day && (!v.from || !v.to))
    c.addIssue({ code: "custom", message: "Indica rango de fechas o día relativo" }); });
export const ofertaCanal = z.object({ ...ofertaInput.innerType().shape, conversationId: id, professionalId: id }).strict();
export const intencionCanal = z.object({ conversationId: id, purpose: z.enum(["create", "reschedule", "cancel"]), offerToken: z.string().regex(/^[a-f0-9]{64}$/).optional(), bookingId: id.optional(), expectedVersion: z.number().int().positive().optional(), operationKey: z.string().uuid() }).strict();
export const ejecutarCanal = z.object({ conversationId: id, intentId: id }).strict();
export const consumoCanal = z.object({ conversationId: id, operationId: z.string().uuid(), occurredAt: z.string().datetime({ offset: true }).optional(), provider: z.string().regex(/^[a-zA-Z0-9_.-]{1,60}$/), model: z.string().min(1).max(120), inputTokens: z.number().int().min(0).max(2147483647).nullable(), outputTokens: z.number().int().min(0).max(2147483647).nullable(), result: z.enum(["success", "error", "empty"]), basis: z.enum(["reported", "simulated", "unknown"]) }).strict().refine(v => v.basis !== "unknown" || v.inputTokens === null && v.outputTokens === null, "Consumo desconocido no puede inventar tokens");
