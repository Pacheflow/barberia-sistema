import { z } from "zod";
import type { CatalogoDto } from "./barberia-catalogo";
export type Tramo = {start: number; end: number};
export const tramoSchema = z.object({start: z.number().int().min(0).max(1439), end: z.number().int().min(1).max(1440)}).strict().refine(v => v.start < v.end, "El cierre debe ser posterior a la apertura");
export const tramosSchema = z.array(tramoSchema).max(8).refine(v => v.every((t,i) => !i || v[i-1]!.end <= t.start), "Ordena los tramos sin superponerlos");
export const semanaSchema = z.array(tramosSchema).length(7);
export const fechaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v, "Fecha inexistente");
const scope = z.object({professionalId: z.string().min(1).max(100).nullable()}).strict();
export const horarioInput = scope.extend({expectedRevision: z.number().int().positive(), hoursMode: z.enum(["inherit","custom"]), weekly: semanaSchema,
  policy: z.object({stepMinutes: z.number().int().min(1).max(120), minNoticeMinutes: z.number().int().min(0).max(43200), noShowGraceMinutes: z.number().int().min(0).max(1440).optional(), maxDaysAhead: z.number().int().min(1).max(365)}).strict().optional(),
}).refine(v => v.professionalId !== null || v.hoursMode === "custom", "El horario general no puede heredar").refine(v => v.professionalId === null || v.policy === undefined, "Las reglas generales solo se editan en el establecimiento");
export const excepcionInput = scope.extend({expectedRevision: z.number().int().positive(), day: fechaSchema, mode: z.enum(["closed","replace"]), intervals: tramosSchema, reason: z.string().trim().max(300).default("")}).refine(v => v.mode === "closed" ? v.intervals.length === 0 : v.intervals.length > 0, "Día cerrado sin tramos; horario especial con al menos un tramo");
export const retirarInput = scope.extend({expectedRevision: z.number().int().positive(), day: fechaSchema});
export const disponibilidadQuery = z.object({serviceId: z.string().min(1).max(100), professionalId: z.string().min(1).max(100).optional(), from: fechaSchema, to: fechaSchema}).strict().refine(v => v.to >= v.from && (Date.parse(v.to)-Date.parse(v.from))/86400000 < 7, "Consulta entre uno y siete días consecutivos");
export type Politica = {mode: "legacy"|"transition"|"barber"; timezone: string; stepMinutes: number; minNoticeMinutes: number; maxDaysAhead: number; revision: number; noShowGraceMinutes?:number};
export type Excepcion = {professionalId: string|null; day: string; mode: "closed"|"replace"; intervals: Tramo[]; reason: string|null};
export type HorariosDto = {policy: Politica; shop: Tramo[][]; professionals: {id:string; hoursMode:"inherit"|"custom"; weekly:Tramo[][]}[]; exceptions: Excepcion[]};
export type Ocupacion = {professionalId: string; startUtc: string; occupiedUntilUtc: string};
export type DatosMotor = HorariosDto & CatalogoDto & {occupations: Ocupacion[]};
export const semanaVacia = (): Tramo[][] => Array.from({length:7},()=>[]);
export function seleccionarActivos(selected: string[], options: {id:string;active:boolean}[], checked: boolean) {
  const active = options.filter(v=>v.active).map(v=>v.id);
  return checked ? [...new Set([...selected,...active])] : selected.filter(v=>!active.includes(v));
}
