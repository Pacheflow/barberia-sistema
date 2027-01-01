"use client";
import { avisar } from "@/lib/avisos";
import { avisoDeOperacion } from "@/lib/avisos-agenda";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { zonedWallClockToUtc } from "@/lib/time/slots";
import { Avatar, FOCO, Segmentado } from "./agenda-piezas";
import { fechaCorta, diaDe, hora as horaLocal } from "@/lib/agenda-vista";
import { cn } from "@/lib/utils";
import { vocabularioDe, type Vocabulario } from "@/lib/vocabulario";
import type { CatalogoDto } from "@/lib/barberia-catalogo";
import type { detalleReserva } from "@/server/barberia/reservas-queries";
type Json<T> = T extends Date ? string : T extends Array<infer U> ? Json<U>[] : T extends object ? {
    [K in keyof T]: Json<T[K]>;
} : T;
type Detail = Json<Awaited<ReturnType<typeof detalleReserva>>>;
const money = (v: string) => "Gs. " + new Intl.NumberFormat("es-PY").format(BigInt(v));
export function localActual(d = new Date()) { const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion", year: "numeric", month: "2-digit", day: "2-digit" }).format(d), time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Asuncion", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(d); return parts + "T" + time; }
function utc(value: string) { const date = zonedWallClockToUtc(value.slice(0, 10), value.slice(11, 16), "America/Asuncion"); if (!date || localActual(date).slice(0, 16) !== value.slice(0, 16))
    throw Error("Fecha/hora local inexistente"); const sec = Number(value.slice(17, 19) || 0); const result = new Date(+date + sec * 1000); if (localActual(new Date(+result - 3600000)) === localActual(result) || localActual(new Date(+result + 3600000)) === localActual(result))
    throw Error("La hora es ambigua por un cambio de zona"); return result.toISOString(); }
function useMutation(saved: (id?: string) => Promise<void>) {
    const [busy, setBusy] = useState(false), [error, setError] = useState(""), [retry, setRetry] = useState(false);
    const lock = useRef(false), pending = useRef<{
        path: string;
        method: string;
        body: object;
    } | null>(null);
    async function send(path: string, body: object, method = "POST", replay = false) { if (lock.current)
        return false; lock.current = true; setBusy(true); setError(""); let committed = false; try {
        const op = replay ? pending.current! : { path, body: { ...body, operationKey: crypto.randomUUID() }, method };
        pending.current = op;
        const res = await fetch("/api/barberia/v1" + op.path, { method: op.method, headers: { "Content-Type": "application/json", "Idempotency-Key": (op.body as {
                    operationKey: string;
                }).operationKey }, body: JSON.stringify(op.body) });
        const data = await res.json();
        if (!res.ok) {
            if (res.status < 500) {
                pending.current = null;
                setRetry(false);
            }
            throw Error(data.error?.message ?? "No se pudo guardar");
        }
        committed = true;
        pending.current = null;
        setRetry(false);
        avisar(avisoDeOperacion(op.path));
        await saved(data.bookings?.[0]?.id); return true;
    }
    catch (e) {
        if (pending.current)
            setRetry(true);
        setError(committed ? "Se guardó la operación. Actualiza la agenda para consultar su detalle." : e instanceof Error ? e.message : "No se pudo guardar"); return false;
    }
    finally {
        lock.current = false;
        setBusy(false);
    } }
    const message = <>{error && <p role="alert" className="rounded-lg border border-danger-soft bg-danger-tint p-3 text-[14px] text-danger-text">{error}</p>}{retry && <Button className="h-11 w-full" disabled={busy} variant="outline" onClick={() => void send("", {}, "POST", true)}>Comprobar y reintentar la misma operación</Button>}</>;
    return { busy, error, message, send, setError, retry };
}
const MEDIOS = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta" } as const;
const campo = "block text-[14px] font-medium";
const fecha = (v: string) => `${fechaCorta(diaDe(v))} · ${horaLocal(v)}`;
/** Elección por toque, a todo el ancho (en vez de un select nativo). */
function Opciones<T extends string>({ etiqueta, valor, onChange, opciones }: { etiqueta: string; valor: T; onChange: (v: T) => void; opciones: { valor: T; texto: string }[] }) {
    return <div><p className={cn(campo, "mb-1")}>{etiqueta}</p><div role="radiogroup" aria-label={etiqueta} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>{opciones.map(o => <button key={o.valor} type="button" role="radio" aria-checked={valor === o.valor} onClick={() => onChange(o.valor)} className={cn("min-h-11 rounded-md px-2 text-[14px] font-medium", valor === o.valor ? "border-2 border-brand bg-brand-tint text-foreground" : "border bg-background text-text-2 hover:border-border-strong", FOCO)}>{o.texto}</button>)}</div></div>;
}
function CamposPago({ amount, setAmount, method, setMethod, paidAt, setPaidAt, reason, setReason }: {
    amount: string;
    setAmount: (v: string) => void;
    method: string;
    setMethod: (v: string) => void;
    paidAt: string;
    setPaidAt: (v: string) => void;
    reason: string;
    setReason: (v: string) => void;
}) { return <div className="grid gap-3"><label className={campo}>Importe cobrado (Gs.)<Input className="mt-1 h-11 tabular-nums" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)}/></label><Opciones etiqueta="Medio de cobro" valor={method} onChange={setMethod} opciones={Object.entries(MEDIOS).map(([valor, texto]) => ({ valor, texto }))}/><label className={campo}>Fecha y hora del cobro<Input className="mt-1 h-11" type="datetime-local" step="1" value={paidAt} onChange={e => setPaidAt(e.target.value)}/></label><label className={campo}>Motivo del descuento o ajuste <span className="font-normal text-text-3">(si cobraste distinto)</span><Input className="mt-1 h-11" value={reason} maxLength={300} onChange={e => setReason(e.target.value)}/></label></div>; }
export function SinTurnoForm({ catalog, onSaved, onClose, vocabulario: v = vocabularioDe(null) }: {
    catalog: CatalogoDto;
    vocabulario?: Vocabulario;
    onSaved: (id?: string) => Promise<void>;
    onClose: () => void;
}) {
    const [mode, setMode] = useState("now"), [professionalId, setPro] = useState(""), [serviceId, setService] = useState(""), [contactMode, setContactMode] = useState("occasional"), [contactId, setContact] = useState(""), [q, setQ] = useState(""), [clients, setClients] = useState<{
        id: string;
        name: string;
    }[]>([]), [name, setName] = useState(""), [phone, setPhone] = useState(""), [start, setStart] = useState(""), [end, setEnd] = useState(""), [price, setPrice] = useState(""), [cut, setCut] = useState(false), [reason, setReason] = useState("");
    const m = useMutation(onSaved);
    async function find() { try {
        const r = await fetch("/api/barberia/v1/clients?q=" + encodeURIComponent(q));
        if (!r.ok)
            throw Error("No se pudieron buscar clientes");
        const v = await r.json();
        setClients(v.contacts ?? v.clients ?? []);
    }
    catch (e) {
        m.setError((e as Error).message);
    } }
    async function save() { try {
        if (contactMode !== "occasional" && !contactId)
            throw Error("Elegí o guardá la ficha antes de confirmar");
        await m.send("/walk-ins", { mode, professionalId, serviceId, contactId: contactMode === "occasional" ? null : contactId, reason, ...(mode === "completed" ? { actualStartedAt: utc(start), actualEndedAt: utc(end), priceAmount: price, countsAsHaircut: cut } : {}) });
    }
    catch (e) {
        m.setError((e as Error).message);
    } }
    async function guardarCliente() { try {
        const r = await fetch("/api/barberia/v1/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, phone }) });
        const v = await r.json();
        if (!r.ok)
            throw Error(v.error?.message);
        setContact(v.contact.id);
    }
    catch (e) {
        m.setError((e as Error).message);
    } }
    const pros = catalog.professionals.filter(p => p.active && catalog.assignments.some(a => a.professionalId === p.id && a.serviceId === serviceId));
    return <div className="space-y-5 pb-2 pt-2"><fieldset disabled={m.busy || m.retry} className="space-y-5">
     <Segmentado etiqueta="Tipo de atención" valor={mode} onChange={setMode} opciones={[{ valor: "now", texto: "Empieza ahora" }, { valor: "completed", texto: "Ya realizada" }]}/>
     <div><p className="rotulo mb-2">Servicio</p><div role="radiogroup" aria-label="Servicio sin turno" className="space-y-2">{catalog.services.filter(s => s.active).map(s => <button key={s.id} type="button" role="radio" aria-checked={serviceId === s.id} onClick={() => { setService(s.id); setPro(""); setPrice(s.priceAmount ?? ""); setCut(s.countsAsHaircut ?? false); }} className={cn("flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg bg-background px-4 py-2.5 text-left", serviceId === s.id ? "border-2 border-brand" : "border hover:border-border-strong", FOCO)}><span><span className="texto-nombre block">{s.name}</span><span className="text-[13px] text-text-2">{s.durationMinutes} min</span></span><span className="font-semibold tabular-nums">{money(s.priceAmount)}</span></button>)}</div></div>
     <div><p className="rotulo mb-2">Profesional</p>{!serviceId ? <p className="rounded-lg border border-dashed px-4 py-4 text-center text-[14px] text-text-2">Elegí un servicio para ver quién lo hace.</p> : pros.length === 0 ? <p className="rounded-lg border border-dashed px-4 py-4 text-center text-[14px] text-text-2">Nadie del equipo tiene asignado este servicio.</p> : <div role="radiogroup" aria-label="Profesional de la atención" className="grid grid-cols-3 gap-2">{pros.map(p => <button key={p.id} type="button" role="radio" aria-checked={professionalId === p.id} onClick={() => setPro(p.id)} className={cn("flex min-h-[80px] flex-col items-center justify-center gap-2 rounded-lg px-1 py-2", professionalId === p.id ? "border-2 border-brand bg-brand-tint" : "border bg-background hover:border-border-strong", FOCO)}><Avatar nombre={p.name}/><span className="w-full truncate text-center text-[14px] font-medium">{p.name}</span></button>)}</div>}</div>
     <div className="space-y-3"><p className="rotulo">{v.cliente}</p><Opciones etiqueta="Quién es" valor={contactMode} onChange={v => { setContactMode(v); setContact(""); }} opciones={[{ valor: "occasional", texto: "Ocasional" }, { valor: "existing", texto: "Ya registrado" }, { valor: "new", texto: "Nuevo" }]}/>
     {contactMode === "existing" && <div className="space-y-2"><form className="flex gap-2" onSubmit={e => { e.preventDefault(); void find(); }}><label className="sr-only" htmlFor="buscar-sin-turno">Buscar {v.cliente.toLowerCase()}</label><Input id="buscar-sin-turno" className="h-11" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono"/><Button type="submit" variant="outline" className="h-11 shrink-0">Buscar</Button></form>{clients.length > 0 && <ul role="radiogroup" aria-label={`${v.cliente} encontrado`} className="max-h-56 divide-y overflow-y-auto rounded-md border">{clients.map(c => <li key={c.id}><button type="button" role="radio" aria-checked={contactId === c.id} onClick={() => setContact(c.id)} className={cn("flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left", contactId === c.id ? "bg-brand-tint font-semibold" : "hover:bg-row-hover", FOCO)}><Avatar nombre={c.name} className="h-8 w-8 text-[11px]"/>{c.name}</button></li>)}</ul>}</div>}
     {contactMode === "new" && <div className="space-y-3"><label className={campo}>Nombre<Input className="mt-1 h-11" value={name} onChange={e => setName(e.target.value)}/></label><label className={campo}>Teléfono <span className="font-normal text-text-3">(opcional)</span><Input className="mt-1 h-11" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)}/></label><Button className="h-11 w-full" disabled={!!contactId || !name.trim()} variant="outline" onClick={() => void guardarCliente()}>{contactId ? "Guardado" : `Guardar ${v.cliente.toLowerCase()}`}</Button></div>}</div>
     {mode === "completed" ? <div className="space-y-3"><p className="text-[14px] text-text-2">Cargá cómo fue esa atención. La fecha en que la cargás se guarda aparte.</p><label className={campo}>Empezó<Input className="mt-1 h-11" type="datetime-local" step="1" value={start} onChange={e => setStart(e.target.value)}/></label><label className={campo}>Terminó<Input className="mt-1 h-11" type="datetime-local" step="1" value={end} onChange={e => setEnd(e.target.value)}/></label><label className={campo}>Precio acordado (Gs.)<Input className="mt-1 h-11 tabular-nums" inputMode="numeric" value={price} onChange={e => setPrice(e.target.value)}/></label><label className="flex min-h-11 items-center gap-3 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-brand" checked={cut} onChange={e => setCut(e.target.checked)}/>Cuenta como corte</label><label className={campo}>Motivo <span className="font-normal text-text-3">(si el precio o las horas cambian)</span><Textarea className="mt-1" maxLength={300} value={reason} onChange={e => setReason(e.target.value)}/></label></div> : <p className="text-[14px] text-text-2">Empieza al confirmar y ocupa la duración del servicio, sin pisar turnos ni salir del horario.</p>}
     <div className="grid gap-2"><Button className="h-[52px] w-full text-[17px]" disabled={!serviceId || !professionalId} onClick={() => void save()}>{mode === "now" ? "Comenzar atención" : "Guardar atención realizada"}</Button></div></fieldset>{m.message}<Button className="h-11 w-full" variant="ghost" disabled={m.busy || m.retry} onClick={onClose}>Cancelar</Button></div>;
}
export function GestionAtencion({ detail, onSaved, onBusy }: {
    detail: Detail;
    onSaved: (id?: string) => Promise<void>;
    onBusy: (v: boolean) => void;
}) {
    const b = detail.booking, p = detail.payment;
    const [action, setAction] = useState(""), [end, setEnd] = useState(""), [start, setStart] = useState(""), [until, setUntil] = useState(""), [reason, setReason] = useState(""), [target, setTarget] = useState("cancelada"), [withPay, setWithPay] = useState(false), [amount, setAmount] = useState(p?.amount ?? b.priceAmountSnapshot ?? ""), [method, setMethod] = useState(p?.method ?? "cash"), [paidAt, setPaidAt] = useState(localActual(p ? new Date(p.paidAt) : new Date())), [adjustment, setAdjustment] = useState(p?.adjustmentReason ?? ""), [history, setHistory] = useState<{
        action: string;
        version: number;
        reason: string;
        recordedAt: string;
        after: {
            amount?: string;
            paidAt?: string;
            method?: string;
            status?: string;
        };
    }[] | null>(null);
    const m = useMutation(onSaved);
    useEffect(() => { onBusy(m.busy || m.retry); return () => onBusy(false); }, [m.busy, m.retry, onBusy]);
    const ongoing = b.status === "agendada" && !!b.actualStartedAt, overdue = ongoing && Date.parse(b.extendedUntilUtc ?? b.endsAtUtc!) <= Date.now();
    async function submit() { try {
        let ok=false; const base = { expectedVersion: b.version, reason }, payment = { amount, method, paidAt: utc(paidAt), adjustmentReason: adjustment };
        if (action === "complete")
            ok=await m.send(`/bookings/${b.id}/complete`, { ...base, actualStartedAt: b.actualStartedAt ?? utc(start), actualEndedAt: utc(end), ...(withPay ? { payment } : {}) });
        else if (action === "extend")
            ok=await m.send(`/bookings/${b.id}/extend`, { ...base, until: utc(until) });
        else if (action === "correct")
            ok=await m.send(`/bookings/${b.id}/correct-outcome`, { ...base, status: target });
        else if (action === "void")
            ok=await m.send(`/payments/${p!.id}/void`, { expectedVersion: p!.version, reason });
        else if (action === "edit")
            ok=await m.send(`/payments/${p!.id}`, { ...payment, expectedVersion: p!.version, reason, revalidate: p!.status === "voided" }, "PATCH");
        else if (action === "payment")
            ok=await m.send(`/bookings/${b.id}/payment`, { ...payment, expectedVersion: b.version });
        if(ok)setAction("");
    }
    catch (e) {
        m.setError((e as Error).message);
    } }
    const paid = p?.status === "valid", complimentary = b.priceAmountSnapshot === "0";
    const ocupado = m.busy || m.retry;
    // «Finalizar y cobrar»: abre la finalización con el cobro marcado y la hora actual como fin (todo editable antes de guardar).
    const finalizar = () => { setAction("complete"); setWithPay(!complimentary); setPaidAt(localActual()); setEnd(localActual()); };
    return <div className="space-y-3">{overdue && <p role="alert" className="rounded-lg border border-danger-soft bg-danger-tint p-3 text-[14px] text-danger-text">El tiempo estimado ya pasó y la atención sigue en curso. No se ofrecen horarios nuevos de este profesional hasta finalizar o ampliar. Los turnos siguientes se mantienen.</p>}{b.status === "realizada" && <p className={cn("rounded-lg p-3 text-[14px] font-medium", paid || complimentary ? "bg-success-tint text-success-text" : "bg-warning-tint text-warning-text")}>{paid ? `Cobro registrado: ${money(p.amount)} · ${MEDIOS[p.method as keyof typeof MEDIOS] ?? p.method}` : complimentary ? "Cortesía, sin cobro pendiente" : p ? "Cobro anulado · Atención pendiente de cobro" : "Atención pendiente de cobro"}</p>}
 {!action && <div className="grid gap-2">{b.status === "agendada" && <>{!ongoing && Date.now() < Date.parse(b.scheduledAt) && <p className="text-[13px] text-text-3">Se puede iniciar a partir de las {horaLocal(b.scheduledAt)}.</p>}{!ongoing && <Button className="h-12 w-full text-[16px]" disabled={ocupado || Date.now() < Date.parse(b.scheduledAt) || Date.now() >= Date.parse(b.endsAtUtc!)} onClick={() => void m.send(`/bookings/${b.id}/start`, { expectedVersion: b.version })}>Iniciar atención</Button>}{ongoing ? <Button className="h-12 w-full text-[16px]" disabled={ocupado} onClick={finalizar}>{complimentary ? "Finalizar atención" : "Finalizar y cobrar"}</Button> : <Button className="h-11 w-full" disabled={ocupado || Date.now() < Date.parse(b.scheduledAt)} variant="outline" onClick={() => { setAction("complete"); setWithPay(false); }}>Registrar como realizada</Button>}{ongoing && <Button className="h-11 w-full" disabled={ocupado} variant="outline" onClick={() => setAction("extend")}>Ampliar atención</Button>}</>}{b.status === "realizada" && !paid && !complimentary && !p && <Button className="h-12 w-full text-[16px]" disabled={ocupado} onClick={() => { setPaidAt(localActual()); setAction("payment"); }}>Registrar cobro</Button>}</div>}
 {!action && (p || b.status === "realizada") && <div className="space-y-2">{p && <details className="rounded-lg border"><summary className={cn("cursor-pointer px-3 py-2.5 text-[14px] font-semibold text-text-2", FOCO)}>Cobro e historial</summary><div className="space-y-3 border-t p-3"><p className="text-[14px]">{money(p.amount)} · {p.status === "valid" ? "Válido" : "Anulado"} · {fecha(p.paidAt)}</p><div className="grid gap-2"><Button className="h-11" variant="outline" disabled={ocupado || b.status !== "realizada"} onClick={() => { setAmount(p.amount); setMethod(p.method); setPaidAt(localActual(new Date(p.paidAt))); setAction("edit"); }}>{p.status === "voided" ? "Revalidar mismo cobro" : "Corregir cobro"}</Button>{paid && <Button className="h-11 text-danger-text" variant="outline" disabled={ocupado} onClick={() => setAction("void")}>Anular cobro</Button>}<Button className="h-11" variant="ghost" onClick={() => void fetch(`/api/barberia/v1/payments/${p.id}/history`).then(async (r) => { const v = await r.json(); if (!r.ok)
        throw Error(v.error?.message); setHistory(v.history); }).catch(e => m.setError(e.message))}>Consultar revisiones</Button></div>{history && <ol className="space-y-2 text-[13px]">{history.map(h => <li key={h.version}><span className="font-medium">Versión {h.version} · {({ create: "Registro", correct: "Corrección", void: "Anulación", revalidate: "Revalidación" })[h.action] ?? h.action} · {h.reason}</span><br /><span className="text-text-3">{[h.after.amount && money(h.after.amount), h.after.method && MEDIOS[h.after.method as keyof typeof MEDIOS], h.after.paidAt && fecha(h.after.paidAt)].filter(Boolean).join(" · ")}</span></li>)}</ol>}</div></details>}{b.status === "realizada" && <details className="rounded-lg border"><summary className={cn("cursor-pointer px-3 py-2.5 text-[14px] font-semibold text-text-2", FOCO)}>Corregir resultado registrado</summary><div className="space-y-3 border-t p-3"><p className="text-[14px] text-text-2">El historial se conserva. Primero anulá cualquier cobro válido. La atención no se vuelve a abrir.</p><Button className="h-11 w-full" variant="outline" disabled={ocupado || paid} onClick={() => setAction("correct")}>Corregir finalización errónea</Button></div></details>}</div>}
 {action && <fieldset disabled={ocupado} className="space-y-4 rounded-lg border bg-subtle p-4"><h3 className="texto-nombre">{({ complete: withPay ? "Finalizar y cobrar" : "Finalizar atención", extend: "Ampliar atención", correct: "Corregir resultado", payment: "Registrar cobro", edit: p?.status === "voided" ? "Revalidar cobro" : "Corregir cobro", void: "Anular cobro" })[action]}</h3>{action === "complete" && <><div className="grid gap-3"><label className={campo}>Empezó<Input className="mt-1 h-11" type="datetime-local" step="1" readOnly={!!b.actualStartedAt} value={b.actualStartedAt ? localActual(new Date(b.actualStartedAt)) : start} onChange={e => setStart(e.target.value)}/></label><label className={campo}>Terminó<Input className="mt-1 h-11" type="datetime-local" step="1" value={end} onChange={e => setEnd(e.target.value)}/></label></div><Button className="h-11 w-full" variant="ghost" onClick={() => { const ya = localActual(); setEnd(ya); if (withPay) setPaidAt(ya); }}>Usar la hora actual como fin</Button>{!complimentary && <label className="flex min-h-11 items-center gap-3 text-[14px] font-medium"><input type="checkbox" className="h-5 w-5 accent-brand" checked={withPay} onChange={e => { setWithPay(e.target.checked); setPaidAt(localActual()); }}/>Registrar también el cobro</label>}</>}{action === "extend" && <label className={campo}>Nuevo fin estimado<Input className="mt-1 h-11" type="datetime-local" step="1" value={until} onChange={e => setUntil(e.target.value)}/></label>}{action === "correct" && <Opciones etiqueta="Resultado corregido" valor={target} onChange={setTarget} opciones={[{ valor: "cancelada", texto: "Cancelada" }, ...(b.entryKind === "scheduled" ? [{ valor: "no_show", texto: "Ausencia" }] : [])]}/>}{["payment", "edit"].includes(action) || action === "complete" && withPay ? <CamposPago amount={amount} setAmount={setAmount} method={method} setMethod={v => setMethod(v as typeof method)} paidAt={paidAt} setPaidAt={setPaidAt} reason={adjustment} setReason={setAdjustment}/> : null}{action !== "payment" && <label className={campo}>Motivo <span className="font-normal text-text-3">(obligatorio para ampliar, corregir o anular)</span><Textarea className="mt-1" maxLength={300} value={reason} onChange={e => setReason(e.target.value)}/></label>}{action === "void" && <p className="text-[14px] text-text-2">Anular saca este cobro de los ingresos. No devuelve dinero.</p>}<div className="grid gap-2"><Button className="h-12 w-full text-[16px]" onClick={() => void submit()}>{action === "complete" ? (withPay ? "Finalizar y registrar cobro" : "Finalizar sin cobrar") : action === "payment" ? "Confirmar cobro" : "Confirmar cambio"}</Button><Button className="h-11 w-full" variant="ghost" onClick={() => setAction("")}>Volver al detalle</Button></div></fieldset>}{m.message}</div>;
}
