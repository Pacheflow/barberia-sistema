"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Titulo } from "@/components/ui/titulo";
import { PantallaCarga } from "@/components/pantalla-carga";
import { fechaLarga, guaranies, hora as horaDe, sumarDias } from "@/lib/agenda-vista";
import { MINUTOS_LIMITE_GESTION, normalizarCelular, type ClienteWeb, type HorarioWeb, type NegocioWeb, type TurnoWeb } from "@/lib/reservas-web";

/**
 * Parte 5 — La página pública de reservas, según el boceto aprobado.
 *
 * Celular: un paso por vez, barra de progreso arriba y botón fijo abajo.
 * Computadora: los pasos hechos quedan plegados con «Cambiar» y el resumen
 * va al costado. Después de reservar, la dirección pasa a ser el enlace del
 * turno («Tu turno»): desde ahí se cambia o se cancela hasta 2 horas antes.
 */

type Paso = 1 | 2 | 3 | 4 | "listo" | "turno" | "cambio" | "cancelado" | "yaTenes";
const CUALQUIERA = "any";
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

type Respuesta<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

async function pedir<T>(url: string, body?: unknown): Promise<Respuesta<T>> {
  try {
    const r = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = (await r.json().catch(() => null)) as (T & { error?: { code: string; message: string } }) | null;
    if (r.ok && data) return { ok: true, data };
    return { ok: false, status: r.status, code: data?.error?.code ?? "error", message: data?.error?.message ?? "Algo salió mal. Intentá de nuevo." };
  } catch {
    return { ok: false, status: 0, code: "network", message: "No hay conexión. Revisá tu internet e intentá de nuevo." };
  }
}

/** Una llave por pestaña: ata las opciones de horario a este navegador. */
function useVisitante(): string {
  const [v] = useState(() => {
    if (typeof window === "undefined") return "";
    const guardado = sessionStorage.getItem("reservar:visitante");
    if (guardado) return guardado;
    const nuevo = crypto.randomUUID();
    sessionStorage.setItem("reservar:visitante", nuevo);
    return nuevo;
  });
  return v;
}

const primerNombre = (s: string) => s.trim().split(/\s+/)[0] ?? "";
const diaSemana = (dia: string) => new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "short" }).format(new Date(dia + "T12:00:00Z")).replace(".", "");
const mes = (dia: string) => { const m = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", month: "long" }).format(new Date(dia + "T12:00:00Z")); return m.charAt(0).toUpperCase() + m.slice(1); };
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

function archivoCalendario(t: TurnoWeb, negocio: string) {
  const f = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const fin = t.finUtc ?? new Date(Date.parse(t.inicioUtc) + 30 * 60000).toISOString();
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Barberia System//Reservas//ES", "BEGIN:VEVENT", `UID:${t.id}@reservas`, `DTSTAMP:${f(new Date().toISOString())}`, `DTSTART:${f(t.inicioUtc)}`, `DTEND:${f(fin)}`, `SUMMARY:${t.servicio} en ${negocio}`.replace(/[,;]/g, " "), t.profesional ? `DESCRIPTION:Con ${t.profesional}` : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "turno.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ReservarCliente({ negocio, enlace: enlaceInicial, turno: turnoInicial, cliente }: { negocio: NegocioWeb; enlace?: string; turno?: TurnoWeb; cliente?: ClienteWeb | null }) {
  const visitante = useVisitante();
  const base = `/api/reservar/${negocio.slug}`;
  const zona = negocio.zona;

  // Desde el chat con un turno por delante: primero se muestra ese turno (el
  // botón viejo de WhatsApp no se puede borrar y puede volver a tocarse).
  const proximo = turnoInicial ? null : cliente?.proximo ?? null;
  const [paso, setPaso] = useState<Paso>(turnoInicial ? (turnoInicial.estado === "cancelada" ? "cancelado" : "turno") : proximo ? "yaTenes" : 1);
  const [servicioId, setServicioId] = useState<string | null>(null);
  const [profId, setProfId] = useState<string | null>(null);
  const [desde, setDesde] = useState(negocio.hoy);
  const [dia, setDia] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<HorarioWeb[] | null>(null);
  const [elegido, setElegido] = useState<HorarioWeb | null>(null);
  // Desde WhatsApp ya se sabe quién es: el formulario llega completo.
  const [nombre, setNombre] = useState(cliente?.nombre ?? "");
  const [tel, setTel] = useState(cliente?.celular ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turno, setTurno] = useState<TurnoWeb | null>(turnoInicial ?? proximo?.turno ?? null);
  const [enlace, setEnlace] = useState<string | null>(enlaceInicial ?? proximo?.enlace ?? null);
  const [avisado, setAvisado] = useState(false);
  const [cambiado, setCambiado] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [cambioConCualquiera, setCambioConCualquiera] = useState(false);
  // La oferta y la llave de la operación en curso: un reintento reusa las dos.
  const pendiente = useRef<{ startUtc: string; offerToken: string; operationKey: string } | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  // Brasa · Fase 5 — Hacia dónde se movió el paso: el contenido entra desde
  // la derecha al avanzar y desde la izquierda al volver.
  const pasoPrevio = useRef<Paso>(paso);
  const [direccion, setDireccion] = useState<"adelante" | "atras" | null>(null);
  if (pasoPrevio.current !== paso) {
    const orden = (p: Paso) => (typeof p === "number" ? p : p === "cambio" ? 3 : 5);
    setDireccion(orden(paso) < orden(pasoPrevio.current) ? "atras" : "adelante");
    pasoPrevio.current = paso;
  }

  const servicio = negocio.servicios.find(s => s.id === servicioId) ?? null;
  const enCambio = paso === "cambio";
  const profesionalesDelServicio = useMemo(() => (servicio ? negocio.profesionales.filter(p => servicio.profesionales.includes(p.id)) : []), [servicio, negocio.profesionales]);
  const cambioProf = turno?.profesionalId && negocio.profesionales.some(p => p.id === turno.profesionalId) && !cambioConCualquiera ? turno.profesionalId : undefined;
  const profConsulta = enCambio ? cambioProf : profId && profId !== CUALQUIERA ? profId : undefined;
  const hasta = useMemo(() => { const h = sumarDias(desde, 6); return h > negocio.ultimoDia ? negocio.ultimoDia : h; }, [desde, negocio.ultimoDia]);
  const diasVentana = useMemo(() => Array.from({ length: diasEntre(desde, hasta) + 1 }, (_, i) => sumarDias(desde, i)), [desde, hasta]);
  const plazoDias = diasEntre(negocio.hoy, negocio.ultimoDia);

  // Mover el foco al título de cada paso: quien navega con lector de pantalla sabe dónde está.
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, [paso]);

  const cargarHorarios = useCallback(async () => {
    if (paso !== 3 && paso !== "cambio") return;
    if (!enCambio && !servicioId) return;
    setHorarios(null);
    const url = enCambio ? `${base}/turno/${enlace}/horarios` : `${base}/horarios`;
    const r = await pedir<{ horarios: HorarioWeb[] }>(url, { ...(enCambio ? {} : { serviceId: servicioId }), ...(profConsulta ? { professionalId: profConsulta } : {}), from: desde, to: hasta });
    if (!r.ok) { setError(r.message); setHorarios([]); return; }
    setHorarios(r.data.horarios);
    setDia(actual => (actual && r.data.horarios.some(h => h.dia === actual) ? actual : r.data.horarios[0]?.dia ?? null));
  }, [paso, enCambio, servicioId, base, enlace, profConsulta, desde, hasta]);
  useEffect(() => { void cargarHorarios(); }, [cargarHorarios]);

  const delDia = (horarios ?? []).filter(h => h.dia === dia);
  const manana = delDia.filter(h => h.hora < "12:00"), tarde = delDia.filter(h => h.hora >= "12:00");
  const celular = normalizarCelular(tel);
  const fechaTexto = (utc: string) => `${fechaLarga(new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(utc)))}, ${horaDe(utc, zona)}`;
  const profElegidoNombre = profId === CUALQUIERA ? "El primero libre" : negocio.profesionales.find(p => p.id === profId)?.nombre ?? "";

  const listo = paso === 1 ? !!servicio : paso === 2 ? !!profId : paso === 3 || paso === "cambio" ? !!elegido : paso === 4 ? nombre.trim().length >= 2 && !!celular : false;

  function irA(p: Paso) { setError(null); setConfirmarCancelar(false); setPaso(p); }

  async function oferta(): Promise<string | null> {
    if (!elegido) return null;
    if (pendiente.current?.startUtc === elegido.startUtc) return pendiente.current.offerToken;
    const r = enCambio
      ? await pedir<{ offerToken: string }>(`${base}/turno/${enlace}/ofertas`, { visitante, ...(cambioProf ? { professionalId: cambioProf } : {}), startUtc: elegido.startUtc })
      : await pedir<{ offerToken: string }>(`${base}/ofertas`, { visitante, serviceId: servicioId, ...(profConsulta ? { professionalId: profConsulta } : {}), startUtc: elegido.startUtc });
    if (!r.ok) { ocupado(r.message); return null; }
    pendiente.current = { startUtc: elegido.startUtc, offerToken: r.data.offerToken, operationKey: crypto.randomUUID() };
    return r.data.offerToken;
  }
  function ocupado(mensaje: string) {
    pendiente.current = null;
    setElegido(null);
    setError(mensaje);
    if (paso === 4) setPaso(3); else void cargarHorarios();
  }
  const esOcupado = (code: string) => ["slot_taken", "offer_changed", "offer_expired", "offer_consumed", "invalid_offer"].includes(code);

  async function seguir() {
    if (!listo || enviando) return;
    setError(null);
    if (paso === 1 || paso === 2 || paso === 3) { setPaso((paso + 1) as Paso); return; }
    setEnviando(true);
    try {
      const offerToken = await oferta();
      if (!offerToken || !pendiente.current) return;
      if (paso === 4) {
        const r = await pedir<{ turno: TurnoWeb; enlace: string; avisado?: boolean }>(`${base}/reservas`, { visitante, offerToken, operationKey: pendiente.current.operationKey, name: nombre.trim(), phone: tel, ...(cliente ? { cliente: cliente.token } : {}) });
        if (!r.ok) { if (esOcupado(r.code)) ocupado(r.message); else setError(r.message); return; }
        pendiente.current = null;
        setTurno(r.data.turno); setEnlace(r.data.enlace); setCambiado(false); setAvisado(!!r.data.avisado);
        // La dirección pasa a ser la del turno: guardarla es guardar cómo volver.
        window.history.replaceState(null, "", `/reservar/${negocio.slug}/turno/${r.data.enlace}`);
        setPaso("listo");
      } else if (paso === "cambio" && turno) {
        const r = await pedir<{ turno: TurnoWeb }>(`${base}/turno/${enlace}/mover`, { visitante, offerToken, operationKey: pendiente.current.operationKey, expectedVersion: turno.version });
        if (!r.ok) { if (esOcupado(r.code)) ocupado(r.message); else setError(r.message); return; }
        pendiente.current = null;
        setTurno(r.data.turno); setCambiado(true); setPaso("listo");
      }
    } finally { setEnviando(false); }
  }

  async function cancelar() {
    if (!turno || enviando) return;
    setEnviando(true); setError(null);
    const r = await pedir<{ turno: TurnoWeb }>(`${base}/turno/${enlace}/cancelar`, { visitante, operationKey: crypto.randomUUID(), expectedVersion: turno.version });
    setEnviando(false);
    if (!r.ok) { setError(r.message); return; }
    setTurno(r.data.turno); setPaso("cancelado");
  }

  function atras() {
    if (paso === "cambio") { irA("turno"); setElegido(null); return; }
    if (paso === 2 || paso === 3 || paso === 4) irA((paso - 1) as Paso);
  }
  function otraReserva() {
    if (!cliente) { window.location.href = `/reservar/${negocio.slug}`; return; }
    // Llegó desde el chat: se queda reconocido (nombre y celular) y empieza de cero.
    window.history.replaceState(null, "", `/reservar/${negocio.slug}?c=${encodeURIComponent(cliente.token)}`);
    pendiente.current = null;
    setTurno(null); setEnlace(null); setAvisado(false); setCambiado(false);
    setServicioId(null); setProfId(null); setElegido(null); setDia(null); setDesde(negocio.hoy);
    irA(1);
  }

  /** Del aviso «Ya tenés un turno» a la página de ese turno. */
  function verTurno() {
    if (enlace) window.history.replaceState(null, "", `/reservar/${negocio.slug}/turno/${enlace}`);
    irA("turno");
  }

  // Volver al chat se ofrece siempre: arriba en todas las pantallas y como
  // botón en las que cierran algo (reservado, tu turno, cancelado).
  const volverWa = negocio.whatsapp ? (
    <a href={negocio.whatsapp} className={cn("flex h-12 w-full items-center justify-center rounded-xl bg-brand px-4 font-semibold text-brand-fg hover:bg-brand-hover", FOCO)}>Volver a WhatsApp</a>
  ) : null;

  const enPasos = typeof paso === "number" || paso === "cambio";
  const numeroPaso = typeof paso === "number" ? paso : 3;
  const resumen = [servicio ? `${servicio.nombre} · ${guaranies(servicio.precio)}` : null, profId && numeroPaso > 2 ? profElegidoNombre : null, elegido && numeroPaso > 3 ? fechaTexto(elegido.startUtc) : null].filter(Boolean).join(" · ");
  const textoBoton = paso === 4 ? "Confirmar reserva" : paso === "cambio" ? "Confirmar cambio" : "Continuar";
  const conWa = negocio.confirmaPorWhatsapp;

  // ---------- piezas ----------

  const opcion = (sel: boolean) => cn("opcion-reserva tarjeta-clic w-full rounded-xl border bg-background text-left transition-colors", sel ? "opcion-elegida border-2 border-brand" : "border-border hover:border-border-strong", FOCO);
  // El título de cada paso, con su palabra de acento («¿QUÉ TE *vas a hacer?*»).
  // En computadora, dentro de la tarjeta del paso, lleva el número delante.
  const tituloDe = (children: React.ReactNode, acento?: string) => (
    <div className="flex items-center gap-3">
      {enPasos && !enCambio && <span aria-hidden className="numero-paso hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-brand-fg lg:flex">{numeroPaso}</span>}
      <h2 ref={titulo} tabIndex={-1} className="titulo-paso font-display text-[22px] font-bold tracking-[-0.015em] outline-none lg:text-[20px] lg:font-semibold">
        {children}
        {acento && <> <em className="acento-titulo">{acento}</em></>}
      </h2>
    </div>
  );
  const fila = (k: string, v: string) => <div key={k} className="flex gap-4 py-2.5"><dt className="w-16 shrink-0 text-[14px] text-text-3">{k}</dt><dd className="min-w-0 flex-1 font-medium">{v}</dd></div>;
  const aviso = () => error ? <p role="alert" className="rounded-lg bg-danger-tint px-4 py-3 text-[14px] text-danger-text">{error}</p> : null;

  const pasoServicio = (
    <div className="space-y-3">
      {tituloDe("¿Qué te", "vas a hacer?")}
      <ul className="lista-escalonada space-y-2" aria-label="Servicios">
        {negocio.servicios.map(s => (
          <li key={s.id}>
            <button type="button" aria-pressed={servicioId === s.id} onClick={() => { setServicioId(s.id); setElegido(null); pendiente.current = null; if (profId && profId !== CUALQUIERA && !s.profesionales.includes(profId)) setProfId(null); }} className={cn(opcion(servicioId === s.id), "flex min-h-[64px] items-center gap-4 px-4 py-3")}>
              <span className="min-w-0 flex-1"><span className="nombre-opcion block font-semibold">{s.nombre}</span><span className="block text-[14px] text-text-2">{s.minutos} min</span></span>
              <span className="shrink-0 font-bold tabular-nums">{guaranies(s.precio)}</span>
            </button>
          </li>
        ))}
      </ul>
      {negocio.servicios.length === 0 && <p className="text-text-2">Todavía no hay servicios para reservar. Comunicate con el negocio.</p>}
    </div>
  );

  const pasoProfesional = (
    <div className="space-y-3">
      {tituloDe("¿Con", "quién?")}
      <ul className="lista-escalonada space-y-2" aria-label="Profesionales">
        {[{ id: CUALQUIERA, nombre: "El primero libre" }, ...profesionalesDelServicio].map(p => (
          <li key={p.id}>
            <button type="button" aria-pressed={profId === p.id} onClick={() => { setProfId(p.id); setElegido(null); pendiente.current = null; }} className={cn(opcion(profId === p.id), "flex min-h-[64px] items-center gap-4 px-4 py-3")}>
              <span aria-hidden className={cn("avatar-opcion flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold", p.id === CUALQUIERA ? "bg-brand-tint text-brand-text" : "bg-secondary text-text-2")}>{p.id === CUALQUIERA ? "·" : p.nombre.charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1"><span className="nombre-opcion block font-semibold">{p.nombre}</span>{p.id === CUALQUIERA && <span className="block text-[14px] text-text-2">Más horarios para elegir</span>}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  const botonHora = (h: HorarioWeb) => {
    const sel = elegido?.startUtc === h.startUtc;
    return (
      <button key={h.startUtc} type="button" aria-pressed={sel} onClick={() => { setElegido(h); setError(null); }} className={cn("boton-hora h-12 rounded-xl border text-[15px] font-semibold tabular-nums transition-colors", sel ? "hora-elegida border-brand bg-brand text-brand-fg" : "border-border bg-background hover:border-border-strong", FOCO)}>{h.hora}</button>
    );
  };

  const pasoCuando = (
    <div className="space-y-4">
      {enCambio ? tituloDe("Elegí otro", "día u hora") : tituloDe("¿Cuándo?")}
      {enCambio && turno && (
        <p className="text-[14px] text-text-2">
          {turno.servicio}{cambioProf ? ` con ${turno.profesional}` : " con el primero libre"}.{" "}
          {turno.profesionalId && negocio.profesionales.some(p => p.id === turno.profesionalId) && (
            <button type="button" onClick={() => { setCambioConCualquiera(v => !v); setElegido(null); pendiente.current = null; }} className={cn("font-medium text-foreground underline underline-offset-2", FOCO)}>{cambioConCualquiera ? `Volver a ${turno.profesional}` : "Ver horarios con cualquier profesional"}</button>
          )}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[15px] font-semibold">{mes(desde)}{mes(hasta) !== mes(desde) ? ` – ${mes(hasta)}` : ""}</p>
        <div className="flex gap-1">
          <button type="button" aria-label="Días anteriores" disabled={desde <= negocio.hoy} onClick={() => { setDesde(d => { const n = sumarDias(d, -7); return n < negocio.hoy ? negocio.hoy : n; }); setElegido(null); }} className={cn("flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-[18px] disabled:opacity-40", FOCO)}>‹</button>
          <button type="button" aria-label="Días siguientes" disabled={sumarDias(desde, 7) > negocio.ultimoDia} onClick={() => { setDesde(d => sumarDias(d, 7)); setElegido(null); }} className={cn("flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-[18px] disabled:opacity-40", FOCO)}>›</button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Días">
        {diasVentana.map(d => {
          const hay = (horarios ?? []).some(h => h.dia === d), sel = dia === d, cargando = horarios === null;
          // «Cerrado»: el local no atiende ese día. «Sin turnos disponibles»: abre, pero no queda lugar.
          const cerrado = negocio.cerrados.includes(d), lleno = !cargando && !hay && !cerrado;
          const estadoDia = cerrado ? "Cerrado" : lleno ? "Sin turnos disponibles" : d === negocio.hoy ? "Hoy" : "";
          return (
            <button key={d} type="button" disabled={cargando || !hay || cerrado} aria-pressed={sel} aria-label={`${fechaLarga(d)}${cerrado ? ", cerrado" : lleno ? ", sin turnos disponibles" : ""}`} onClick={() => { setDia(d); setElegido(null); }} className={cn("boton-dia flex min-h-[72px] flex-col items-center justify-center rounded-xl border py-1.5 transition-colors", sel ? "dia-elegido border-brand bg-brand text-brand-fg" : hay && !cerrado ? "border-border bg-background hover:border-border-strong" : cerrado ? "dia-sin-lugar border-dashed border-border-strong bg-subtle text-text-3" : "dia-sin-lugar border-border bg-subtle text-text-3", FOCO)}>
              <span className="text-[12px] capitalize">{diaSemana(d)}</span>
              <span className="numero-dia text-[18px] font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className={cn("text-center", lleno ? "px-1 text-[10px] leading-[1.1]" : "text-[11px]")}>{estadoDia}</span>
            </button>
          );
        })}
      </div>
      {horarios === null ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-busy="true" aria-label="Buscando horarios">{Array.from({ length: 8 }, (_, i) => <div key={i} className="esqueleto h-12 rounded-xl" />)}</div>
      ) : horarios.length === 0 ? (
        <p className="rounded-xl border border-border bg-background px-4 py-5 text-center text-text-2">No quedan horarios libres en estos días. Probá con los días siguientes{!enCambio && profId !== CUALQUIERA ? " o con «El primero libre»" : ""}.</p>
      ) : (
        <div className={cn("grid gap-4", manana.length > 0 && tarde.length > 0 && "lg:grid-cols-2")}>
          {manana.length > 0 && <section><h3 className="rotulo etiqueta mb-2">Mañana</h3><div className={cn("grid grid-cols-3 gap-2", !(tarde.length > 0) && "sm:grid-cols-4")}>{manana.map(botonHora)}</div></section>}
          {tarde.length > 0 && <section><h3 className="rotulo etiqueta mb-2">Tarde</h3><div className={cn("grid grid-cols-3 gap-2", !(manana.length > 0) && "sm:grid-cols-4")}>{tarde.map(botonHora)}</div></section>}
        </div>
      )}
      <p className="text-[13px] text-text-3">Solo mostramos los horarios libres. Se puede reservar hasta {plazoDias} días adelante.</p>
    </div>
  );

  const pasoDatos = (
    <div className="space-y-4">
      {tituloDe("Tus", "datos")}
      <div className="rounded-xl bg-secondary px-4 py-3 text-[14px]">
        <p className="font-semibold">{servicio?.nombre} · {servicio ? guaranies(servicio.precio) : ""}</p>
        {elegido && <p>{fechaTexto(elegido.startUtc)}</p>}
        <p className="text-text-2">Con {profElegidoNombre === "El primero libre" ? "el primero libre" : profElegidoNombre}</p>
      </div>
      <form onSubmit={e => { e.preventDefault(); void seguir(); }} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium">Nombre</span>
          <input value={nombre} onChange={e => setNombre(e.target.value)} autoComplete="name" maxLength={120} className={cn("h-12 w-full rounded-xl border border-border-strong bg-background px-4 text-[16px]", FOCO)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium">Celular (WhatsApp)</span>
          <span className="flex h-12 items-center overflow-hidden rounded-xl border border-border-strong bg-background focus-within:ring-2 focus-within:ring-ring">
            <span className="flex h-full items-center border-r border-border bg-subtle px-3 text-[15px] text-text-2">+595</span>
            <input value={tel} onChange={e => setTel(e.target.value)} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="981 123 456" maxLength={30} aria-describedby="ayuda-tel" className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none" />
          </span>
          <span id="ayuda-tel" className="mt-1.5 block text-[13px] text-text-3">{conWa ? "Antes del turno te escribimos a este número para que lo confirmes." : "Para que el negocio te pueda avisar si hay algún cambio. Si ya viniste, te reconocemos por este número."}</span>
        </label>
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </div>
  );

  const tarjetaTurno = turno && (
    <dl className="divide-y divide-border rounded-xl border border-border bg-background px-4">
      {fila("Cuándo", fechaTexto(turno.inicioUtc))}
      {fila("Qué", `${turno.servicio}${turno.precio ? ` · ${guaranies(turno.precio)}` : ""}`)}
      {turno.profesional && fila("Con", turno.profesional)}
    </dl>
  );

  const vistaListo = turno && (
    <div className="space-y-5">
      <div className="space-y-2">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-success-tint text-[22px] text-success-text">✓</span>
        {cambiado ? tituloDe("Turno", "cambiado") : nombre ? tituloDe("¡Listo,", `${primerNombre(nombre)}!`) : tituloDe("¡Listo!")}
        <p className="text-text-2">{cambiado ? "Tu turno quedó en el horario nuevo." : "Tu turno quedó reservado."}{avisado ? " Te mandamos el detalle por WhatsApp." : conWa ? " Antes del turno te pedimos por WhatsApp que lo confirmes." : ""}</p>
      </div>
      {tarjetaTurno}
      {volverWa}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={() => archivoCalendario(turno, negocio.nombre)} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl border border-border-strong bg-background px-4 font-semibold", FOCO)}>Agregar a mi calendario</button>
        <button type="button" onClick={() => irA("turno")} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl border border-border-strong bg-background px-4 font-semibold", FOCO)}>Cambiar o cancelar</button>
      </div>
      <p className="text-[14px] text-text-2">{conWa ? "Guardá esta página: desde acá, o desde el WhatsApp que te mandamos antes del turno, podés cambiar o cancelar hasta 2 horas antes." : "Guardá esta página: desde acá podés cambiar o cancelar hasta 2 horas antes."}</p>
      <button type="button" onClick={otraReserva} className={cn("text-[15px] font-medium underline underline-offset-2", FOCO)}>Reservar otro turno</button>
    </div>
  );

  const pasado = turno && turno.estado !== "agendada" && turno.estado !== "cancelada";
  const vistaTurno = turno && (
    <div className="space-y-5">
      {tituloDe("Tu", "turno")}
      {pasado && <p className="rounded-lg bg-secondary px-4 py-3 text-[14px] text-text-2">Este turno ya pasó.</p>}
      {tarjetaTurno}
      {!pasado && (turno.puedeGestionar ? (
        confirmarCancelar ? (
          <div className="space-y-3 rounded-xl border border-border bg-background p-4">
            <p className="font-semibold">¿Cancelar tu turno del {fechaTexto(turno.inicioUtc)}?</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" disabled={enviando} onClick={() => void cancelar()} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl bg-destructive px-4 font-semibold text-destructive-foreground disabled:opacity-60", FOCO)}>{enviando ? "Cancelando…" : "Sí, cancelar"}</button>
              <button type="button" disabled={enviando} onClick={() => setConfirmarCancelar(false)} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl border border-border-strong bg-background px-4 font-semibold", FOCO)}>No, mantener</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => { setDesde(negocio.hoy); setElegido(null); setCambioConCualquiera(false); pendiente.current = null; irA("cambio"); }} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl bg-brand px-4 font-semibold text-brand-fg hover:bg-brand-hover", FOCO)}>Cambiar día u hora</button>
            <button type="button" onClick={() => setConfirmarCancelar(true)} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl border border-border-strong bg-background px-4 font-semibold text-danger-text", FOCO)}>Cancelar turno</button>
          </div>
        )
      ) : (
        <p className="rounded-lg bg-secondary px-4 py-3 text-[14px]">{conWa ? "Faltan menos de 2 horas: escribinos por WhatsApp." : "Faltan menos de 2 horas: comunicate directamente con el negocio."}</p>
      ))}
      {aviso()}
      {volverWa}
      {!pasado && <p className="text-[13px] text-text-3">Se puede cambiar o cancelar hasta {MINUTOS_LIMITE_GESTION / 60} horas antes del turno, siempre que el horario nuevo esté libre.</p>}
      <button type="button" onClick={otraReserva} className={cn("text-[15px] font-medium underline underline-offset-2", FOCO)}>Reservar otro turno</button>
    </div>
  );

  const vistaYaTenes = turno && (
    <div className="space-y-5">
      {tituloDe(nombre ? "Ya tenés un turno," : "Ya tenés un", nombre ? primerNombre(nombre) : "turno")}
      <p className="text-text-2">Este es tu próximo turno. Podés verlo o cambiarlo, o reservar otro.</p>
      {tarjetaTurno}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={verTurno} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl bg-brand px-4 font-semibold text-brand-fg hover:bg-brand-hover", FOCO)}>Ver o cambiar mi turno</button>
        <button type="button" onClick={otraReserva} className={cn("h-12 w-full sm:w-auto sm:flex-1 rounded-xl border border-border-strong bg-background px-4 font-semibold", FOCO)}>Reservar otro turno</button>
      </div>
      {volverWa}
    </div>
  );

  const vistaCancelado = turno && (
    <div className="space-y-4">
      {tituloDe("Turno", "cancelado")}
      <p className="text-text-2">Liberamos el horario del {fechaTexto(turno.inicioUtc)}.</p>
      {volverWa}
      <button type="button" onClick={otraReserva} className={cn("h-12 w-full rounded-xl border border-border-strong bg-background px-6 font-semibold sm:w-auto", FOCO)}>Reservar otro turno</button>
    </div>
  );

  const contenido = paso === 1 ? pasoServicio : paso === 2 ? pasoProfesional : paso === 3 || paso === "cambio" ? pasoCuando : paso === 4 ? pasoDatos : paso === "listo" ? vistaListo : paso === "turno" ? vistaTurno : paso === "yaTenes" ? vistaYaTenes : vistaCancelado;

  // Computadora: los pasos hechos, plegados.
  const plegados = typeof paso === "number" ? [
    { n: 1, rotulo: "Servicio", valor: servicio ? `${servicio.nombre} · ${servicio.minutos} min · ${guaranies(servicio.precio)}` : "" },
    { n: 2, rotulo: "Profesional", valor: profElegidoNombre },
    { n: 3, rotulo: "Cuándo", valor: elegido ? fechaTexto(elegido.startUtc) : "" },
  ].filter(p => p.n < paso) : [];
  // Computadora: los que faltan, apagados debajo del paso actual.
  const pendientes = typeof paso === "number" ? [{ n: 2, rotulo: "¿Con quién?" }, { n: 3, rotulo: "¿Cuándo?" }, { n: 4, rotulo: "Tus datos" }].filter(p => p.n > paso) : [];

  const boton = (clase?: string) => (
    <button type="button" onClick={() => void seguir()} disabled={!listo || enviando} className={cn("boton-reserva h-12 w-full rounded-xl px-4 text-[16px] font-semibold transition-colors", listo ? "boton-primario bg-brand text-brand-fg hover:bg-brand-hover" : "bg-secondary text-text-3", FOCO, clase)}>{enviando ? "Un momento…" : textoBoton}{!enviando && textoBoton === "Continuar" && <span aria-hidden> →</span>}</button>
  );

  const infoLocal = [negocio.direccion, negocio.ciudad, negocio.horario].filter(Boolean).join(" · ");
  const ultimaPalabra = negocio.nombre.trim().split(/\s+/).pop() ?? negocio.nombre;
  const fila2 = (k: string, v: string) => <div key={k}><dt className="etiqueta-resumen">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>;

  return (
    <div className="reservar min-h-dvh bg-subtle text-foreground">
      <PantallaCarga lugar="reservas" branding={{ name: negocio.nombre, ...negocio.marca }} subtitulo={negocio.subtitulo?.toLowerCase()} />
      <header className="reservar-cabecera relative z-10 border-b border-border bg-background">
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-3.5 lg:px-[60px] lg:py-5">
          <span aria-hidden className="inicial-negocio flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint font-display text-[18px] font-bold text-brand-text">{negocio.nombre.charAt(0).toUpperCase()}</span>
          <div className="flex min-w-0 items-center gap-3">
            <p className="nombre-negocio-reserva truncate font-display text-[18px] font-bold lg:text-[20px]">{negocio.nombre}</p>
            {negocio.subtitulo && <span className="subtitulo-club shrink-0 border-l border-border-strong pl-2 text-[9px] font-medium uppercase leading-[1.15] tracking-[0.06em] text-text-2">{negocio.subtitulo.split(" ").map((w, k) => <span key={k} className="block">{w}</span>)}</span>}
            {infoLocal && <p className="ml-6 hidden truncate text-[13px] text-text-2 lg:block">{infoLocal}</p>}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {negocio.mapsUrl && <a href={negocio.mapsUrl} target="_blank" rel="noopener noreferrer" className={cn("enlace flex h-11 items-center px-2 text-[14px] font-medium underline underline-offset-4", FOCO)}>Cómo llegar</a>}
            {negocio.whatsapp && (
              <a href={negocio.whatsapp} aria-label="Volver a WhatsApp" className={cn("boton-secundario flex h-11 shrink-0 items-center rounded-full border border-border-strong px-4 text-[14px] font-semibold hover:bg-secondary", FOCO)}>
                <span className="sm:hidden">WhatsApp</span>
                <span className="hidden sm:inline">Volver a WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Celular, primer paso: la portada corta con el nombre grande detrás de la foto. */}
      {paso === 1 && (
        <div aria-hidden className="portada-escena portada-reservas relative h-[150px] overflow-hidden lg:hidden">
          <p className="portada-nombre portada-nombre-reservas absolute inset-x-0 top-3 text-center">{ultimaPalabra}</p>
          {negocio.portada && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={negocio.portada} alt="" className="portada-foto portada-foto-ingreso portada-foto-reservas absolute bottom-0 left-1/2 h-[85%] w-[52%] -translate-x-1/2 object-cover" />
          )}
        </div>
      )}

      <main className={cn("reservar-fondo mx-auto max-w-[1240px] px-4 pt-5 lg:flex lg:items-start lg:gap-7 lg:px-[60px] lg:pb-12 lg:pt-8", enPasos ? "pb-44" : "pb-12")}>
        <div className="min-w-0 flex-1 space-y-3 lg:max-w-[850px]">
          {enPasos && (
            <Titulo acento={enCambio ? "tu turno" : "tu turno"} className="mb-5 hidden lg:block">
              {enCambio ? "Cambiá" : "Reservá"}
            </Titulo>
          )}
          {enPasos && (
            <div className="space-y-2 lg:hidden">
              {!enCambio && <div className="progreso-reserva flex gap-1.5" aria-hidden>{[1, 2, 3, 4].map(n => <span key={n} className={cn("progreso-segmento h-1 flex-1 rounded-full bg-border", n <= numeroPaso && "progreso-lleno")}><span className="bg-brand" /></span>)}</div>}
              <div className="flex items-center gap-2">
                {(numeroPaso > 1 || enCambio) && <button type="button" onClick={atras} className={cn("-ml-2 flex h-11 items-center rounded-full px-2 text-[15px] font-medium text-text-2", FOCO)}>‹ Atrás</button>}
                <p className="etiqueta etiqueta-acento text-[13px] text-text-2" aria-live="polite">{enCambio ? "Cambiando tu turno" : `Paso ${numeroPaso} de 4`}</p>
              </div>
            </div>
          )}

          {plegados.map(p => (
            <div key={p.n} className="paso-plegado hidden items-center gap-4 rounded-2xl border border-border bg-background px-5 py-3 lg:flex">
              <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[13px] text-brand-fg"><svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg></span>
              <div className="min-w-0 flex-1"><p className="text-[12px] text-text-2">{p.rotulo}</p><p className="truncate font-semibold">{p.valor}</p></div>
              <button type="button" onClick={() => irA(p.n as Paso)} className={cn("enlace-cambiar h-11 rounded-full px-3 text-[14px] font-semibold text-brand-text hover:underline", FOCO)}>Cambiar</button>
            </div>
          ))}

          <div className={cn(enPasos && "paso-actual lg:rounded-2xl lg:border-2 lg:border-brand lg:bg-background lg:p-6")}>
            {enPasos && <div key={String(paso)} className={cn("space-y-4", direccion && `paso-${direccion}`)}>{contenido}{aviso()}</div>}
            {!enPasos && <div key={String(paso)} className={cn("mx-auto max-w-[560px] rounded-2xl border border-border bg-background p-5 lg:p-6", direccion && "entrada-seccion")}>{contenido}</div>}
          </div>

          {pendientes.map(p => (
            <div key={p.n} className="paso-pendiente hidden items-center gap-4 rounded-2xl border border-border bg-background px-5 py-4 text-text-2 lg:flex">
              <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-strong text-[13px]">{p.n}</span>
              <p>{p.rotulo}</p>
            </div>
          ))}
        </div>

        {enPasos && (
          <aside className="resumen-reserva sticky top-6 hidden w-[352px] shrink-0 space-y-4 rounded-2xl border border-border bg-background p-5 lg:block" aria-label="Resumen">
            <Titulo nivel={2} acento={enCambio ? "cambio" : "turno"}>Tu</Titulo>
            <dl className="space-y-3 text-[15px]">
              {fila2("Qué", enCambio ? turno?.servicio ?? "" : servicio ? `${servicio.nombre} · ${servicio.minutos} min` : "—")}
              {fila2("Con", enCambio ? (cambioProf ? turno?.profesional ?? "" : "El primero libre") : profElegidoNombre || "—")}
              {fila2("Cuándo", elegido ? fechaTexto(elegido.startUtc) : "—")}
            </dl>
            {!enCambio && servicio && (
              <div className="flex items-baseline justify-between gap-3 border-t border-border pt-4">
                <span className="text-text-2">Total</span>
                <span className="total-reserva font-display text-[22px] font-bold tabular-nums">{guaranies(servicio.precio)}</span>
              </div>
            )}
            <p className="text-[13px] text-text-3">Se paga en el local.</p>
            {boton()}
          </aside>
        )}
      </main>

      {enPasos && (
        <div className="barra-reserva fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 lg:hidden">
          {(resumen || servicio) && numeroPaso < 4 && (
            <div className="mb-2.5 flex items-baseline justify-between gap-3 text-[13px]">
              <p className="min-w-0 truncate text-text-2">{servicio ? `${servicio.nombre} · ${servicio.minutos} min` : resumen}</p>
              {servicio && !enCambio && <p className="shrink-0 font-bold tabular-nums">{guaranies(servicio.precio)}</p>}
            </div>
          )}
          {boton()}
        </div>
      )}
    </div>
  );
}
