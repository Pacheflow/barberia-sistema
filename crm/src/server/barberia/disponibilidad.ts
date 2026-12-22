import type { CatalogoDto } from "@/lib/barberia-catalogo";
import { zonedWallClockToUtc } from "@/lib/time/slots";
import type { HorariosDto, Ocupacion, Tramo } from "@/lib/barberia-horarios";
import { CatalogoError } from "@/lib/barberia-error";
export function diaLocal(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const v = (key:string) => parts.find(p=>p.type===key)!.value;
  return `${v("year")}-${v("month")}-${v("day")}`;
}
export function siguienteDia(day: string) { return new Date(Date.parse(day)+86400000).toISOString().slice(0,10); }
export function instante(day:string, minute:number, timezone:string): Date {
  if (minute === 1440) return instante(siguienteDia(day),0,timezone);
  const hhmm = `${Math.floor(minute/60).toString().padStart(2,"0")}:${(minute%60).toString().padStart(2,"0")}`;
  const result = zonedWallClockToUtc(day,hhmm,timezone);
  if (!result || diaLocal(result,timezone)!==day) throw new CatalogoError(422,"invalid_time","Hora local no representable");
  const wall = new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(result);
  if (wall !== hhmm) throw new CatalogoError(422,"invalid_time","La zona horaria no representa esa hora local");
  return result;
}
export function jornada(data: HorariosDto, professionalId:string, day:string): Tramo[] {
  const weekday = new Date(day+"T12:00:00Z").getUTCDay();
  const shopOverride = data.exceptions.find(e=>e.professionalId===null && e.day===day);
  const shop = shopOverride ? shopOverride.intervals : data.shop[weekday]!;
  const p = data.professionals.find(p=>p.id===professionalId);
  if (!p) return [];
  const override = data.exceptions.find(e=>e.professionalId===professionalId && e.day===day);
  const own = override ? override.intervals : p.hoursMode === "inherit" ? shop : p.weekly[weekday]!;
  const intersection=shop.flatMap(a=>own.map(b=>({start:Math.max(a.start,b.start),end:Math.min(a.end,b.end)})).filter(t=>t.start<t.end)).sort((a,b)=>a.start-b.start);
  const merged:Tramo[]=[];
  for(const t of intersection){const previous=merged.at(-1);if(previous&&t.start<=previous.end)previous.end=Math.max(previous.end,t.end);else merged.push({...t});}
  return merged;
}
export function cabeEnJornada(data:HorariosDto, p:string, start:Date, end:Date) {
  const day = diaLocal(start,data.policy.timezone);
  return jornada(data,p,day).some(t=>instante(day,t.start,data.policy.timezone)<=start && instante(day,t.end,data.policy.timezone)>=end);
}
export function calcularDisponibilidad(data: HorariosDto & {catalog: CatalogoDto; occupations:Ocupacion[];ongoing?:{professionalId:string;until:string}[]}, query:{serviceId:string;professionalId?:string;from:string;to:string}, now:Date) {
  const policy=data.policy;
  if(policy.mode==="legacy") throw new CatalogoError(409,"legacy_transition_required","La agenda antigua requiere una transición revisada antes de consultar disponibilidad multibarbero");
  const service=data.catalog.services.find(s=>s.id===query.serviceId && s.active);
  if(!service) throw new CatalogoError(422,"inactive_service","El servicio no existe o está inactivo");
  const last = new Date(Date.parse(diaLocal(now,policy.timezone))+policy.maxDaysAhead*86400000).toISOString().slice(0,10);
  const today=diaLocal(now,policy.timezone);
  if(query.from<today || query.to>last) throw new CatalogoError(422,"outside_horizon","El rango solicitado excede el horizonte de reservas");
  const candidates=data.catalog.professionals.filter(p=>p.active && !data.ongoing?.some(o=>o.professionalId===p.id&&Date.parse(o.until)<=+now) && (!query.professionalId || p.id===query.professionalId) && data.catalog.assignments.some(a=>a.professionalId===p.id && a.serviceId===service.id)).sort((a,b)=>a.id.localeCompare(b.id));
  const options: {date:string; startUtc:string; endUtc:string; occupiedUntilUtc:string; startTime:string; endTime:string; serviceId:string; serviceName:string;durationMinutes:number; bufferAfterMinutes:number;priceAmount:string;currency:string;timezone:string;professionals:{id:string;name:string}[]}[]=[];
  const wallCache=new Map<string,Date>();
  const utc=(day:string,m:number)=>{const key=day+"/"+m;let v=wallCache.get(key);if(!v){v=instante(day,m,policy.timezone);wallCache.set(key,v);}return v;};
  for(let day=query.from;day<=query.to;day=siguienteDia(day)) {
    const byTime=new Map<number,typeof options[number]>();
    for(const p of candidates) for(const t of jornada(data,p.id,day)) {
      // Grilla de minutos locales anclada a medianoche, no a la duración del servicio.
      for(let m=Math.ceil(t.start/policy.stepMinutes)*policy.stepMinutes;m+service.durationMinutes+service.bufferAfterMinutes<=t.end;m+=policy.stepMinutes) {
        const start=utc(day,m), end=new Date(+start+service.durationMinutes*60000), occupied=new Date(+end+service.bufferAfterMinutes*60000);
        if(+start < +now+policy.minNoticeMinutes*60000 || occupied>utc(day,t.end)) continue;
        if(data.occupations.some(o=>o.professionalId===p.id && Date.parse(o.startUtc)<+occupied && Date.parse(o.occupiedUntilUtc)>+start)) continue;
        let option=byTime.get(+start);
        if(!option) {const fmt=(d:Date)=>new Intl.DateTimeFormat("en-GB",{timeZone:policy.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d); option={date:day,startUtc:start.toISOString(),endUtc:end.toISOString(),occupiedUntilUtc:occupied.toISOString(),startTime:fmt(start),endTime:fmt(end),serviceId:service.id,serviceName:service.name,durationMinutes:service.durationMinutes,bufferAfterMinutes:service.bufferAfterMinutes,priceAmount:service.priceAmount,currency:service.currency,timezone:policy.timezone,professionals:[]};byTime.set(+start,option);}
        option.professionals.push({id:p.id,name:p.name});
      }
    }
    options.push(...[...byTime.values()].sort((a,b)=>a.startUtc.localeCompare(b.startUtc)));
  }
  return {range:{from:query.from,to:query.to,startUtc:instante(query.from,0,policy.timezone).toISOString(),endExclusiveUtc:instante(siguienteDia(query.to),0,policy.timezone).toISOString(),inclusiveDates:true,complete:true,truncated:false,maxDays:7}, policyRevision:policy.revision,generatedAt:now.toISOString(),timezone:policy.timezone,options};
}
