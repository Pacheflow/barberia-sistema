"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { solicitudSimulador } from "@/lib/solicitud-simulador";
import type { leerSimulacion } from "@/server/barberia/simulador";
type Json<T> = T extends Date ? string : T extends Array<infer U> ? Json<U>[] : T extends object ? {
    [K in keyof T]: Json<T[K]>;
} : T;
type State = Json<Awaited<ReturnType<typeof leerSimulacion>>>;
const url = "/api/dev/barberia/simulator";
export function BarberiaSimulator() {
    const [client, setClient] = useState("A"), [conversation, setConversation] = useState(""), [state, setState] = useState<State | null>(null), [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [retry, setRetry] = useState(false);
    const locked = useRef(false), pending = useRef<object | null>(null), generation = useRef(0);
    const load = useCallback(async (id: string) => { const g = ++generation.current; const { response: r, data } = await solicitudSimulador<State & { error?: { message?: string } }>(url + "?" + new URLSearchParams({ conversationId: id }), { cache: "no-store" }); if (!r.ok)
        throw Error(data.error?.message || "No se pudo consultar la simulación"); if (g === generation.current)
        setState(data); }, []);
    useEffect(() => { if (!conversation)
        return; const ref = generation; const refresh = () => { void load(conversation).catch(e => setError(e.message)); }; refresh(); const timer = setInterval(refresh, 2000); return () => { clearInterval(timer); ref.current++; }; }, [conversation, load]);
    async function send(body: object, replay = false) { if (locked.current)
        return; locked.current = true; setBusy(true); setError(""); try {
        const request = replay ? pending.current! : { ...body, operationKey: crypto.randomUUID() };
        pending.current = request;
        const { response: r, data: v } = await solicitudSimulador<{ conversationId?: string; error?: { message?: string } }>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) });
        if (!r.ok) {
            if (r.status < 500) {
                pending.current = null;
                setRetry(false);
            }
            throw Error(v.error?.message || "No se pudo guardar el evento");
        }
        pending.current = null;
        setRetry(false);
        const id = v.conversationId ?? conversation;
        setConversation(id);
        setText("");
        await load(id);
    }
    catch (e) {
        if (pending.current)
            setRetry(true);
        setError(e instanceof Error ? e.message : "No se pudo completar la simulación");
    }
    finally {
        locked.current = false;
        setBusy(false);
    } }
    const disabled = busy || retry;
    return <div className="mx-auto w-full max-w-5xl space-y-5 p-3 sm:p-5"><header className="space-y-2"><h1 className="text-2xl font-bold">Simulador de conversaciones</h1><p className="text-sm font-semibold text-brand-text">Desarrollo Fase 5 · Nea con proveedor determinista · Sin WhatsApp ni modelo externo real</p><p className="text-sm text-text-2">Las identidades de prueba provienen del adaptador de este simulador. Escribir un nombre o teléfono en el chat no cambia la identidad.</p></header><fieldset disabled={disabled} className="flex flex-wrap items-end gap-3"><label className="space-y-1 text-sm">Identidad de prueba<select aria-label="Identidad de prueba" value={client} onChange={e => setClient(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3"><option value="A">Cliente A</option><option value="B">Cliente B</option><option value="C">Cliente C</option></select></label><Button onClick={() => void send({ action: "new", client })}>Nueva conversación simulada</Button></fieldset>
 {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}{retry && <Button disabled={busy} variant="outline" onClick={() => void send({}, true)}>Reintentar el mismo evento</Button>}
 {state && <><p role="status" className="text-sm">{state.aiEnabled ? "Nea puede atender esta conversación simulada" : "Derivada a atención humana; la automatización está detenida"}</p><section className="space-y-3 rounded-lg border p-3"><h2 className="text-lg font-semibold">Mensajes</h2>{state.messages.length ? <ol className="space-y-3">{state.messages.map(m => <li key={m.id} className="space-y-1 border-b pb-3 last:border-0 last:pb-0"><p className="text-xs font-medium text-text-2">{m.direction === "in" ? "Cliente simulado" : "Negocio / Nea"} · {new Date(m.createdAt).toLocaleString("es-PY", { timeZone: "America/Asuncion" })}</p><p className="whitespace-pre-wrap break-words text-sm">{m.text}</p></li>)}</ol> : <p className="text-sm text-text-3">Todavía no hay mensajes.</p>}{state.truncated && <p className="text-sm">Mostrando los primeros 200 mensajes. Crea una conversación nueva para otro ensayo.</p>}</section>
 {state.buttons.map(b => <section key={b.intentId} className="space-y-3 rounded-lg border bg-subtle p-4"><h2 className="font-semibold">Confirmación del canal simulado</h2><p className="text-sm">{b.summary}</p><p className="text-xs text-text-2">Vence: {new Date(b.expiresAt).toLocaleString("es-PY", { timeZone: "America/Asuncion" })}. El botón confirma únicamente este resumen.</p><div className="flex flex-wrap gap-2"><Button disabled={disabled || !state.aiEnabled} onClick={() => void send({ action: "confirm", conversationId: conversation, intentId: b.intentId, buttonToken: b.buttonToken, replyToMessageId: b.replyToMessageId })}>Confirmar propuesta</Button><Button variant="outline" disabled={disabled || !state.aiEnabled} onClick={() => void send({ action: "back", conversationId: conversation, intentId: b.intentId, buttonToken: b.buttonToken, replyToMessageId: b.replyToMessageId })}>Volver sin confirmar</Button></div></section>)}
 <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (text.trim())
            void send({ action: "message", conversationId: conversation, text }); }}><label className="block space-y-2 text-sm">Mensaje del cliente<Textarea value={text} maxLength={1000} disabled={disabled || !state.aiEnabled} onChange={e => setText(e.target.value)} placeholder="Por ejemplo: Quiero reservar un corte mañana a las 15:00 con Carlos"/></label><Button type="submit" disabled={disabled || !state.aiEnabled || !text.trim()}>{busy ? "Enviando…" : "Enviar al simulador"}</Button></form><details><summary className="cursor-pointer text-sm font-semibold">Operaciones observadas</summary><ul className="mt-3 space-y-2 text-sm">{state.intents.map(i => <li key={i.id}>{({ awaiting_confirmation: "Esperando confirmación", confirmed: "Confirmada por canal", consumed: "Ejecutada", rejected: "Descartada", superseded: "Reemplazada", expired: "Vencida", pending_delivery: "Entrega pendiente" })[i.status]} · {i.summary}{i.consumedBookingId && <span className="block text-xs">Reserva: {i.consumedBookingId}</span>}</li>)}</ul><label className="mt-3 block text-xs">Referencia de esta conversación<Input readOnly value={conversation}/></label></details></>}
 </div>;
}
