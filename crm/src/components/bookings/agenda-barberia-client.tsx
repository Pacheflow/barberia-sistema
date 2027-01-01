"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {ChevronLeft,ChevronRight,Plus,Search,X} from "lucide-react";
import {Button,buttonVariants} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {useEvents} from "@/components/use-events";
import {avisar} from "@/lib/avisos";
import {avisoDeOperacion} from "@/lib/avisos-agenda";
import {ACCIONES_SUPERIORES_ID} from "@/components/app-shell";
import {startOfWeek} from "@/lib/time/calendar";
import {zonedWallClockToUtc,addDaysISO} from "@/lib/time/slots";
import {diaCerrado,diaDe,estadoDe,fechaCorta,fechaLarga,guaranies,huecos,inicialDia,jornadaDe,minutoLocal,ocupa,origenLargo,rangoHoras,semanaDe} from "@/lib/agenda-vista";
import {AgendaGrilla} from "./agenda-grilla";
import {Titulo} from "@/components/ui/titulo";
import {Avatar,ChipEstado,Esqueleto,FilaHueco,FilaLista,FOCO,PanelLateral,Segmentado,nombreTurno} from "./agenda-piezas";
import dynamic from "next/dynamic";
import type {NuevaReserva as TNuevaReserva} from "./nueva-reserva";
import {cn} from "@/lib/utils";
import {cantidad,mayus,vocabularioDe,type Vocabulario} from "@/lib/vocabulario";
import type {CatalogoDto} from "@/lib/barberia-catalogo";
import type {HorariosDto} from "@/lib/barberia-horarios";
import type {TerminosOferta} from "@/lib/barberia-reservas";
import type {listarReservas,detalleReserva} from "@/server/barberia/reservas-queries";
import type {disponibilidadReserva} from "@/server/barberia/reservas";
type Json<T>=T extends Date?string:T extends Array<infer U>?Json<U>[]:T extends object?{[K in keyof T]:Json<T[K]>}:T;
type Agenda=Json<Awaited<ReturnType<typeof listarReservas>>>;
type Detail=Json<Awaited<ReturnType<typeof detalleReserva>>>;
type Disponibilidad=Awaited<ReturnType<typeof disponibilidadReserva>>;
type Option=Disponibilidad["options"][number];
type Cliente={id:string;name:string;phone:string|null};
type Oferta={offerToken:string;expiresAt:string;terms:TerminosOferta;professionals:{id:string;name:string}[]};
type Vista="dia"|"semana"|"lista";
type Turno=Agenda["bookings"][number];
class ErrorApi extends Error {constructor(readonly status:number,readonly payload:{error?:{message:string};alternatives?:Disponibilidad;conflicts?:{id:string;professionalId:string;scheduledAt:string;endsAtUtc:string}[]}){super(payload.error?.message||"No se pudo completar la operación");}}
async function api<T>(path:string,method="GET",body?:unknown):Promise<T>{const res=await fetch("/api/barberia/v1"+path,{method,cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw new ErrorApi(res.status,data);return data as T;}
const actionName=(v:string)=>({"walk-in-started":"Atención sin turno iniciada","walk-in-completed":"Atención pasada registrada",started:"Atención iniciada",extended:"Ocupación ampliada","occupation-conflict":"Conflicto de ocupación registrado","outcome-corrected":"Resultado corregido",created:"Reserva creada",rescheduled:"Reprogramada",cancel:"Cancelada",attendance:"Asistencia confirmada",complete:"Atención finalizada","no-show":"Ausencia registrada",blocked:"Bloqueo creado",unblocked:"Bloqueo retirado"}[v]??v);
function wallToUtc(value:string){const d=zonedWallClockToUtc(value.slice(0,10),value.slice(11,16),"America/Asuncion");if(!d)throw Error("Indicá una fecha y hora válidas");
 const wall=(date:Date)=>{const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Asuncion",year:"numeric",month:"2-digit",day:"2-digit"}).format(date),time=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Asuncion",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);return day+"T"+time;};
 if(wall(d)!==value.slice(0,16))throw Error("Esa hora no existe en la zona del negocio. Elegí otra hora.");
 if(wall(new Date(+d-3600000))===wall(d)||wall(new Date(+d+3600000))===wall(d))throw Error("Esa hora se repite por un cambio de zona. Elegí otra hora.");
 return d.toISOString();}
function hora(value:string){return new Intl.DateTimeFormat("es-PY",{timeZone:"America/Asuncion",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(value));}
/** «Viernes 18 · 10:30», nunca una fecha ISO. */
function fechaHora(value:string){return `${fechaCorta(diaDe(value))} · ${hora(value)}`;}
// Parte 2 — Los paneles (reservar, atender, cobrar) solo se ven al abrirlos:
// salen del paquete inicial de la agenda y se precargan en un momento libre
// tras el primer pintado (ver `precargarPaneles`), así abren igual de rápido.
const cargarReserva=()=>import("./nueva-reserva"),cargarGestion=()=>import("./gestion-atencion");
const panelCargando=()=><Esqueleto className="h-40"/>;
const NuevaReserva=dynamic(()=>cargarReserva().then(m=>m.NuevaReserva),{loading:panelCargando}) as typeof TNuevaReserva;
const PieReserva=dynamic(()=>cargarReserva().then(m=>m.PieReserva));
const GestionAtencion=dynamic(()=>cargarGestion().then(m=>m.GestionAtencion),{loading:panelCargando});
const SinTurnoForm=dynamic(()=>cargarGestion().then(m=>m.SinTurnoForm),{loading:panelCargando});
function precargarPaneles(){const ir=()=>{void cargarReserva();void cargarGestion();};if(typeof window.requestIdleCallback==="function"){const id=window.requestIdleCallback(ir,{timeout:3000});return()=>window.cancelIdleCallback(id);}const t=setTimeout(ir,1500);return()=>clearTimeout(t);}
const POR_DEFECTO=vocabularioDe(null);
/**
 * Parte 3 — Lo que puede quien mira (lo decide el servidor; la API lo exige
 * igual). Un profesional ve su columna (y, si el dueño lo encendió, la de los
 * demás como bloques «Ocupado»), reserva y atiende solo para sí y no bloquea.
 */
export type PermisosAgenda={todas:boolean;bloquear:boolean;configurar:boolean;professionalId:string|null;verOtros:boolean;minimoBusqueda?:number};
const TODO:PermisosAgenda={todas:true,bloquear:true,configurar:true,professionalId:null,verOtros:false};
export function AgendaBarberiaClient({initialDate,initialView="dia",initialProfessional="",vocabulario:v=POR_DEFECTO,permisos:pm=TODO}:{initialDate:string;initialView?:Vista;initialProfessional?:string;vocabulario?:Vocabulario;permisos?:PermisosAgenda}) {
 const propio=!pm.todas,miPro=pm.professionalId??"";
 const [walkIn,setWalkIn]=useState(false),[childBusy,setChildBusy]=useState(false);
 const gestionOcupada=useCallback((v:boolean)=>{lock.current=v;setChildBusy(v);},[]);
 const [date,setDate]=useState(initialDate),[view,setView]=useState<Vista>(initialView),[filter,setFilter]=useState(initialProfessional);
 const [data,setData]=useState<Agenda|null>(null),[catalog,setCatalog]=useState<CatalogoDto|null>(null),[horarios,setHorarios]=useState<HorariosDto|null>(null),[loading,setLoading]=useState(true);
 const [error,setError]=useState(""),[success,setSuccess]=useState(""),[busy,setBusy]=useState(false),[detail,setDetail]=useState<Detail|null>(null);
 const [editor,setEditor]=useState<"new"|"move"|"block"|null>(null),[moving,setMoving]=useState<Detail["booking"]|null>(null);
 const [client,setClient]=useState<Cliente|null>(null),[clients,setClients]=useState<Cliente[]>([]);
 const [service,setService]=useState(""),[professional,setProfessional]=useState(""),[formDate,setFormDate]=useState(initialDate),[options,setOptions]=useState<Option[]>([]),[queried,setQueried]=useState(false),[offer,setOffer]=useState<Oferta|null>(null);
 const [action,setAction]=useState<"cancel"|"complete"|"remove-block"|null>(null),[reason,setReason]=useState(""),[actualStart,setActualStart]=useState(""),[actualEnd,setActualEnd]=useState("");
 const [blockTarget,setBlockTarget]=useState<"all"|"selected">("selected"),[blockIds,setBlockIds]=useState<string[]>([]),[blockStart,setBlockStart]=useState(""),[blockEnd,setBlockEnd]=useState("");
 const lock=useRef(false),generation=useRef(0),offerKey=useRef("");
 const pending=useRef<{path:string;body:object}|null>(null),[retry,setRetry]=useState(false),panel=useRef<HTMLHeadingElement>(null);
 // Solo vista: la hora que avanza (línea de «ahora», huecos) y la búsqueda del teléfono.
 const [ahora,setAhora]=useState(()=>Date.now()),[buscando,setBuscando]=useState(false),[busqueda,setBusqueda]=useState(""),[ranura,setRanura]=useState<HTMLElement|null>(null);
 useEffect(()=>{const t=setInterval(()=>setAhora(Date.now()),60000);return()=>clearInterval(t);},[]);
 useEffect(()=>{setRanura(document.getElementById(ACCIONES_SUPERIORES_ID));},[]);
 useEffect(precargarPaneles,[]);
 const from=view==="semana"?startOfWeek(date):date,to=view==="semana"?addDaysISO(from,6):date;
 const cargar=useCallback(async()=>{const n=++generation.current;setLoading(true);try{const [d,c,h]=await Promise.all([api<Agenda>(`/bookings?${new URLSearchParams({from,to,...(filter?{professionalId:filter}:{})})}`),api<CatalogoDto>("/professionals"),api<HorariosDto>("/schedules")]);if(n===generation.current){setData(d);setCatalog(c);setHorarios(h);}}catch(e){if(n===generation.current)setError(e instanceof Error?e.message:"No se pudo cargar la agenda");}finally{if(n===generation.current)setLoading(false);}},[from,to,filter]);
 useEffect(()=>{setData(null);void cargar();window.history.replaceState(null,"",`/bookings?${new URLSearchParams({vista:view,fecha:date,...(filter?{profesional:filter}:{})})}`);},[cargar,view,date,filter]);
 const refresh=useCallback(()=>{void cargar();if(detail&&!lock.current)void api<Detail>(`/bookings/${detail.booking.id}`).then(setDetail).catch(()=>{});},[cargar,detail]);
 useEvents({onBookingUpdated:refresh,onReconnect:refresh});
 useEffect(()=>{window.addEventListener("focus",refresh);return()=>window.removeEventListener("focus",refresh);},[refresh]);
 const detailId=detail?.booking.id;
 useEffect(()=>{if(editor||detailId)panel.current?.focus();},[editor,detailId]);
 function resetOffer(){setOffer(null);setOptions([]);setQueried(false);offerKey.current="";}
 async function ejecutar(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError("");setSuccess("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"No se pudo completar la operación");if(e instanceof ErrorApi&&e.payload.alternatives){setOptions(e.payload.alternatives.options);setQueried(true);setOffer(null);offerKey.current="";}if(e instanceof ErrorApi&&e.payload.conflicts?.length)setError(e.message+" "+e.payload.conflicts.map(c=>`${fechaHora(c.scheduledAt)} – ${hora(c.endsAtUtc)}`).join("; "));}finally{lock.current=false;setBusy(false);}}
 async function enviar(path:string,body:object){pending.current={path,body};try{const result=await api<{bookings?:{id:string}[]}>(path,"POST",body);pending.current=null;setRetry(false);setEditor(null);setAction(null);setOffer(null);avisar(avisoDeOperacion(path));await cargar();const id=result.bookings?.[0]?.id;if(id)setDetail(await api<Detail>(`/bookings/${id}`));}catch(e){if(!pending.current)throw new Error("Se guardó, pero no pudimos actualizar el detalle. Actualizá la agenda para verlo.");if(e instanceof ErrorApi&&e.status<500){pending.current=null;setRetry(false);if(e.payload.alternatives){setOptions(e.payload.alternatives.options);setQueried(true);setOffer(null);offerKey.current="";}}else setRetry(true);throw e;}}
 function abrirNuevo(){setWalkIn(false);setEditor("new");setMoving(null);setClient(null);setClients([]);setService("");setProfessional(propio?miPro:"");setFormDate(date);resetOffer();setError("");setSuccess("");setDetail(null);}
 async function abrirDetalle(id:string){if(id.startsWith("oculto_"))return;await ejecutar(async()=>{setDetail(await api<Detail>(`/bookings/${id}`));setEditor(null);setAction(null);setReason("");});}
 function mover(){if(!detail)return;setMoving(detail.booking);setEditor("move");setService(detail.booking.serviceId!);setClient({id:detail.booking.contactId!,name:detail.booking.contactName??"Cliente",phone:detail.booking.contactPhone});setProfessional(detail.booking.professionalId!);setFormDate(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Asuncion",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(detail.booking.scheduledAt)));resetOffer();setAction(null);setError("");}
 const consulta=()=>({...((editor==="move"&&moving)?{bookingId:moving.id,expectedVersion:moving.version}:{serviceId:service}),...(professional?{professionalId:professional}:{})});
 async function consultar(){await ejecutar(async()=>{resetOffer();const r=await api<Disponibilidad>("/availability","POST",{...consulta(),from:formDate,to:formDate});setOptions(r.options);setQueried(true);});}
 async function seleccionar(o:Option){await ejecutar(async()=>{const r=await api<Oferta>("/offers","POST",{...consulta(),startUtc:o.startUtc});setOffer(r);offerKey.current=crypto.randomUUID();});}
 async function confirmar(){if(!offer||!client)return;await ejecutar(async()=>{const body={offerToken:offer.offerToken,operationKey:offerKey.current};await enviar(editor==="move"?`/bookings/${moving!.id}/reschedule`:"/bookings",editor==="move"?{...body,expectedVersion:moving!.version}:{...body,contactId:client.id});});}
 async function detalleAccion(type:"attendance"|"no-show"|"cancel"|"complete"|"remove-block"){if(!detail)return;await ejecutar(async()=>{const b=detail.booking,path=type==="remove-block"?`/blocks/${detail.group!.id}/remove`:`/bookings/${b.id}/${type}`;await enviar(path,{operationKey:crypto.randomUUID(),expectedVersion:type==="remove-block"?detail.group!.version:b.version,reason,...(type==="complete"?{actualStartedAt:wallToUtc(actualStart),actualEndedAt:wallToUtc(actualEnd)}:{})});});}
 // Los mismos pedidos de siempre (buscar y registrar clientes), ahora desde la hoja de reserva.
 async function buscarClientes(q:string){await ejecutar(async()=>{const r=await api<{contacts:Cliente[];truncated:boolean}>(`/clients?${new URLSearchParams({q})}`);setClients(r.contacts);if(r.truncated)setSuccess("Mostrando los primeros 50. Escribí más para acotar la búsqueda.");});}
 async function registrarCliente(name:string,phone:string){await ejecutar(async()=>{const r=await api<{contact:Cliente}>("/clients","POST",{name,phone});setClient(r.contact);setClients([r.contact]);});}
 // Los horarios libres se piden solos al elegir servicio, profesional o día (antes: botón «Consultar horarios»).
 const enReserva=editor==="new"||editor==="move";
 useEffect(()=>{if(enReserva&&service&&formDate)void consultar();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[enReserva,service,professional,formDate,moving?.id]);
 const days=Array.from({length:view==="semana"?7:1},(_,i)=>addDaysISO(from,i));
 const disabled=busy||retry||childBusy;
 const habilitado=horarios?.policy.mode==="barber";

 // ---------- lo que se ve ----------
 const hoy=diaDe(new Date(ahora)),minutoAhora=minutoLocal(new Date(ahora),date);
 const delDia=(dia:string)=>(data?.bookings??[]).filter(b=>diaDe(b.scheduledAt)===dia).sort((a,b)=>Date.parse(a.scheduledAt)-Date.parse(b.scheduledAt));
 const turnosDia=delDia(date);
 const profesionales=(catalog?.professionals??[]).filter(p=>(!filter||p.id===filter)&&(p.active||(data?.bookings??[]).some(b=>b.professionalId===p.id)));
 const ocupadoDe=(proId:string)=>turnosDia.filter(b=>b.professionalId===proId&&ocupa(b)).map(b=>({start:minutoLocal(b.scheduledAt,date),end:minutoLocal(b.occupiedUntilUtc??b.endsAtUtc??b.scheduledAt,date)}));
 const desde=date<hoy?Infinity:date===hoy?minutoAhora:0;
 const huecosDe=(proId:string)=>horarios&&Number.isFinite(desde)?huecos(jornadaDe(horarios,proId,date),ocupadoDe(proId),desde):[];
 const libres=profesionales.reduce((n,p)=>n+huecosDe(p.id).reduce((m,h)=>m+Math.floor((h.end-h.start)/30),0),0);
 const nTurnos=turnosDia.filter(b=>b.kind==="session"&&ocupa(b)).length;
 const resumen=[cantidad(nTurnos,v),...(Number.isFinite(desde)&&libres>0?[`${libres} ${libres===1?"libre":"libres"} hasta el cierre`]:[])].join(" · ");
 const cerrado=!!horarios&&diaCerrado(horarios,date);
 const unPro=profesionales.length===1?profesionales[0]:null;
 const turnosLista=turnosDia.filter(b=>!busqueda.trim()||(b.contactName??"").toLowerCase().includes(busqueda.trim().toLowerCase()));
 const filasLista:({tipo:"turno";b:Turno;m:number}|{tipo:"hueco";start:number;end:number;m:number})[]=[...turnosLista.map(b=>({tipo:"turno" as const,b,m:minutoLocal(b.scheduledAt,date)})),...(unPro&&!busqueda.trim()?huecosDe(unPro.id).map(h=>({tipo:"hueco" as const,...h,m:h.start})):[])].sort((a,b)=>a.m-b.m);
 function reservarEn(proId?:string){abrirNuevo();if(proId)setProfessional(proId);}
 function cerrarEditor(){setEditor(null);setOffer(null);}
 const abrirBloqueo=()=>{setWalkIn(false);setEditor("block");setDetail(null);setError("");setReason("");setBlockStart("");setBlockEnd("");setBlockIds([]);};
 const abrirSinTurno=()=>{setWalkIn(true);setEditor(null);setDetail(null);};
 const proChip=(id:string,nombre:string)=><button key={id||"todos"} type="button" aria-pressed={filter===id} disabled={disabled} onClick={()=>setFilter(id)} className={cn("flex h-10 shrink-0 items-center gap-2 rounded-full border pl-1.5 pr-4 text-[14px] font-medium",filter===id?"border-transparent bg-riel-neutro text-riel-neutro-texto":"bg-background text-foreground hover:border-text-2 hover:bg-secondary",!id&&"pl-4",FOCO)}>{id&&<Avatar nombre={nombre} className="h-7 w-7 text-[11px]"/>}{nombre}</button>;
 const chips=propio&&!pm.verOtros?null:<>{proChip("","Todos")}{(catalog?.professionals??[]).filter(p=>p.active||p.id===filter).map(p=>proChip(p.id,p.name))}</>;

 const avisos=<>{error&&<div role="alert" className="space-y-2 rounded-lg border border-danger-soft bg-danger-tint p-4 text-[14px] text-danger-text"><p>{error}</p>{retry&&<><p>No sabemos si la respuesta llegó después de guardar. Reintentá la misma operación para comprobarla sin duplicar.</p><Button disabled={busy} variant="outline" onClick={()=>void ejecutar(async()=>{const p=pending.current;if(p)await enviar(p.path,p.body);})}>Reintentar operación</Button></>}</div>}{success&&<p role="status" className="rounded-lg border border-success-soft bg-success-tint p-3 text-[14px] text-success-text">{success}</p>}
 {horarios?.policy.mode==="transition"&&pm.configurar&&<section className="space-y-3 rounded-lg border bg-background p-5"><h2 className="titulo-seccion">Activar la agenda</h2><p className="texto-cuerpo text-text-2">Revisá {v.profesionales.toLowerCase()}, servicios y horarios antes de reservar. Al activar se comprueba que no queden {v.turnos} anteriores para convertir.</p><Button disabled={disabled} onClick={()=>void ejecutar(async()=>{await api("/activation","POST",{expectedRevision:horarios.policy.revision});await cargar();avisar("La agenda quedó activada");})}>Activar agenda</Button></section>}</>;

 // Estados de la zona central: cargando, error sin datos, sin profesionales, cerrado.
 const estadoCentral=loading&&!data?<div className="space-y-3 p-1" role="status" aria-label="Cargando la agenda">{[0,1,2,3].map(i=><Esqueleto key={i} className="h-16"/>)}</div>
  :!data?<div className="rounded-lg border bg-background p-8 text-center"><p className="texto-nombre">No pudimos cargar la agenda</p><p className="mt-1 text-[14px] text-text-2">Revisá la conexión y volvé a intentar.</p><Button className="mt-4" variant="outline" onClick={()=>{setError("");void cargar();}}>Reintentar</Button></div>
  :catalog&&catalog.professionals.length===0?<div className="rounded-lg border bg-background p-8 text-center"><p className="texto-nombre">Todavía no hay {v.profesionales.toLowerCase()}</p><p className="mt-1 text-[14px] text-text-2">{pm.configurar?`Cargá ${v.profesionales.toLowerCase()} y servicios para empezar a reservar.`:"Pedile al dueño que cargue el equipo y los servicios."}</p>{pm.configurar&&<Link href="/settings" className={cn(buttonVariants(),"mt-4")}>Ir a Configuración</Link>}</div>
  :null;
 const cerradoAviso=cerrado&&turnosDia.length===0?<div className="rounded-lg border border-dashed bg-background p-8 text-center"><p className="texto-nombre">El local está cerrado este día</p><p className="mt-1 text-[14px] text-text-2">Elegí otro día para ver turnos y huecos.</p></div>:null;

 const lista=<ul className="lista-escalonada space-y-2" aria-label={`${mayus(v.turnos)} del ${fechaLarga(date)}`}>{filasLista.map(f=>f.tipo==="turno"?<FilaLista key={f.b.id} b={f.b} cliente={v.ocasional} disabled={disabled} seleccionada={detailId===f.b.id} onClick={()=>void abrirDetalle(f.b.id)}/>:<FilaHueco key={"h"+f.start} inicio={f.start} fin={f.end} profesional={unPro?.name} onReservar={()=>reservarEn(unPro?.id)}/>)}{filasLista.length===0&&!cerradoAviso&&<li className="rounded-lg border border-dashed px-4 py-8 text-center text-[14px] text-text-2">{busqueda.trim()?"Nada coincide con la búsqueda.":`No hay ${v.turnos} este día.`}</li>}</ul>;

 const semana=<div className="grid min-h-0 flex-1 grid-cols-7 gap-px overflow-auto rounded-lg border bg-border">{days.map(d=>{const t=delDia(d).filter(ocupa),{inicial,numero}=inicialDia(d),off=!!horarios&&diaCerrado(horarios,d);return <section key={d} className={cn("flex min-w-[140px] flex-col",off?"bg-subtle":"bg-background")}><button type="button" onClick={()=>{setDate(d);setView("dia");}} className={cn("flex items-baseline gap-2 border-b px-3 py-3 text-left hover:bg-row-hover",FOCO)} aria-label={`Ver ${fechaLarga(d)}`}><span className="rotulo">{inicial}</span><span className={cn("text-[17px] font-semibold tabular-nums",d===hoy&&"flex h-7 w-7 items-center justify-center rounded-full bg-brand text-brand-fg")}>{numero}</span><span className="ml-auto text-[12px] text-text-3">{off?"Cerrado":cantidad(t.filter(b=>b.kind==="session").length,v)}</span></button><ul className="space-y-1.5 p-2">{t.map(b=>{const e=estadoDe(b);return <li key={b.id}><button type="button" disabled={disabled} onClick={()=>void abrirDetalle(b.id)} className={cn("w-full rounded-md border px-2.5 py-2 text-left",e==="bloqueo"?"booking-hatch border-transparent":"bg-background hover:border-border-strong",detailId===b.id&&"border-2 border-brand",FOCO)}><span className="block text-[12px] text-text-2 tabular-nums">{hora(b.scheduledAt)}</span><span className="block truncate text-[14px] font-semibold">{nombreTurno(b,v.ocasional)}</span>{e!=="bloqueo"&&<span className="block truncate text-[12px] text-text-3">{b.professionalNameSnapshot}</span>}</button></li>;})}</ul></section>;})}</div>;

 // ---------- paneles ----------
 const b=detail?.booking;
 const panelDetalle=detail&&b&&!editor&&!walkIn?<PanelLateral titulo={b.kind==="block"?"Bloqueo":mayus(v.turno)} tituloRef={panel} onCerrar={()=>{if(!disabled)setDetail(null);}}>
  <div className="space-y-5">
   <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><ChipEstado estado={estadoDe(b)}/>{origenLargo(b)&&<span className="text-[13px] text-text-3">{origenLargo(b)}</span>}</div>
    <p className="font-display text-[22px] font-semibold leading-tight">{b.kind==="block"?(b.notes?.trim()||"Tiempo no disponible"):(b.contactName??v.ocasional)}</p>
    {b.contactPhone&&<a href={`tel:${b.contactPhone}`} className={cn("text-[15px] font-medium text-brand-text hover:underline",FOCO)}>{b.contactPhone}</a>}</div>
   <dl className="divide-y rounded-lg border text-[14px]">{[...(b.kind==="session"?[["Servicio",b.serviceNameSnapshot||"Sin servicio"]]:[]),["Horario",`${fechaCorta(diaDe(b.scheduledAt))} · ${rangoHoras(b.scheduledAt,b.endsAtUtc)}`],["Profesional",b.professionalNameSnapshot||"Sin asignar"],...(b.kind==="session"?[["Importe",b.priceAmountSnapshot===null?"Sin precio":guaranies(b.priceAmountSnapshot)],["Duración",`${b.durationMinutes} min${b.bufferAfterMinutes?` + ${b.bufferAfterMinutes} de margen`:""}`]]:[])].map(([k,v])=><div key={k} className="flex items-baseline justify-between gap-3 px-3 py-2.5"><dt className="text-text-3">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>)}</dl>
   {b.kind==="session"&&b.notes?.trim()&&<div className="rounded-lg bg-subtle p-3 text-[14px]"><p className="rotulo mb-1">Nota</p><p className="text-text-2">{b.notes}</p></div>}
   {b.attendanceConfirmedAt&&<p className="text-[13px] text-text-3">Asistencia confirmada el {fechaHora(b.attendanceConfirmedAt)}.</p>}
   {b.kind==="session"&&<GestionAtencion key={b.id+"-"+b.version+"-"+(detail.payment?.version??0)} detail={detail} onBusy={gestionOcupada} onSaved={async id=>{await cargar();setDetail(await api<Detail>(`/bookings/${id??b.id}`));setEditor(null);setAction(null);}}/>}
   {b.kind==="session"&&b.status==="agendada"&&<div className="grid gap-2">
    {!b.attendanceConfirmedAt&&<Button className="h-11 w-full" disabled={disabled} variant="outline" onClick={()=>void detalleAccion("attendance")}>Confirmar asistencia</Button>}
    <div className="grid grid-cols-2 gap-2"><Button className="h-11" disabled={disabled||!!b.actualStartedAt||b.entryKind==="walk_in"} variant="outline" onClick={mover}>Reprogramar</Button><Button className="h-11 text-danger-text" disabled={disabled} variant="outline" onClick={()=>{setAction("cancel");setReason("");}}>Cancelar</Button></div>
    <Button className="h-11 w-full" disabled={disabled||!!b.actualStartedAt||b.entryKind==="walk_in"||Date.now()<Date.parse(b.endsAtUtc!)+(horarios?.policy.noShowGraceMinutes??10)*60000} variant="ghost" onClick={()=>void detalleAccion("no-show")}>Registrar ausencia</Button></div>}
   {b.kind==="block"&&detail.group?.status==="active"&&<Button className="h-11 w-full" disabled={disabled} variant="outline" onClick={()=>{setAction("remove-block");setReason("");}}>Retirar bloqueo</Button>}
   {action&&<fieldset disabled={disabled} className="space-y-3 rounded-lg border bg-subtle p-4"><h3 className="texto-nombre">{action==="cancel"?"¿Cancelar la reserva?":action==="complete"?"Horas reales":"¿Retirar el bloqueo?"}</h3><p className="text-[14px] text-text-2">{action==="cancel"?`Se cancela la reserva de ${b.contactName??v.ocasional.toLowerCase()} del ${fechaHora(b.scheduledAt)}. El historial se conserva.`:action==="remove-block"?"Se libera ese horario para todos los profesionales del bloqueo. Queda registrado.":"Ingresá las horas reales. No se completan solas con las programadas."}</p>{action==="complete"&&<div className="grid gap-3"><label className="block text-[14px] font-medium">Inicio real<Input className="mt-1 h-11" type="datetime-local" value={actualStart} onChange={e=>setActualStart(e.target.value)}/></label><label className="block text-[14px] font-medium">Fin real<Input className="mt-1 h-11" type="datetime-local" value={actualEnd} onChange={e=>setActualEnd(e.target.value)}/></label></div>}<label className="block text-[14px] font-medium">Motivo <span className="font-normal text-text-3">(obligatorio si se cancela sobre la hora)</span><Textarea className="mt-1" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)}/></label><div className="grid gap-2"><Button className={cn("h-11",action!=="complete"&&"bg-danger text-danger-fg hover:bg-danger")} onClick={()=>void detalleAccion(action)}>{action==="cancel"?"Sí, cancelar":action==="complete"?"Guardar":"Sí, retirar bloqueo"}</Button><Button className="h-11" variant="ghost" onClick={()=>setAction(null)}>Volver</Button></div></fieldset>}
   <details className="group"><summary className={cn("cursor-pointer rounded-md py-1 text-[14px] font-semibold text-text-2",FOCO)}>Historial ({detail.history.length})</summary><ol className="mt-3 space-y-3 border-t pt-3 text-[14px]">{detail.history.map(e=><li key={e.id}><p className="font-medium">{actionName(e.action)}</p><p className="text-[13px] text-text-3">{fechaHora(e.recordedAt)} · {e.actorRole==="system"?"Sistema":e.actorRole==="cliente_web"?"Cliente, desde la página":e.actorRole==="cliente_whatsapp"?"Cliente, desde WhatsApp":e.actorRole==="agent"?"Asistente de WhatsApp":"Administración"}{e.reason?` · ${e.reason}`:""}</p>{e.before&&e.action==="rescheduled"&&<p className="text-[13px] text-text-2">Antes: {fechaHora(String(e.before.scheduledAt))} con {String(e.before.professionalNameSnapshot)}<br/>Ahora: {fechaHora(String(e.after.scheduledAt))} con {String(e.after.professionalNameSnapshot)}</p>}</li>)}</ol></details>
  </div></PanelLateral>:null;

 const serviciosReserva=(catalog?.services??[]).filter(s=>s.active||s.id===service);
 const prosReserva=(catalog?.professionals??[]).filter(p=>p.active&&(!propio||p.id===miPro)&&(!service||catalog!.assignments.some(a=>a.professionalId===p.id&&a.serviceId===service)));
 const panelReserva=enReserva?<PanelLateral ancho="ancho" titulo={editor==="new"?v.nuevaReserva:"Reprogramar"} tituloRef={panel} onCerrar={cerrarEditor} pie={<PieReserva modo={editor} oferta={offer} profesional={professional} listo={!!offer&&!!client} falta={offer&&!client?`Falta elegir el ${v.cliente.toLowerCase()}`:null} disabled={disabled} onConfirmar={()=>void confirmar()}/>}>
  {editor==="move"&&<p className="mt-2 rounded-lg bg-subtle p-3 text-[14px] text-text-2">Se mantienen el servicio, el precio y la duración acordados. Solo cambia el horario o el profesional.</p>}
  <NuevaReserva key={editor+(moving?.id??"")} modo={editor} cliente={client} clientes={clients} onBuscarClientes={q=>void buscarClientes(q)} minimoBusqueda={pm.minimoBusqueda} onElegirCliente={setClient} onRegistrarCliente={(n,t)=>void registrarCliente(n,t)} servicios={serviciosReserva} servicio={service} onServicio={id=>{setService(id);setProfessional(propio?miPro:"");}} profesionales={prosReserva} profesional={professional} onProfesional={setProfessional} fecha={formDate} hoy={hoy} onFecha={setFormDate} cerrado={d=>!!horarios&&diaCerrado(horarios,d)} opciones={options} consultado={queried} cargando={busy} oferta={offer} onElegirHorario={o=>void seleccionar(o)} etiquetas={{cliente:v.cliente,profesional:"Profesional"}} disabled={disabled}/>
  {offer&&<p className="mt-4 text-[13px] text-text-3">Este horario queda apartado hasta las {hora(offer.expiresAt)} y se vuelve a comprobar al confirmar.</p>}
 </PanelLateral>:null;

 const finAntes=!!blockStart&&!!blockEnd&&blockEnd<=blockStart;
 const panelBloqueo=editor==="block"&&pm.bloquear?<PanelLateral ancho="ancho" titulo="Bloquear horario" tituloRef={panel} onCerrar={()=>setEditor(null)} pie={<Button className="h-[52px] w-full text-[17px]" disabled={disabled||finAntes} onClick={()=>void ejecutar(async()=>{await enviar("/blocks",{target:blockTarget,professionalIds:blockTarget==="all"?[]:blockIds,startUtc:wallToUtc(blockStart),endUtc:wallToUtc(blockEnd),reason,operationKey:crypto.randomUUID()});})}>Confirmar bloqueo</Button>}>
  <fieldset disabled={disabled} className="space-y-5 pt-2"><div><p className="rotulo mb-2">Para quién</p><div className="flex flex-wrap gap-2"><button type="button" aria-pressed={blockTarget==="all"} onClick={()=>setBlockTarget(blockTarget==="all"?"selected":"all")} className={cn("h-10 rounded-full border px-4 text-[14px] font-medium",blockTarget==="all"?"border-foreground bg-riel-activo text-riel-activo-texto":"bg-background",FOCO)}>Todo el equipo</button>{blockTarget==="selected"&&catalog?.professionals.map(p=><button key={p.id} type="button" aria-pressed={blockIds.includes(p.id)} onClick={()=>setBlockIds(blockIds.includes(p.id)?blockIds.filter(id=>id!==p.id):[...blockIds,p.id])} className={cn("flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-4 text-[14px] font-medium",blockIds.includes(p.id)?"border-foreground bg-riel-activo text-riel-activo-texto":"bg-background",FOCO)}><Avatar nombre={p.name} className="h-7 w-7 text-[11px]"/>{p.name}{p.active?"":" · inactivo"}</button>)}</div>{blockTarget==="all"&&<p className="mt-2 text-[13px] text-text-3">Incluye a quienes se sumen después.</p>}</div>
   <div className="grid gap-3"><label className="block text-[14px] font-medium">Desde<Input className="mt-1 h-11" type="datetime-local" value={blockStart} onChange={e=>setBlockStart(e.target.value)}/></label><label className="block text-[14px] font-medium">Hasta<Input className="mt-1 h-11" type="datetime-local" value={blockEnd} aria-invalid={finAntes} aria-describedby={finAntes?"error-fin-bloqueo":undefined} onChange={e=>setBlockEnd(e.target.value)}/></label>{finAntes&&<p id="error-fin-bloqueo" className="-mt-1 text-[13px] font-medium text-danger-text">«Hasta» tiene que ser después de «Desde».</p>}</div>
   <label className="block text-[14px] font-medium">Motivo <span className="font-normal text-text-3">(solo lo ve el equipo)</span><Textarea className="mt-1" maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Almuerzo, trámite, capacitación…"/></label>
   <p className="text-[13px] text-text-3">Si el bloqueo pisa un turno, no se guarda nada y los turnos quedan como estaban.</p></fieldset></PanelLateral>:null;

 const catalogoPropio=catalog&&propio?{...catalog,professionals:catalog.professionals.filter(p=>p.id===miPro),assignments:catalog.assignments.filter(a=>a.professionalId===miPro)}:catalog;
 const panelSinTurno=walkIn&&catalogoPropio?<PanelLateral ancho="ancho" titulo={`Atender sin ${v.turno}`} onCerrar={()=>setWalkIn(false)}><SinTurnoForm vocabulario={v} catalog={catalogoPropio} onClose={()=>setWalkIn(false)} onSaved={async id=>{setWalkIn(false);await cargar();if(id)await abrirDetalle(id);}}/></PanelLateral>:null;

 const paneles=<>{panelReserva}{panelBloqueo}{panelSinTurno}{panelDetalle}</>;

 return <div className="flex min-h-full sm:h-full sm:gap-5 sm:p-5 lg:p-6">
  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
  {/* ---------- Teléfono: título, tira de días, filtros y lista ---------- */}
  {ranura&&createPortal(<button type="button" onClick={()=>{setBuscando(!buscando);if(buscando)setBusqueda("");}} aria-label={buscando?"Cerrar búsqueda":`Buscar por ${v.cliente.toLowerCase()}`} aria-expanded={buscando} className={cn("flex h-11 w-11 items-center justify-center rounded-md text-foreground hover:bg-accent",FOCO)}>{buscando?<X className="h-5 w-5" strokeWidth={1.8} aria-hidden/>:<Search className="h-5 w-5" strokeWidth={1.8} aria-hidden/>}</button>,ranura)}
  <div className="space-y-4 px-4 pb-28 pt-4 sm:hidden">
   <header className="flex items-end justify-between gap-3"><div className="min-w-0"><h1 className="titulo-pagina">{fechaCorta(date)}</h1><p className="mt-1 text-[14px] text-text-2">{data?resumen:" "}</p></div>{date!==hoy&&<Button variant="outline" size="sm" className="h-9" onClick={()=>setDate(hoy)}>Hoy</Button>}</header>
   {buscando&&<div><label htmlFor="buscar-turno" className="sr-only">Buscar por nombre del {v.cliente.toLowerCase()}</label><Input id="buscar-turno" autoFocus className="h-11" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder={`Nombre del ${v.cliente.toLowerCase()}`}/></div>}
   <div className="flex items-center gap-1"><button type="button" aria-label="Semana anterior" disabled={disabled} onClick={()=>setDate(addDaysISO(date,-7))} className={cn("flex h-11 w-7 shrink-0 items-center justify-center text-text-3",FOCO)}><ChevronLeft className="h-5 w-5" aria-hidden/></button>
    <div role="radiogroup" aria-label="Día" className="grid flex-1 grid-cols-7 gap-1">{semanaDe(date).map(d=>{const {inicial,numero}=inicialDia(d),off=!!horarios&&diaCerrado(horarios,d),activo=d===date;return <button key={d} type="button" role="radio" aria-checked={activo} aria-label={`${fechaLarga(d)}${off?", cerrado":""}`} disabled={disabled} onClick={()=>setDate(d)} className={cn("flex h-16 flex-col items-center justify-center rounded-md text-[12px]",activo?"bg-brand text-brand-fg":off?"text-text-4":"text-text-2",FOCO)}>{inicial}<span className={cn("text-[17px] font-semibold tabular-nums",!activo&&!off&&"text-foreground",d===hoy&&!activo&&"underline decoration-2 underline-offset-4")}>{numero}</span></button>;})}</div>
    <button type="button" aria-label="Semana siguiente" disabled={disabled} onClick={()=>setDate(addDaysISO(date,7))} className={cn("flex h-11 w-7 shrink-0 items-center justify-center text-text-3",FOCO)}><ChevronRight className="h-5 w-5" aria-hidden/></button></div>
   {chips&&<div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Filtrar por profesional">{chips}</div>}
   <div className={cn("grid gap-2",pm.bloquear?"grid-cols-2":"grid-cols-1")}><Button variant="outline" className="h-11" disabled={disabled||!habilitado} onClick={abrirSinTurno}>Atender sin {v.turno}</Button>{pm.bloquear&&<Button variant="outline" className="h-11" disabled={disabled||!habilitado} onClick={abrirBloqueo}>Bloquear horario</Button>}</div>
   {avisos}
   {estadoCentral??cerradoAviso??lista}
  </div>
  {habilitado&&!enReserva&&!walkIn&&editor!=="block"&&!detail&&<button type="button" onClick={abrirNuevo} disabled={disabled} className={cn("fijo-diferido fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 items-center gap-2 rounded-full bg-brand pl-5 pr-6 text-[16px] font-semibold text-brand-fg shadow-pop sm:hidden",FOCO)}><Plus className="h-5 w-5" strokeWidth={2} aria-hidden/>Reservar</button>}

  {/* ---------- Tableta y computadora: encabezado, barra y grilla con panel ---------- */}
   <div className="hidden min-h-0 min-w-0 flex-1 flex-col gap-4 sm:flex">
    <header className="flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><Titulo acento={date===hoy?"de hoy":undefined}>{propio?"Mi agenda":"Agenda"}</Titulo><p className="mt-1 text-[15px] text-text-2">{fechaLarga(date)}{data?` · ${resumen}`:""}</p></div>
     <div className="flex flex-wrap gap-2">{pm.bloquear&&<Button variant="outline" className="h-10" disabled={disabled||!habilitado} onClick={abrirBloqueo}>Bloquear horario</Button>}<Button variant="outline" className="h-10" disabled={disabled||!habilitado} onClick={abrirSinTurno}>Atender sin {v.turno}</Button><Button className="h-10" disabled={disabled||!habilitado} onClick={abrirNuevo}><Plus className="h-4 w-4" strokeWidth={2} aria-hidden/>Reservar</Button></div></header>
    <div className="flex flex-wrap items-center gap-3">
     <div className="flex items-center rounded-md border bg-background"><button type="button" aria-label={view==="semana"?"Semana anterior":"Día anterior"} disabled={disabled} onClick={()=>setDate(addDaysISO(date,view==="semana"?-7:-1))} className={cn("flex h-10 w-10 items-center justify-center text-text-2 hover:text-foreground",FOCO)}><ChevronLeft className="h-[18px] w-[18px]" aria-hidden/></button><button type="button" disabled={disabled} onClick={()=>setDate(hoy)} className={cn("h-10 border-x px-4 text-[14px] font-medium",FOCO)}>Hoy</button><button type="button" aria-label={view==="semana"?"Semana siguiente":"Día siguiente"} disabled={disabled} onClick={()=>setDate(addDaysISO(date,view==="semana"?7:1))} className={cn("flex h-10 w-10 items-center justify-center text-text-2 hover:text-foreground",FOCO)}><ChevronRight className="h-[18px] w-[18px]" aria-hidden/></button></div>
     <Segmentado etiqueta="Vista" tono="acento" valor={view} onChange={setView} disabled={disabled} opciones={[{valor:"dia",texto:"Día"},{valor:"semana",texto:"Semana"},{valor:"lista",texto:"Lista"}]}/>
     {chips&&<div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5" aria-label="Filtrar por profesional">{chips}</div>}
    </div>
    {avisos}
    {estadoCentral??(view==="semana"?semana:view==="lista"?<div className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-3xl">{cerradoAviso??lista}</div></div>:cerradoAviso??(horarios&&<AgendaGrilla dia={date} profesionales={profesionales} turnos={turnosDia} horarios={horarios} ahora={ahora} seleccionado={detailId??null} onAbrir={id=>void abrirDetalle(id)} disabled={disabled} cliente={v.ocasional} palabras={v}/>))}
   </div>
  </div>
  {/* Un solo juego de paneles: columna fija desde 1280 px, hoja o cajón (fixed) por debajo. */}
  {paneles}
 </div>;
}
