"use client";
/**
 * Parte 6 — Finanzas básicas (boceto aprobado el 23/12/2026).
 *
 * - «total» (dueño y administración): cobrado, gastos, ganancia, pendientes,
 *   la caja con lo que debería haber, cobrado por medio y por profesional, la
 *   lista de gastos y los cierres anteriores.
 * - «carga» (Recepción habilitada): cargar gastos, ver los suyos de hoy y
 *   cerrar la caja contando sin ver cuánto debería haber.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEvents } from "@/components/use-events";
import { Esqueleto, FOCO, Segmentado } from "@/components/bookings/agenda-piezas";
import { etiquetaPeriodo, mover, type Periodo } from "@/components/bookings/inicio-barberia";
import { guaranies } from "@/lib/agenda-vista";
import { cn } from "@/lib/utils";
import {
  CATEGORIAS_GASTO,
  CATEGORIA_CORTA,
  CATEGORIA_ETIQUETA,
  MEDIO_COBRO_ETIQUETA,
  MEDIO_GASTO_ETIQUETA,
  conPuntos,
  diferenciaCaja,
  montoDesdeTexto,
  type CategoriaGasto,
  type MedioGasto,
} from "@/lib/barberia-finanzas";
import type { estadoCaja, resumenFinanzas, vistaCarga } from "@/server/barberia/finanzas";

type Json<T> = T extends Date ? string : T extends Array<infer U> ? Json<U>[] : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
type Total = Json<Awaited<ReturnType<typeof resumenFinanzas>>>;
type Carga = Json<Awaited<ReturnType<typeof vistaCarga>>>;
type Caja = Json<Awaited<ReturnType<typeof estadoCaja>>>;
type Gasto = Total["gastos"][number];

const ZONA = "America/Asuncion";
const fmtHora = new Intl.DateTimeFormat("es-PY", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtCorto = new Intl.DateTimeFormat("es-PY", { timeZone: ZONA, weekday: "short", day: "numeric" });
const hora = (iso: string) => fmtHora.format(new Date(iso));
const diaDe = (iso: string | Date) => fmtDia.format(new Date(iso));
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const corto = (iso: string) => mayus(fmtCorto.format(new Date(iso)).replace(".", ""));

/** «hoy 08:00», «ayer 20:10», «Lun 21, 20:10». */
function cuando(iso: string, ahora = new Date()) {
  const d = diaDe(iso), hoy = diaDe(ahora), ayer = diaDe(new Date(+ahora - 86400000));
  return d === hoy ? `hoy ${hora(iso)}` : d === ayer ? `ayer ${hora(iso)}` : `${corto(iso)}, ${hora(iso)}`;
}
function abiertaDesde(c: { openedAt: string; primera: boolean }) {
  return c.primera ? "Primera caja: desde hoy a las 00:00" : `Abierta desde ${cuando(c.openedAt)}`;
}
const nueva = () => crypto.randomUUID();
/** Con signo: «− Gs. 90.000» (la caja o la ganancia pueden quedar negativas). */
function firmado(v: string) {
  const n = BigInt(v);
  return n < 0n ? `− ${guaranies((-n).toString())}` : guaranies(v);
}

async function enviar<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(v?.error?.message ?? "No se pudo guardar. Probá de nuevo.");
  return v as T;
}

function Indicador({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle: React.ReactNode; tono?: "bien" | "aviso" }) {
  return (
    <div className="min-w-0 rounded-lg border bg-background p-4 sm:p-5">
      <p className="text-[13px] font-medium text-text-2">{titulo}</p>
      <p className={cn("mt-2 font-display text-[22px] font-semibold leading-none tracking-tight tabular-nums sm:text-[28px]", tono === "bien" && "text-success-text", tono === "aviso" && "text-warning-text")}>{valor}</p>
      <p className="mt-2 text-[13px] text-text-3">{detalle}</p>
    </div>
  );
}
function Tarjeta({ titulo, extra, accion, children, className }: { titulo: string; extra?: React.ReactNode; accion?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-lg border bg-background", className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="titulo-seccion">{titulo}</h2>
          {extra}
        </div>
        {accion}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}
function Fila({ izq, der, fuerte }: { izq: React.ReactNode; der: React.ReactNode; fuerte?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-2.5 text-[14px]", !fuerte && "border-b")}>
      <span className={cn(fuerte && "text-[15px] font-semibold")}>{izq}</span>
      <span className={cn("shrink-0 tabular-nums", fuerte && "font-display text-[20px] font-semibold")}>{der}</span>
    </div>
  );
}

/** Diálogo nativo: foco atrapado, Escape y fondo los maneja el navegador. */
function Dialogo({ abierto, titulo, subtitulo, onCerrar, children }: { abierto: boolean; titulo: string; subtitulo?: string; onCerrar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      aria-labelledby="dialogo-titulo"
      className="m-auto w-[calc(100%-24px)] max-w-[520px] rounded-xl border bg-background p-0 text-foreground shadow-pop backdrop:bg-overlay"
    >
      {abierto && (
        <div className="max-h-[calc(100dvh-48px)] overflow-y-auto p-5 sm:p-7">
          <h2 id="dialogo-titulo" className="font-display text-[22px] font-semibold tracking-tight">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-[14px] text-text-2">{subtitulo}</p>}
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

function CampoMonto({ id, etiqueta, valor, onChange, fuerte, ayuda }: { id: string; etiqueta: string; valor: string; onChange: (digitos: string) => void; fuerte?: boolean; ayuda?: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[14px] font-semibold">{etiqueta}</label>
      <div className={cn("flex h-12 items-center gap-2 rounded-md border bg-background px-3 focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand-soft", fuerte && "border-border-strong")}>
        <span className="text-text-3" aria-hidden>Gs.</span>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={conPuntos(valor)}
          onChange={(e) => onChange(montoDesdeTexto(e.target.value) ?? "")}
          className={cn("min-w-0 flex-1 bg-transparent tabular-nums outline-none", fuerte ? "text-[18px] font-semibold" : "text-[16px]")}
        />
      </div>
      {ayuda}
    </div>
  );
}

function MensajeError({ texto }: { texto: string }) {
  return texto ? <p role="alert" className="rounded-md border border-danger-soft bg-danger-tint p-3 text-[14px] text-danger-text">{texto}</p> : null;
}

function Pie({ ocupado, texto, onCancelar, onConfirmar, deshabilitado }: { ocupado: boolean; texto: string; onCancelar: () => void; onConfirmar: () => void; deshabilitado?: boolean }) {
  return (
    <div className="mt-6 flex justify-end gap-2">
      <Button type="button" variant="ghost" className="h-11" onClick={onCancelar}>Cancelar</Button>
      <Button type="button" className="h-11 px-5" disabled={ocupado || deshabilitado} onClick={onConfirmar}>{ocupado ? "Guardando…" : texto}</Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function DialogoGasto({ abierto, comoRecepcion, onCerrar, onListo }: { abierto: boolean; comoRecepcion: boolean; onCerrar: () => void; onListo: () => void }) {
  const [monto, setMonto] = useState(""), [categoria, setCategoria] = useState<CategoriaGasto | null>(null), [detalle, setDetalle] = useState(""), [medio, setMedio] = useState<MedioGasto>("cash");
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), clave = useRef(nueva());
  useEffect(() => {
    if (abierto) { setMonto(""); setCategoria(null); setDetalle(""); setMedio("cash"); setError(""); clave.current = nueva(); }
  }, [abierto]);
  const guardar = async () => {
    if (!monto || monto === "0") return setError("Escribí el monto.");
    if (!categoria) return setError("Elegí una categoría.");
    setOcupado(true); setError("");
    try {
      await enviar("/api/barberia/v1/finanzas/gastos", { amount: monto, category: categoria, detail: detalle.trim() || undefined, method: medio, operationKey: clave.current });
      onListo();
    } catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Dialogo abierto={abierto} titulo="Cargar gasto" onCerrar={onCerrar}>
      <div className="space-y-5">
        <CampoMonto id="gasto-monto" etiqueta="Monto" valor={monto} onChange={setMonto} fuerte />
        <fieldset>
          <legend className="mb-2 text-[14px] font-semibold">Categoría</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIAS_GASTO.map((c) => (
              <button key={c} type="button" aria-pressed={categoria === c} onClick={() => setCategoria(c)}
                className={cn("h-10 rounded-full border px-3.5 text-[14px] transition-colors", categoria === c ? "border-foreground bg-foreground font-medium text-background" : "border-border-strong bg-background hover:border-foreground", FOCO)}>
                {CATEGORIA_ETIQUETA[c]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <label htmlFor="gasto-detalle" className="block text-[14px] font-semibold">Detalle <span className="font-normal text-text-3">(opcional)</span></label>
          <Input id="gasto-detalle" value={detalle} maxLength={120} onChange={(e) => setDetalle(e.target.value)} className="h-11 text-[15px]" placeholder="Por ejemplo: cera y shampoo" />
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-[14px] font-semibold">¿Cómo se pagó?</legend>
          {(["cash", "other"] as const).map((m) => (
            <label key={m} className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2", medio === m ? "border-foreground ring-1 ring-foreground" : "border-border-strong")}>
              <input type="radio" name="gasto-medio" checked={medio === m} onChange={() => setMedio(m)} className="h-[18px] w-[18px] accent-foreground" />
              <span>
                <span className="block text-[15px] font-semibold">{MEDIO_GASTO_ETIQUETA[m]}</span>
                {m === "cash" && <span className="block text-[13px] text-text-2">Se descuenta de lo que debería haber en la caja</span>}
              </span>
            </label>
          ))}
        </fieldset>
        {comoRecepcion && <p className="text-[13px] text-text-3">Ves solo los gastos que cargaste hoy. Los totales los ve el dueño.</p>}
        <MensajeError texto={error} />
      </div>
      <Pie ocupado={ocupado} texto="Guardar gasto" onCancelar={onCerrar} onConfirmar={() => void guardar()} />
    </Dialogo>
  );
}

function DialogoAnular({ gasto, onCerrar, onListo }: { gasto: Gasto | null; onCerrar: () => void; onListo: () => void }) {
  const [motivo, setMotivo] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  useEffect(() => { setMotivo(""); setError(""); }, [gasto]);
  const anular = async () => {
    if (!gasto) return;
    if (!motivo.trim()) return setError("Escribí por qué se anula.");
    setOcupado(true); setError("");
    try { await enviar(`/api/barberia/v1/finanzas/gastos/${encodeURIComponent(gasto.id)}/anular`, { reason: motivo.trim() }); onListo(); }
    catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Dialogo abierto={!!gasto} titulo="Anular gasto" subtitulo={gasto ? `${CATEGORIA_CORTA[gasto.category]} · ${guaranies(gasto.amount)}${gasto.detail ? ` · ${gasto.detail}` : ""}` : undefined} onCerrar={onCerrar}>
      <div className="space-y-4">
        <p className="text-[14px] text-text-2">El gasto no se borra: queda tachado con el motivo y deja de sumar.</p>
        <div className="space-y-1.5">
          <label htmlFor="anular-motivo" className="block text-[14px] font-semibold">¿Por qué se anula?</label>
          <Textarea id="anular-motivo" rows={2} maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="text-[15px]" placeholder="Por ejemplo: se cargó dos veces" />
        </div>
        <MensajeError texto={error} />
      </div>
      <Pie ocupado={ocupado} texto="Anular gasto" onCancelar={onCerrar} onConfirmar={() => void anular()} />
    </Dialogo>
  );
}

function DialogoCierre({ abierto, caja, ciega, onCerrar, onListo }: { abierto: boolean; caja: Caja | { openedAt: string; primera: boolean } | null; ciega: boolean; onCerrar: () => void; onListo: (queda: string) => void }) {
  const [contado, setContado] = useState(""), [retiro, setRetiro] = useState(""), [motivo, setMotivo] = useState("");
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), clave = useRef(nueva());
  useEffect(() => {
    if (abierto) { setContado(""); setRetiro(""); setMotivo(""); setError(""); clave.current = nueva(); }
  }, [abierto]);
  const completa = caja && "expected" in caja ? caja : null;
  const dif = completa && contado ? diferenciaCaja(contado, completa.expected) : null;
  const sacar = retiro || "0";
  const pasado = contado !== "" && BigInt(sacar) > BigInt(contado);
  const queda = contado && !pasado ? (BigInt(contado) - BigInt(sacar)).toString() : null;
  const cerrar = async () => {
    if (!caja) return;
    if (contado === "") return setError("Escribí cuánto efectivo contaste (puede ser 0).");
    if (pasado) return setError("No se puede sacar más de lo que se contó.");
    if (!ciega && dif && dif.tipo !== "justo" && !motivo.trim()) return setError("Hay diferencia: escribí qué pasó.");
    setOcupado(true); setError("");
    try {
      const r = await enviar<{ cierre: { remaining: string } }>("/api/barberia/v1/finanzas/caja/cerrar", { counted: contado, withdrawn: sacar, reason: motivo.trim() || undefined, openedAt: caja.openedAt, operationKey: clave.current });
      onListo(r.cierre.remaining);
    } catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Dialogo abierto={abierto} titulo="Cerrar la caja" subtitulo={caja ? (caja.primera ? "Desde hoy a las 00:00 hasta ahora" : `Desde el cierre de ${cuando(caja.openedAt)} hasta ahora`) : undefined} onCerrar={onCerrar}>
      <div className="space-y-5">
        {completa && (
          <div className="rounded-lg bg-secondary px-4 py-1">
            <Fila izq={completa.primera ? "Con qué abrió" : "Quedó del cierre anterior"} der={guaranies(completa.opening)} />
            <Fila izq={`+ Cobros en efectivo (${completa.cashInCount})`} der={guaranies(completa.cashIn)} />
            <Fila izq={`− Gastos con efectivo de la caja (${completa.cashOutCount})`} der={guaranies(completa.cashOut)} />
            <div className="flex items-baseline justify-between gap-4 py-2.5 text-[15px] font-semibold"><span>Debería haber</span><span className="tabular-nums">{firmado(completa.expected)}</span></div>
          </div>
        )}
        {ciega && <p className="text-[14px] text-text-2">Contá el efectivo que hay en la caja y anotalo. El dueño ve si coincide.</p>}
        <CampoMonto id="cierre-contado" etiqueta="¿Cuánto efectivo contaste?" valor={contado} onChange={setContado} fuerte />
        {dif && (
          <div role="status" className={cn("flex items-center gap-2.5 rounded-md px-3.5 py-3 text-[15px] font-semibold", dif.tipo === "justo" ? "bg-success-tint text-success-text" : dif.tipo === "falta" ? "bg-warning-tint text-warning-text" : "bg-info-tint text-info-text")}>
            {dif.tipo !== "justo" && <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />}
            {dif.tipo === "justo" ? "Está justo" : dif.tipo === "falta" ? `Faltan ${guaranies(dif.monto)}` : `Sobran ${guaranies(dif.monto)}`}
          </div>
        )}
        {(ciega || (dif && dif.tipo !== "justo")) && (
          <div className="space-y-1.5">
            <label htmlFor="cierre-motivo" className="block text-[14px] font-semibold">
              {ciega ? <>¿Algo para avisar? <span className="font-normal text-text-3">(opcional)</span></> : <>¿Qué pasó? <span className="font-normal text-text-3">(hace falta si hay diferencia)</span></>}
            </label>
            <Textarea id="cierre-motivo" rows={2} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="text-[15px]" />
          </div>
        )}
        <CampoMonto
          id="cierre-retiro"
          etiqueta="¿Cuánto sacás de la caja?"
          valor={retiro}
          onChange={setRetiro}
          ayuda={<p className={cn("text-[14px]", pasado ? "text-danger-text" : "text-text-2")}>{pasado ? "No se puede sacar más de lo que se contó." : <>Queda en la caja para el próximo turno: <b className="text-foreground">{queda !== null ? guaranies(queda) : "—"}</b></>}</p>}
        />
        <p className="text-[13px] text-text-3">Lo que se cobre o gaste después de cerrar entra en la caja siguiente. Un cierre no se puede borrar.</p>
        <MensajeError texto={error} />
      </div>
      <Pie ocupado={ocupado} texto="Cerrar caja" onCancelar={onCerrar} onConfirmar={() => void cerrar()} />
    </Dialogo>
  );
}

/* ------------------------------------------------------------------ */

function TablaGastos({ gastos, conFecha, onAnular }: { gastos: Gasto[]; conFecha: boolean; onAnular?: (g: Gasto) => void }) {
  if (!gastos.length) return <p className="py-4 text-center text-[14px] text-text-2">No hay gastos cargados en este período.</p>;
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
      <table className="w-full min-w-[640px] text-[14px]">
        <thead>
          <tr className="border-b text-left text-text-3">
            <th scope="col" className="pb-2 font-medium">{conFecha ? "Cuándo" : "Hora"}</th>
            <th scope="col" className="pb-2 font-medium">Categoría</th>
            <th scope="col" className="pb-2 font-medium">Detalle</th>
            <th scope="col" className="pb-2 font-medium">Cómo se pagó</th>
            <th scope="col" className="pb-2 font-medium">Cargó</th>
            <th scope="col" className="pb-2 text-right font-medium">Monto</th>
            {onAnular && <th scope="col" className="pb-2"><span className="sr-only">Acciones</span></th>}
          </tr>
        </thead>
        <tbody>
          {gastos.map((g) => {
            const anulado = g.status === "voided";
            return (
              <tr key={g.id} className={cn("border-b last:border-0", anulado && "text-text-3")}>
                <td className="py-2.5 tabular-nums">{conFecha ? `${corto(g.createdAt)}, ${hora(g.createdAt)}` : hora(g.createdAt)}</td>
                <td className={cn(anulado && "line-through")}>{CATEGORIA_CORTA[g.category]}</td>
                <td className="max-w-[220px]">
                  <span className={cn("block truncate", anulado && "line-through")}>{g.detail ?? "—"}</span>
                  {anulado && <span className="block truncate text-[13px]">Anulado: {g.voidReason}</span>}
                </td>
                <td>{MEDIO_GASTO_ETIQUETA[g.method]}</td>
                <td>{g.createdByName}</td>
                <td className={cn("text-right tabular-nums", anulado && "line-through")}>{guaranies(g.amount)}</td>
                {onAnular && (
                  <td className="text-right">
                    {!anulado && <button type="button" onClick={() => onAnular(g)} className={cn("h-9 rounded-md px-2.5 text-[14px] text-text-2 hover:bg-accent hover:text-foreground", FOCO)}>Anular</button>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FinanzasCliente({ modo, initialDate }: { modo: "total" | "carga"; initialDate: string }) {
  const [period, setPeriod] = useState<Periodo>("today"), [date, setDate] = useState(initialDate);
  const [total, setTotal] = useState<Total | null>(null), [carga, setCarga] = useState<Carga | null>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [gastoAbierto, setGastoAbierto] = useState(false), [cierreAbierto, setCierreAbierto] = useState(false), [anulando, setAnulando] = useState<Gasto | null>(null);
  const [aviso, setAviso] = useState("");
  const generation = useRef(0);

  const load = useCallback(async () => {
    const n = ++generation.current;
    setBusy(true);
    try {
      const qs = modo === "total" ? `?${new URLSearchParams({ period, date })}` : "";
      const r = await fetch(`/api/barberia/v1/finanzas${qs}`, { cache: "no-store" });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(v?.error?.message ?? "No pudimos cargar las finanzas");
      if (generation.current !== n) return;
      if (v.modo === "total") setTotal(v); else setCarga(v);
      setError("");
    } catch (e) {
      if (generation.current === n) setError((e as Error).message);
    } finally {
      if (generation.current === n) setBusy(false);
    }
  }, [modo, period, date]);
  useEffect(() => { void load(); }, [load]);
  useEvents({ onFinanzasUpdated: () => void load(), onBookingUpdated: () => void load(), onReconnect: () => void load() });
  useEffect(() => { const f = () => void load(); window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, [load]);

  const listoGasto = () => { setGastoAbierto(false); setAviso("Gasto guardado."); void load(); };
  const listoCierre = (queda: string) => { setCierreAbierto(false); setAviso(`Caja cerrada. Quedan ${guaranies(queda)} para el próximo turno.`); void load(); };
  const listoAnular = () => { setAnulando(null); setAviso("Gasto anulado."); void load(); };

  const botonGasto = (
    <Button type="button" className="h-11 px-4" onClick={() => { setAviso(""); setGastoAbierto(true); }}>
      <Plus className="h-[18px] w-[18px]" aria-hidden /> Cargar gasto
    </Button>
  );
  const avisoVista = aviso && <p role="status" className="rounded-md border border-success-soft bg-success-tint p-3 text-[14px] text-success-text">{aviso}</p>;
  const errorVista = error && (
    <div role="alert" className="rounded-lg border bg-background p-8 text-center">
      <p className="texto-nombre">No pudimos cargar las finanzas</p>
      <p className="mt-1 text-[14px] text-text-2">{error}</p>
      <Button className="mt-4" variant="outline" onClick={() => void load()}>Reintentar</Button>
    </div>
  );

  if (modo === "carga") {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-5 sm:space-y-6 sm:p-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0"><h1 className="titulo-pagina">Finanzas</h1><p className="mt-1 text-[15px] text-text-2">Cargá los gastos y cerrá la caja</p></div>
          {botonGasto}
        </header>
        {avisoVista}
        {error && !carga ? errorVista : !carga ? <div className="space-y-4" role="status" aria-label="Cargando"><Esqueleto className="h-28" /><Esqueleto className="h-48" /></div> : (
          <>
            <Tarjeta titulo="Caja" extra={<span className="rounded-full bg-success-tint px-2.5 py-0.5 text-[12px] font-semibold text-success-text">{abiertaDesde(carga.caja)}</span>}
              accion={<Button type="button" variant="outline" className="h-10" onClick={() => { setAviso(""); setCierreAbierto(true); }}>Cerrar caja</Button>}>
              <p className="text-[14px] text-text-2">Al cerrar, contá el efectivo y anotalo. Lo que debería haber lo ve el dueño.</p>
            </Tarjeta>
            <Tarjeta titulo="Mis gastos de hoy">
              <TablaGastos gastos={carga.gastos} conFecha={false} />
            </Tarjeta>
          </>
        )}
        <DialogoGasto abierto={gastoAbierto} comoRecepcion onCerrar={() => setGastoAbierto(false)} onListo={listoGasto} />
        <DialogoCierre abierto={cierreAbierto} caja={carga?.caja ?? null} ciega onCerrar={() => setCierreAbierto(false)} onListo={listoCierre} />
      </div>
    );
  }

  const d = total;
  const maxMedio = d ? d.porMedio.reduce((m, x) => (BigInt(x.amount) > m ? BigInt(x.amount) : m), 1n) : 1n;
  const negativa = d ? BigInt(d.totales.ganancia) < 0n : false;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="titulo-pagina">Finanzas</h1>
          <p className="mt-1 text-[15px] text-text-2">{etiquetaPeriodo(period, date, d)}{d?.period.partial ? " · hasta ahora" : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border bg-background">
            <button type="button" aria-label="Período anterior" disabled={busy} onClick={() => setDate(mover(period, date, -1))} className={cn("flex h-10 w-10 items-center justify-center text-text-2 hover:text-foreground", FOCO)}><ChevronLeft className="h-[18px] w-[18px]" aria-hidden /></button>
            <button type="button" aria-label="Período siguiente" disabled={busy} onClick={() => setDate(mover(period, date, 1))} className={cn("flex h-10 w-10 items-center justify-center border-l text-text-2 hover:text-foreground", FOCO)}><ChevronRight className="h-[18px] w-[18px]" aria-hidden /></button>
          </div>
          <Segmentado etiqueta="Período" valor={period} onChange={(p) => { setPeriod(p); setDate(initialDate); }} opciones={[{ valor: "today", texto: "Hoy" }, { valor: "week", texto: "Semana" }, { valor: "month", texto: "Mes" }]} />
          {botonGasto}
        </div>
      </header>
      {avisoVista}

      {error && !d ? errorVista : !d ? (
        <div className="space-y-4" role="status" aria-label="Cargando"><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Esqueleto key={i} className="h-28" />)}</div><Esqueleto className="h-64" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Indicador titulo="Cobrado" valor={guaranies(d.totales.cobrado)} detalle={`${d.totales.cobros} ${d.totales.cobros === 1 ? "cobro" : "cobros"}`} />
            <Indicador titulo="Gastos" valor={guaranies(d.totales.gastos)} detalle={`${d.totales.cantidadGastos} ${d.totales.cantidadGastos === 1 ? "gasto cargado" : "gastos cargados"}`} />
            <Indicador titulo="Ganancia" valor={firmado(d.totales.ganancia)} detalle="Cobrado menos gastos" tono={negativa ? "aviso" : "bien"} />
            <Indicador titulo="Pendientes de cobro" valor={String(d.totales.pendientes)} tono={d.totales.pendientes ? "aviso" : undefined}
              detalle={d.totales.pendientes ? <>{guaranies(d.totales.pendienteMonto)} · <Link href="/bookings" className={cn("font-medium text-warning-text underline", FOCO)}>ver en la agenda</Link></> : "Todo cobrado"} />
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Tarjeta titulo="Caja" extra={<span className="rounded-full bg-success-tint px-2.5 py-0.5 text-[12px] font-semibold text-success-text">{abiertaDesde(d.caja)}</span>}
              accion={<Button type="button" variant="outline" className="h-10" onClick={() => { setAviso(""); setCierreAbierto(true); }}>Cerrar caja</Button>}>
              <Fila izq={d.caja.primera ? "Con qué abrió" : "Quedó del cierre anterior"} der={guaranies(d.caja.opening)} />
              <Fila izq={<>+ Cobros en efectivo <span className="text-text-3">({d.caja.cashInCount})</span></>} der={guaranies(d.caja.cashIn)} />
              <Fila izq={<>− Gastos pagados con efectivo de la caja <span className="text-text-3">({d.caja.cashOutCount})</span></>} der={guaranies(d.caja.cashOut)} />
              <Fila izq="Debería haber en la caja" der={firmado(d.caja.expected)} fuerte />
            </Tarjeta>
            <Tarjeta titulo="Cobrado por medio de pago">
              <ul className="space-y-4">
                {d.porMedio.map((m) => (
                  <li key={m.method}>
                    <div className="mb-1.5 flex justify-between gap-3 text-[14px]"><span>{MEDIO_COBRO_ETIQUETA[m.method]} <span className="text-text-3">({m.count})</span></span><b className="tabular-nums">{guaranies(m.amount)}</b></div>
                    <div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${Number((BigInt(m.amount) * 1000n) / maxMedio) / 10}%` }} /></div>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          </div>

          <Tarjeta titulo="Gastos" accion={<button type="button" onClick={() => { setAviso(""); setGastoAbierto(true); }} className={cn("text-[14px] font-semibold text-brand-text hover:underline", FOCO)}>+ Cargar gasto</button>}>
            <TablaGastos gastos={d.gastos} conFecha={period !== "today"} onAnular={(g) => { setAviso(""); setAnulando(g); }} />
          </Tarjeta>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <Tarjeta titulo="Cobrado por profesional">
              {d.porProfesional.length === 0 ? <p className="py-4 text-center text-[14px] text-text-2">Sin cobros en este período.</p> : (
                <ul className="divide-y">
                  {d.porProfesional.map((p) => (
                    <li key={p.professionalId} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                      <span className="min-w-0 truncate"><span className="font-medium">{p.name}</span> <span className="text-text-3">· {p.payments} {p.payments === 1 ? "cobro" : "cobros"}</span></span>
                      <b className="shrink-0 tabular-nums">{guaranies(p.amount)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
            <Tarjeta titulo="Cierres de caja anteriores">
              {d.cierres.length === 0 ? <p className="py-4 text-center text-[14px] text-text-2">Todavía no se cerró ninguna caja.</p> : (
                <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
                  <table className="w-full min-w-[520px] text-[14px] tabular-nums">
                    <thead><tr className="border-b text-text-3"><th scope="col" className="pb-2 text-left font-medium">Cierre</th><th scope="col" className="pb-2 text-right font-medium">Debía haber</th><th scope="col" className="pb-2 text-right font-medium">Contado</th><th scope="col" className="pb-2 text-right font-medium">Diferencia</th><th scope="col" className="pb-2 pl-4 text-left font-medium">Cerró</th></tr></thead>
                    <tbody>
                      {d.cierres.map((c) => {
                        const dif = diferenciaCaja(c.counted, c.expected);
                        return (
                          <tr key={c.id} className="border-b align-top last:border-0">
                            <td className="py-2.5">{corto(c.closedAt)}, {hora(c.closedAt)}</td>
                            <td className="py-2.5 text-right">{firmado(c.expected)}</td>
                            <td className="py-2.5 text-right">{guaranies(c.counted)}</td>
                            <td className={cn("py-2.5 text-right", dif.tipo === "justo" ? "text-success-text" : dif.tipo === "falta" ? "font-semibold text-warning-text" : "font-semibold text-info-text")}>
                              {dif.tipo === "justo" ? "Justo" : dif.tipo === "falta" ? `Faltó ${guaranies(dif.monto)}` : `Sobró ${guaranies(dif.monto)}`}
                              {c.reason && <span className="block text-[13px] font-normal text-text-3">{c.reason}</span>}
                            </td>
                            <td className="py-2.5 pl-4">{c.closedByName}{c.blind && <span className="block text-[13px] text-text-3">contó sin ver</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Tarjeta>
          </div>
          <p className="text-[13px] text-text-3">«Cobrado» suma los cobros por la fecha del cobro; los gastos, por la fecha en que se cargaron. La caja va de un cierre al siguiente.</p>
        </>
      )}
      {error && d && <p role="alert" className="text-[14px] text-danger-text">{error}</p>}
      <DialogoGasto abierto={gastoAbierto} comoRecepcion={false} onCerrar={() => setGastoAbierto(false)} onListo={listoGasto} />
      <DialogoCierre abierto={cierreAbierto} caja={d?.caja ?? null} ciega={false} onCerrar={() => setCierreAbierto(false)} onListo={listoCierre} />
      <DialogoAnular gasto={anulando} onCerrar={() => setAnulando(null)} onListo={listoAnular} />
    </div>
  );
}
