import { z } from "zod";

const ids = z.array(z.string().min(1).max(100)).max(200).refine((v) => new Set(v).size === v.length, "No repitas asignaciones");
const base = { name: z.string().trim().min(1, "Escribe un nombre").max(120), active: z.boolean().default(true) };
export const professionalInput = z.object({ ...base, serviceIds: ids.default([]) }).strict();
export const professionalEdit = professionalInput.extend({ expectedVersion: z.number().int().positive() });
const serviceBase = z.object({
  ...base,
  description: z.string().trim().max(500).nullable().optional(),
  priceAmount: z.string().regex(/^\d{1,14}$/, "El precio debe ser un entero en guaraníes").transform((v) => BigInt(v).toString()),
  durationMinutes: z.number().int().min(5).max(600),
  bufferAfterMinutes: z.number().int().min(0).max(120).default(0),
  countsAsHaircut: z.boolean(),
  isComplimentary: z.boolean(),
  professionalIds: ids.default([]),
}).strict();
function gratuidad(v: {priceAmount: string; isComplimentary: boolean}) { return (v.priceAmount === "0") === v.isComplimentary; }
const mensaje = { message: "Elige Servicio gratuito para precio cero; en otro caso indica un importe mayor a cero", path: ["priceAmount"] };
export const serviceInput = serviceBase.refine(gratuidad, mensaje);
export const serviceEdit = serviceBase.extend({ expectedVersion: z.number().int().positive() }).refine(gratuidad, mensaje);
export type ProfessionalInput = z.infer<typeof professionalInput>;
export type ServiceInput = z.infer<typeof serviceInput>;
export type ProfessionalDto = { id: string; name: string; active: boolean; version: number };
export type ServiceDto = ProfessionalDto & { description: string | null; priceAmount: string; currency: string; durationMinutes: number; bufferAfterMinutes: number; countsAsHaircut: boolean; isComplimentary: boolean };
export type CatalogoDto = { professionals: ProfessionalDto[]; services: ServiceDto[]; assignments: {professionalId: string; serviceId: string}[] };
