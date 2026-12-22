import {pagoCampos,fechaHora} from "./barberia-gestion";
import {z} from "zod";
import {fechaSchema} from "./barberia-horarios";
export const instanteSchema=z.string().datetime({offset:true}).refine(v=>Number.isFinite(Date.parse(v))&&Date.parse(v)%60000===0,"Indica fecha y hora con zona, en minutos completos");
const id=z.string().min(1).max(100),version=z.number().int().positive();
export const rangoReservas=z.object({from:fechaSchema,to:fechaSchema,professionalId:id.optional()}).strict().refine(v=>v.to>=v.from&&(Date.parse(v.to)-Date.parse(v.from))/86400000<7,"Consulta entre uno y siete días completos");
export const consultaReserva=z.object({serviceId:id.optional(),professionalId:id.optional(),from:fechaSchema,to:fechaSchema,bookingId:id.optional(),expectedVersion:version.optional()}).strict().refine(v=>v.to>=v.from&&(Date.parse(v.to)-Date.parse(v.from))/86400000<7,"Consulta entre uno y siete días completos").refine(v=>v.bookingId ? !!v.expectedVersion : !!v.serviceId,"Elige servicio o reserva y su versión");
export const ofertaInput=z.object({serviceId:id.optional(),professionalId:id.optional(),startUtc:instanteSchema,bookingId:id.optional(),expectedVersion:version.optional()}).strict().refine(v=>v.bookingId ? !!v.expectedVersion : !!v.serviceId,"Elige servicio o reserva y su versión");
const operationKey=z.string().uuid(),offerToken=z.string().regex(/^[a-f0-9]{64}$/);
export const crearReservaInput=z.object({contactId:id,offerToken,operationKey}).strict();
export const moverReservaInput=z.object({offerToken,expectedVersion:version,operationKey}).strict();
export const accionReservaInput=z.object({expectedVersion:version,operationKey,reason:z.string().trim().max(300).default("")}).strict();
export const finalizarReservaInput=z.object({expectedVersion:version,operationKey,actualStartedAt:fechaHora,actualEndedAt:fechaHora,payment:pagoCampos.optional(),reason:z.string().trim().max(300).default("")}).strict();
export const bloqueoInput=z.object({target:z.enum(["all","selected"]),professionalIds:z.array(id).max(200).default([]),startUtc:instanteSchema,endUtc:instanteSchema,reason:z.string().trim().max(300).default(""),operationKey}).strict().refine(v=>Date.parse(v.endUtc)>Date.parse(v.startUtc)&&Date.parse(v.endUtc)-Date.parse(v.startUtc)<=31*86400000,"Elige un intervalo positivo de hasta 31 días").refine(v=>v.target==="all" ? v.professionalIds.length===0:v.professionalIds.length>0&&new Set(v.professionalIds).size===v.professionalIds.length,"Selecciona profesionales sin repetir");
export const clienteInput=z.object({name:z.string().trim().min(1).max(120),phone:z.string().trim().regex(/^\+?[0-9 ()-]{7,25}$/).or(z.literal("")).default("")}).strict();
export const activacionInput=z.object({expectedRevision:version}).strict();
export type TerminosOferta={serviceId:string;serviceName:string;durationMinutes:number;bufferAfterMinutes:number;priceAmount:string;currency:string;countsAsHaircut:boolean;startUtc:string;endUtc:string;occupiedUntilUtc:string};
export function jsonCanonico(value:unknown):string {
 if(Array.isArray(value))return "["+value.map(jsonCanonico).join(",")+"]";
 if(value!==null&&typeof value==="object")return "{"+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+":"+jsonCanonico(v)).join(",")+"}";
 return JSON.stringify(value);
}