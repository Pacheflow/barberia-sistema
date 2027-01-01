"use client";

import { useEffect, useRef } from "react";
import { esperaReintento } from "@/lib/avisos-sistema";
import { registrarConexion } from "./estado-conexion";

export type EventHandlers = {
  onMessageNew?: (data: { conversationId: string; message: unknown }) => void;
  onMessageStatus?: (data: {
    conversationId: string;
    messageId: string;
    status: string;
    /** Motivo, presente solo cuando status = "failed". */
    error?: string | null;
  }) => void;
  /** 044 — El adjunto de un mensaje terminó de descargarse (o falló). */
  onMessageMedia?: (data: {
    conversationId: string;
    messageId: string;
    media: unknown;
  }) => void;
  onConversationUpdated?: (data: { conversation: unknown }) => void;
  /** 026 */
  onConversationDeleted?: (data: {
    conversationId: string;
    contactId: string;
    contactDeleted: boolean;
  }) => void;
  onLabRun?: (data: {
    runId: string;
    status: string;
    progress: { done: number; total: number };
    score?: number | null;
  }) => void;
  /** 050 — Una nota interna nueva o borrada en una conversación. */
  onNoteNew?: (data: { conversationId: string; note: unknown }) => void;
  onNoteDeleted?: (data: { conversationId: string; noteId: string }) => void;
  /** 015 — Algo cambió en la agenda (también cuando agenda la IA). */
  onBookingUpdated?: (data: { bookingId: string }) => void;
  /** Parte 6 — Se cargó un gasto o se cerró la caja. */
  onFinanzasUpdated?: () => void;
  /** Se llama tras RECONECTAR (no en la conexión inicial): catch-up con refetch. */
  onReconnect?: () => void;
};

type Suscriptor = { current: EventHandlers };

/**
 * Parte 2 — UNA conexión SSE por pestaña, compartida por todos los
 * `useEvents` (el menú y la pantalla). Antes cada uno abría la suya: dos
 * conexiones por pestaña y la de la pantalla se cerraba y reabría en cada
 * cambio de página. Ahora se abre con el primer suscriptor y se cierra unos
 * segundos después de que se va el último (un cambio de pantalla no la corta).
 */
const suscriptores = new Set<Suscriptor>();
let canal: { cerrar: () => void } | null = null;
let cierrePendiente: ReturnType<typeof setTimeout> | null = null;
const GRACIA_CIERRE_MS = 5_000;

/** Reparte un evento a todos los suscriptores vivos. */
function repartir(f: (h: EventHandlers) => void) {
  for (const s of [...suscriptores]) {
    try {
      f(s.current);
    } catch {
      // un consumidor roto no corta a los demás
    }
  }
}

/**
 * Suscripción SSE de la bandeja (contrato sse.md). El servidor no garantiza
 * replay, así que al reconectar el consumidor debe refetch con `since=`
 * (onReconnect).
 *
 * 056 · D6 — `EventSource` reintenta solo mientras la conexión se corta, pero
 * se rinde para siempre si el servidor responde con error (401, 502…). Aquí se
 * vuelve a abrir con espera creciente, y en el momento al volver la red o la
 * página al frente. El estado se reporta a la banda «sin conexión» (D5).
 */
function abrirCanal(): { cerrar: () => void } {
  let source: EventSource | null = null;
  let hadError = false;
  let intento = 0;
  let espera: ReturnType<typeof setTimeout> | null = null;
  let cerrado = false;

  const listen = <T,>(es: EventSource, type: string, handler: (data: T) => void) => {
    es.addEventListener(type, (ev) => {
      let data: T;
      try {
        data = JSON.parse((ev as MessageEvent).data) as T;
      } catch {
        return; // evento malformado: ignorar
      }
      handler(data);
    });
  };

  const conectar = () => {
    if (cerrado) return;
    if (espera) clearTimeout(espera);
    espera = null;
    source?.close();
    const es = new EventSource("/api/events");
    source = es;

    listen(es, "message.new", (d) => repartir((h) => h.onMessageNew?.(d as never)));
    listen(es, "message.status", (d) => repartir((h) => h.onMessageStatus?.(d as never)));
    listen(es, "message.media", (d) => repartir((h) => h.onMessageMedia?.(d as never)));
    listen(es, "note.new", (d) => repartir((h) => h.onNoteNew?.(d as never)));
    listen(es, "note.deleted", (d) => repartir((h) => h.onNoteDeleted?.(d as never)));
    listen(es, "conversation.updated", (d) => repartir((h) => h.onConversationUpdated?.(d as never)));
    listen(es, "conversation.deleted", (d) => repartir((h) => h.onConversationDeleted?.(d as never)));
    listen(es, "lab.run", (d) => repartir((h) => h.onLabRun?.(d as never)));
    listen(es, "booking.updated", (d) => repartir((h) => h.onBookingUpdated?.(d as never)));
    listen(es, "finanzas.updated", () => repartir((h) => h.onFinanzasUpdated?.()));

    es.onerror = () => {
      if (es !== source) return;
      hadError = true;
      estado.caida();
      // CLOSED: el navegador ya no va a reintentar. Se reabre con espera.
      if (es.readyState === EventSource.CLOSED && !espera) {
        espera = setTimeout(conectar, esperaReintento(intento++));
      }
    };
    es.onopen = () => {
      if (es !== source) return;
      intento = 0;
      estado.abierta();
      if (hadError) {
        hadError = false;
        repartir((h) => h.onReconnect?.());
      }
    };
  };

  // Reabrir ya, si no está abierta (la red volvió, la página volvió al
  // frente, o el operador pidió «Reintentar ahora»).
  const reabrirSiHaceFalta = () => {
    if (source?.readyState === EventSource.OPEN) {
      // La conexión sobrevivió al corte, pero lo que llegó mientras tanto
      // pudo no releerse (las peticiones fallaron sin red): puesta al día.
      if (hadError) {
        hadError = false;
        estado.abierta();
        repartir((h) => h.onReconnect?.());
      }
      return;
    }
    hadError = true;
    intento = 0;
    conectar();
  };
  const alVolverAlFrente = () => {
    if (document.visibilityState === "visible") reabrirSiHaceFalta();
  };
  const sinRed = () => {
    hadError = true;
    estado.caida();
  };

  const estado = registrarConexion(reabrirSiHaceFalta);
  conectar();
  window.addEventListener("online", reabrirSiHaceFalta);
  window.addEventListener("offline", sinRed);
  document.addEventListener("visibilitychange", alVolverAlFrente);

  return {
    cerrar: () => {
      cerrado = true;
      if (espera) clearTimeout(espera);
      source?.close();
      estado.quitar();
      window.removeEventListener("online", reabrirSiHaceFalta);
      window.removeEventListener("offline", sinRed);
      document.removeEventListener("visibilitychange", alVolverAlFrente);
    },
  };
}

export function useEvents(handlers: EventHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const yo: Suscriptor = handlersRef;
    suscriptores.add(yo);
    if (cierrePendiente) {
      clearTimeout(cierrePendiente);
      cierrePendiente = null;
    }
    canal ??= abrirCanal();
    return () => {
      suscriptores.delete(yo);
      if (suscriptores.size > 0 || cierrePendiente) return;
      cierrePendiente = setTimeout(() => {
        cierrePendiente = null;
        if (suscriptores.size === 0) {
          canal?.cerrar();
          canal = null;
        }
      }, GRACIA_CIERRE_MS);
    };
  }, []);
}
