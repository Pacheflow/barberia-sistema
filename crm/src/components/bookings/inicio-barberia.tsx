"use client";
/**
 * Piedra — Inicio: saludo, cuatro indicadores, los próximos turnos de hoy,
 * el resumen por profesional y los servicios más pedidos. Los números son los
 * de siempre (`/summary`); los nombres de los clientes de los próximos turnos
 * salen de la agenda del día (`/bookings`).
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useEvents } from "@/components/use-events";
import { addDaysISO } from "@/lib/time/slots";
import { diaDe, estadoDe, fechaLarga, guaranies, hora } from "@/lib/agenda-vista";
import { Titulo } from "@/components/ui/titulo";
import { Contador } from "@/components/ui/contador";
import { ChipEstado, Esqueleto, FOCO, Segmentado } from "./agenda-piezas";
import { cn } from "@/lib/utils";
import { mayus, vocabularioDe, type Vocabulario } from "@/lib/vocabulario";
import type { resumenGestion } from "@/server/barberia/estadisticas";
import type { listarReservas } from "@/server/barberia/reservas-queries";
type Json<T> = T extends Date ? string : T extends Array<infer U> ? Json<U>[] : T extends object ? {
    [K in keyof T]: Json<T[K]>;
} : T;
type Resumen = Json<Awaited<ReturnType<typeof resumenGestion>>>;
type Agenda = Json<Awaited<ReturnType<typeof listarReservas>>>;
export type Periodo = "today" | "week" | "month";

const ZONA = "America/Asuncion";
function saludo(d = new Date()) {
    const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, hour: "2-digit", hourCycle: "h23" }).format(d));
    return h < 12 ? "Buen día" : h < 20 ? "Buenas tardes" : "Buenas noches";
}
const mesLargo = (dia: string) => { const s = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(dia + "T12:00:00Z")); return s.charAt(0).toUpperCase() + s.slice(1); };
const diaMes = (dia: string) => new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(dia + "T12:00:00Z"));
/** Parte 6 — También lo usa Finanzas. */
export function etiquetaPeriodo(period: Periodo, date: string, r: { period: { from: string; to: string } } | null) {
    if (period === "today") return fechaLarga(date);
    if (period === "month") return mesLargo(date);
    return r ? `Semana del ${diaMes(r.period.from)} al ${diaMes(r.period.to)}` : "Semana";
}
export function mover(period: Periodo, date: string, n: number) {
    if (period === "today") return addDaysISO(date, n);
    if (period === "week") return addDaysISO(date, 7 * n);
    const d = new Date(date.slice(0, 8) + "01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 10);
}

function Indicador({ titulo, valor, detalle, aviso }: { titulo: string; valor: string; detalle: string; aviso?: boolean }) {
    return <div className="indicador min-w-0 rounded-lg border bg-background p-4 sm:p-5"><p className="text-[13px] font-medium text-text-2">{titulo}</p><p className={cn("indicador-valor mt-2 font-display text-[22px] font-semibold leading-none tracking-tight tabular-nums sm:text-[30px]", aviso && "indicador-aviso text-warning-text")}><Contador texto={valor} /></p><p className="mt-2 text-[13px] text-text-3">{detalle}</p></div>;
}
function Tarjeta({ titulo, acento, accion, children, className }: { titulo: string; acento?: string; accion?: React.ReactNode; children: React.ReactNode; className?: string }) {
    return <section className={cn("min-w-0 rounded-lg border bg-background", className)}><header className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"><Titulo nivel={2} acento={acento}>{titulo}</Titulo>{accion}</header><div className="p-4 sm:p-5">{children}</div></section>;
}

/**
 * Parte 3 — Qué Inicio ve cada rol:
 * - «negocio» (dueño y administración): los números de todo el negocio;
 * - «recepcion»: solo los turnos del día, sin montos (no pide `/summary`);
 * - «profesional»: sus turnos y sus números (`/summary` ya llega recortado).
 */
export type ModoInicio = "negocio" | "recepcion" | "profesional";
export function InicioBarberia({ initialDate, nombre, vocabulario: v = vocabularioDe(null), modo = "negocio" }: {
    initialDate: string;
    nombre?: string;
    vocabulario?: Vocabulario;
    modo?: ModoInicio;
}) {
    const conNumeros = modo !== "recepcion", propio = modo === "profesional";
    const [period, setPeriod] = useState<Periodo>("today"), [date, setDate] = useState(initialDate), [data, setData] = useState<Resumen | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
    const [hoyTurnos, setHoyTurnos] = useState<Agenda["bookings"] | null>(null);
    const generation = useRef(0);
    const load = useCallback(async () => { const n = ++generation.current; setBusy(true); setError(""); try {
        const r = await fetch(`/api/barberia/v1/summary?${new URLSearchParams({ period, date })}`, { cache: "no-store" });
        const v = await r.json();
        if (!r.ok)
            throw Error(v.error?.message ?? "No se pudieron consultar los indicadores");
        if (generation.current === n)
            setData(v);
    }
    catch (e) {
        if (generation.current === n) {
            setData(null);
            setError((e as Error).message);
        }
    }
    finally {
        if (generation.current === n)
            setBusy(false);
    } }, [period, date]);
    // Solo lectura, para mostrar nombres: los turnos de hoy.
    const cargarHoy = useCallback(async () => { try {
        const r = await fetch(`/api/barberia/v1/bookings?${new URLSearchParams({ from: initialDate, to: initialDate })}`, { cache: "no-store" });
        if (r.ok) setHoyTurnos(((await r.json()) as Agenda).bookings);
    } catch { /* el resto de Inicio funciona igual */ } }, [initialDate]);
    useEffect(() => { setData(null); if (conNumeros) void load(); }, [load, conNumeros]);
    useEffect(() => { void cargarHoy(); }, [cargarHoy]);
    const todo = useCallback(() => { if (conNumeros) void load(); void cargarHoy(); }, [load, cargarHoy, conNumeros]);
    useEvents({ onBookingUpdated: todo, onReconnect: todo });
    useEffect(() => { window.addEventListener("focus", todo); return () => window.removeEventListener("focus", todo); }, [todo]);

    const ahora = Date.now();
    const vivos = (hoyTurnos ?? []).filter(b => b.kind === "session" && b.status === "agendada" && diaDe(b.scheduledAt) === initialDate);
    const faltan = vivos.filter(b => !b.actualStartedAt && Date.parse(b.scheduledAt) >= ahora);
    const proximos = vivos.filter(b => b.actualStartedAt || Date.parse(b.endsAtUtc ?? b.scheduledAt) >= ahora).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)).slice(0, 5);
    const whatsapp = data ? data.origins.filter(o => o.channel === "whatsapp_ai" || o.channel === "whatsapp_human").reduce((n, o) => n + o.count, 0) : 0;
    const maxServicio = Math.max(1, ...(data?.services ?? []).map(s => s.count));
    const primerNombre = nombre?.trim().split(/\s+/)[0];

    const listaProximos = (filas: typeof proximos) => !hoyTurnos ? <div className="space-y-2">{[0, 1, 2].map(i => <Esqueleto key={i} className="h-12"/>)}</div> : filas.length === 0 ? <p className="py-4 text-center text-[14px] text-text-2">No quedan {v.turnos} para hoy.</p> : <ul className="lista-escalonada divide-y">{filas.map(b => <li key={b.id}><Link href={`/bookings?vista=dia&fecha=${initialDate}`} className={cn("flex min-h-[56px] items-center gap-3 py-2.5 hover:bg-row-hover", FOCO)}><span className="hora-grande w-12 shrink-0 text-[15px] font-semibold tabular-nums">{hora(b.scheduledAt)}</span><span className="min-w-0 flex-1"><span className="texto-nombre block truncate">{b.contactName ?? v.ocasional}</span><span className="block truncate text-[13px] text-text-2">{[b.serviceNameSnapshot, propio ? null : b.professionalNameSnapshot].filter(Boolean).join(" · ")}</span></span><ChipEstado estado={estadoDe(b)}/></Link></li>)}</ul>;

    if (!conNumeros) {
        // Recepción: los turnos del día y nada de montos.
        const delDia = (hoyTurnos ?? []).filter(b => b.kind === "session" && diaDe(b.scheduledAt) === initialDate && b.status !== "cancelada");
        const enCurso = delDia.filter(b => b.status === "agendada" && b.actualStartedAt && !b.actualEndedAt);
        const atendidos = delDia.filter(b => b.status === "realizada");
        const restantes = vivos.filter(b => b.actualStartedAt || Date.parse(b.endsAtUtc ?? b.scheduledAt) >= ahora).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
        const valor = (n: number) => hoyTurnos ? String(n) : "—";
        return <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:p-6">
         <header className="min-w-0"><Titulo acento={primerNombre}>{saludo()}{primerNombre ? "," : ""}</Titulo><p className="mt-1 text-[15px] text-text-2">{fechaLarga(initialDate)}</p></header>
         <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Indicador titulo={`${mayus(v.turnos)} de hoy`} valor={valor(delDia.length)} detalle={`Sin contar los cancelados`}/>
          <Indicador titulo="Faltan hoy" valor={valor(faltan.length)} detalle={faltan[0] ? `El próximo a las ${hora(faltan[0].scheduledAt)}` : `No quedan ${v.turnos} por empezar`}/>
          <Indicador titulo="En curso" valor={valor(enCurso.length)} detalle={enCurso.length ? "Atenciones empezadas" : "Nadie en atención"}/>
          <Indicador titulo="Atendidos" valor={valor(atendidos.length)} detalle="Atenciones terminadas hoy"/>
         </div>
         <Tarjeta titulo={`Próximos ${v.turnos}`} acento="de hoy" accion={<Link href="/bookings" className={cn("enlace text-[14px] font-semibold text-brand-text", FOCO)}>Ver agenda →</Link>}>{listaProximos(restantes.slice(0, 12))}</Tarjeta>
         <Link href="/bookings" className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full sm:hidden")}>Ir a la agenda</Link>
        </div>;
    }

    return <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:p-6">
     <header className="flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><Titulo acento={primerNombre}>{saludo()}{primerNombre ? "," : ""}</Titulo><p className="mt-1 text-[15px] text-text-2">{etiquetaPeriodo(period, date, data)}{data?.period.partial ? " · hasta ahora" : ""}</p></div>
      <div className="flex items-center gap-2"><div className="flex items-center rounded-md border bg-background"><button type="button" aria-label="Período anterior" disabled={busy} onClick={() => setDate(mover(period, date, -1))} className={cn("flex h-10 w-10 items-center justify-center text-text-2 hover:text-foreground", FOCO)}><ChevronLeft className="h-[18px] w-[18px]" aria-hidden/></button><button type="button" aria-label="Período siguiente" disabled={busy} onClick={() => setDate(mover(period, date, 1))} className={cn("flex h-10 w-10 items-center justify-center border-l text-text-2 hover:text-foreground", FOCO)}><ChevronRight className="h-[18px] w-[18px]" aria-hidden/></button></div>
       <Segmentado etiqueta="Período" valor={period} onChange={p => { setPeriod(p); setDate(initialDate); }} opciones={[{ valor: "today", texto: "Hoy" }, { valor: "week", texto: "Semana" }, { valor: "month", texto: "Mes" }]}/></div></header>

     {error && !data ? <div role="alert" className="rounded-lg border bg-background p-8 text-center"><p className="texto-nombre">No pudimos cargar los números</p><p className="mt-1 text-[14px] text-text-2">{error}</p><Button className="mt-4" variant="outline" onClick={() => void load()}>Reintentar</Button></div>
      : !data ? <div className="space-y-4" role="status" aria-label="Cargando"><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <Esqueleto key={i} className="h-32"/>)}</div><Esqueleto className="h-64"/></div>
      : <>
       <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Indicador titulo={propio ? "Mis atenciones" : "Atenciones realizadas"} valor={String(data.totals.services)} detalle={`${data.totals.scheduledServices} con ${v.turno} · ${data.totals.walkInServices} sin ${v.turno}`}/>
        <Indicador titulo={propio ? "Lo que cobré" : "Cobrado"} valor={guaranies(data.totals.income)} detalle={propio ? "Cobros de mis atenciones" : "Solo cobros registrados"}/>
        {period === "today" && date === initialDate
         ? <Indicador titulo={propio ? `Mis ${v.turnos} que faltan hoy` : `${mayus(v.turnos)} que faltan hoy`} valor={hoyTurnos ? String(faltan.length) : "—"} detalle={faltan[0] ? `El próximo a las ${hora(faltan[0].scheduledAt)}` : `No quedan ${v.turnos} por empezar`}/>
         : <Indicador titulo="Reservas recibidas" valor={String(data.totals.received)} detalle={`${whatsapp} por WhatsApp`}/>}
        <Indicador titulo="Pendientes de cobro" valor={String(data.totals.unpaid)} detalle={data.totals.unpaid ? "Atenciones sin cobro registrado" : "Todo cobrado"} aviso={data.totals.unpaid > 0}/>
       </div>

       <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Tarjeta titulo={propio ? `Mis próximos ${v.turnos}` : `Próximos ${v.turnos}`} acento="de hoy" accion={<Link href="/bookings" className={cn("enlace text-[14px] font-semibold text-brand-text", FOCO)}>{propio ? "Ver mi agenda →" : "Ver agenda →"}</Link>}>
         {listaProximos(proximos)}
        </Tarjeta>
        <Tarjeta titulo={propio ? "Mis más pedidos" : "Más pedidos"}>
         {data.services.length === 0 ? <p className="py-4 text-center text-[14px] text-text-2">Todavía no hay atenciones terminadas en este período.</p> : <ol className="lista-escalonada space-y-3">{data.services.slice(0, 6).map(s => <li key={s.serviceId}><div className="mb-1 flex justify-between gap-3 text-[14px]"><span className="truncate font-medium">{s.name}</span><span className="tabular-nums text-text-2">{s.count}</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden><div className="barra-valor h-full rounded-full bg-brand" style={{ width: `${(s.count / maxServicio) * 100}%` }}/></div></li>)}</ol>}
        </Tarjeta>
       </div>

       {!propio && <Tarjeta titulo="Por profesional">
        {data.professionals.length === 0 ? <p className="py-4 text-center text-[14px] text-text-2">Sin actividad en este período.</p> : <>
         <table className="hidden w-full text-[14px] tabular-nums sm:table"><thead><tr className="border-b text-text-3">{["Profesional", "Atenciones", `Sin ${v.turno}`, "Ausencias", "Cobrado"].map((x, i) => <th key={x} scope="col" className={cn("pb-2 font-medium", i === 0 ? "text-left" : "text-right")}>{x}</th>)}</tr></thead><tbody>{data.professionals.map(p => <tr key={p.professionalId} className="border-b last:border-0"><td className="py-3 font-medium">{p.name}</td><td className="py-3 text-right">{p.services}</td><td className="py-3 text-right">{p.walkInServices}</td><td className="py-3 text-right">{p.absences}</td><td className="py-3 text-right font-medium">{guaranies(p.income)}</td></tr>)}</tbody></table>
         <ul className="divide-y sm:hidden">{data.professionals.map(p => <li key={p.professionalId} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="texto-nombre block truncate">{p.name}</span><span className="text-[13px] text-text-2">{p.services} atenciones · {p.walkInServices} sin {v.turno} · {p.absences} ausencias</span></span><span className="shrink-0 font-semibold tabular-nums">{guaranies(p.income)}</span></li>)}</ul>
        </>}
       </Tarjeta>}
       <p className="text-[13px] text-text-3">{propio ? "«Lo que cobré»" : "«Cobrado»"} suma los cobros que registró el equipo, por la fecha del cobro.</p>
      </>}
     {error && data && <p role="alert" className="text-[14px] text-danger-text">{error}</p>}
     {/* Acceso rápido en el teléfono */}
     <Link href="/bookings" className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full sm:hidden")}>{propio ? "Ir a mi agenda" : "Ir a la agenda"}</Link>
    </div>;
}
