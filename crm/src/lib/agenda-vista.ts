/**
 * Piedra — Lo que la agenda MUESTRA, sin React y sin servidor: el estado de un
 * turno en palabras, su origen, las fechas en español, los montos en
 * guaraníes, la jornada de un profesional y los huecos libres. Puro: lo usan
 * la agenda, la reserva y el inicio, y lo prueban las pruebas unitarias.
 *
 * Ninguna regla de negocio vive aquí: la disponibilidad real la decide el
 * servidor (`/availability`). Los huecos de esta vista son solo para leer la
 * agenda de un vistazo.
 */
import type { HorariosDto, Tramo } from "@/lib/barberia-horarios";

export const ZONA = "America/Asuncion";

/** Lo mínimo de un turno que la vista necesita. */
export type TurnoVista = {
  kind: string;
  status: string;
  scheduledAt: string;
  endsAtUtc: string | null;
  occupiedUntilUtc?: string | null;
  attendanceConfirmedAt?: string | null;
  actualStartedAt?: string | null;
  actualEndedAt?: string | null;
  entryKind?: string | null;
  creationChannel?: string | null;
  /** Parte 5 — Salió el pedido de confirmación por WhatsApp y no contestó (todavía). */
  esperandoRespuesta?: boolean;
};

export type Estado = "confirmada" | "esperando" | "sin_confirmar" | "en_curso" | "realizada" | "cancelada" | "ausencia" | "bloqueo";

/**
 * El estado que se ve. «Asistencia confirmada» = el cliente avisó que viene;
 * «Reservado» = agendado, sin esa confirmación todavía; «Esperando respuesta» = se le pidió la confirmación
 * por WhatsApp y todavía puede contestar; «En curso» = iniciada y sin terminar.
 */
export function estadoDe(b: TurnoVista): Estado {
  // Un bloqueo retirado se lee «Cancelada», no «Bloqueo».
  if (b.status === "cancelada") return "cancelada";
  if (b.kind === "block") return "bloqueo";
  if (b.status === "no_show") return "ausencia";
  if (b.status === "realizada") return "realizada";
  if (b.actualStartedAt && !b.actualEndedAt) return "en_curso";
  if (b.attendanceConfirmedAt) return "confirmada";
  return b.esperandoRespuesta ? "esperando" : "sin_confirmar";
}

/** Siempre con palabra, nunca solo color. */
export const ETIQUETA_ESTADO: Record<Estado, string> = {
  // «Reservado» y no «Sin confirmar»: el turno ya está tomado; lo que falta
  // es que el cliente avise que viene (la confirmación de asistencia).
  confirmada: "Asistencia confirmada",
  esperando: "Esperando respuesta",
  sin_confirmar: "Reservado",
  en_curso: "En curso",
  realizada: "Realizada",
  cancelada: "Cancelada",
  ausencia: "Ausencia",
  bloqueo: "Bloqueo",
};

/** En las tarjetas angostas de la grilla: lo mismo, más corto. */
export const ETIQUETA_CORTA: Record<Estado, string> = { ...ETIQUETA_ESTADO, confirmada: "Confirmada" };

/** Clases de cada estado (tokens del tema; el acento es el del negocio). */
export const ESTILO_ESTADO: Record<Estado, { chip: string; barra: string; tarjeta: string; texto: string }> = {
  confirmada: { chip: "bg-success-tint text-success-text", barra: "bg-brand", tarjeta: "border-border bg-background", texto: "text-foreground" },
  esperando: { chip: "bg-brand-tint text-brand-text", barra: "bg-brand-soft", tarjeta: "border-dashed border-border-strong bg-background", texto: "text-foreground" },
  sin_confirmar: { chip: "bg-warning-tint text-warning-text", barra: "bg-warning", tarjeta: "border-dashed border-warning-soft bg-background", texto: "text-foreground" },
  en_curso: { chip: "chip-en-curso bg-background text-brand-text", barra: "bg-brand", tarjeta: "tarjeta-en-curso border-transparent bg-brand-tint", texto: "text-foreground" },
  realizada: { chip: "bg-secondary text-text-2", barra: "bg-border-strong", tarjeta: "border-border bg-subtle", texto: "text-foreground" },
  cancelada: { chip: "bg-danger-tint text-danger-text", barra: "bg-danger-soft", tarjeta: "border-border bg-background", texto: "text-text-3 line-through" },
  ausencia: { chip: "bg-secondary text-text-2", barra: "bg-border-strong", tarjeta: "border-border bg-subtle", texto: "text-text-2" },
  bloqueo: { chip: "bg-secondary text-text-2", barra: "bg-border-strong", tarjeta: "booking-hatch border-transparent", texto: "text-text-2" },
};

/** De dónde vino, corto («· WhatsApp», «· Sin turno»); manual no se anota. */
export function origenCorto(b: TurnoVista): string | null {
  if (b.entryKind === "walk_in") return "Sin turno";
  if (b.creationChannel === "whatsapp_ai" || b.creationChannel === "whatsapp_human") return "WhatsApp";
  if (b.creationChannel === "web") return "Página";
  return null;
}

/** De dónde vino, como frase del panel. Nada de «Legado». */
export function origenLargo(b: TurnoVista): string | null {
  if (b.entryKind === "walk_in") return "Atención sin turno";
  if (b.creationChannel === "whatsapp_ai" || b.creationChannel === "whatsapp_human") return "Reservó por WhatsApp";
  if (b.creationChannel === "web") return "Reservó por la página";
  if (b.creationChannel === "panel_manual") return "Reserva manual";
  return null;
}

// ---------- fechas, horas y montos ----------

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const mediodia = (dia: string) => new Date(dia + "T12:00:00Z");

/** «Viernes 18 de diciembre». */
export function fechaLarga(dia: string): string {
  const f = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(mediodia(dia));
  return mayuscula(f.replace(",", ""));
}
/** «Viernes 18». */
export function fechaCorta(dia: string): string {
  const f = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "long", day: "numeric" }).format(mediodia(dia));
  return mayuscula(f.replace(",", ""));
}
/** Inicial del día de la semana («L», «M»…) y número. */
export function inicialDia(dia: string): { inicial: string; numero: number } {
  const nombre = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "narrow" }).format(mediodia(dia));
  return { inicial: nombre.toUpperCase(), numero: mediodia(dia).getUTCDate() };
}
/** «10:30» en la hora del negocio. */
export function hora(utc: string, zona = ZONA): string {
  return new Intl.DateTimeFormat("es-PY", { timeZone: zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(utc));
}
/** «10:30 – 11:15». */
export function rangoHoras(inicio: string, fin: string | null, zona = ZONA): string {
  return fin ? `${hora(inicio, zona)} – ${hora(fin, zona)}` : hora(inicio, zona);
}
/** «Gs. 70.000». */
export function guaranies(v: string | number | bigint | null | undefined): string {
  if (v === null || v === undefined || v === "") return "Sin precio";
  return "Gs. " + new Intl.NumberFormat("es-PY").format(BigInt(v));
}
/** El día local (AAAA-MM-DD) de un instante. */
export function diaDe(d: Date | string, zona = ZONA): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}
/** Minutos desde la medianoche local de `dia` (puede pasar de 1440). */
export function minutoLocal(utc: string | Date, dia: string, zona = ZONA): number {
  const d = new Date(utc);
  const partes = new Intl.DateTimeFormat("en-GB", { timeZone: zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).split(":");
  const dias = Math.round((Date.parse(diaDe(d, zona)) - Date.parse(dia)) / 86400000);
  return dias * 1440 + Number(partes[0]) * 60 + Number(partes[1]);
}
/** «09:00» desde minutos. */
export function etiquetaMinuto(m: number): string {
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export function sumarDias(dia: string, n: number): string {
  return new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
}
/** Lunes a domingo de la semana de `dia`. */
export function semanaDe(dia: string): string[] {
  const wd = mediodia(dia).getUTCDay();
  const lunes = sumarDias(dia, wd === 0 ? -6 : 1 - wd);
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

// ---------- jornada y huecos ----------

/**
 * Los tramos en que atiende un profesional un día (copia de la regla del
 * servidor, `jornada` en server/barberia/disponibilidad.ts, para dibujar).
 * `professionalId = null` da el horario del local.
 */
export function jornadaDe(h: Pick<HorariosDto, "shop" | "professionals" | "exceptions">, professionalId: string | null, dia: string): Tramo[] {
  const wd = mediodia(dia).getUTCDay();
  const ex = h.exceptions.find((e) => e.professionalId === null && e.day === dia);
  const local = ex ? ex.intervals : h.shop[wd] ?? [];
  if (professionalId === null) return local;
  const p = h.professionals.find((x) => x.id === professionalId);
  if (!p) return [];
  const own = h.exceptions.find((e) => e.professionalId === professionalId && e.day === dia);
  const propios = own ? own.intervals : p.hoursMode === "inherit" ? local : p.weekly[wd] ?? [];
  const cruce = local
    .flatMap((a) => propios.map((b) => ({ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) })))
    .filter((t) => t.start < t.end)
    .sort((a, b) => a.start - b.start);
  const unidos: Tramo[] = [];
  for (const t of cruce) {
    const prev = unidos.at(-1);
    if (prev && t.start <= prev.end) prev.end = Math.max(prev.end, t.end);
    else unidos.push({ ...t });
  }
  return unidos;
}

/** ¿El local cierra ese día? */
export function diaCerrado(h: Pick<HorariosDto, "shop" | "professionals" | "exceptions">, dia: string): boolean {
  return jornadaDe(h, null, dia).length === 0;
}

/** Huecos ≥ `minimo` minutos dentro de los tramos, sin lo ocupado, desde `desde`. */
export function huecos(tramos: Tramo[], ocupado: Tramo[], desde = 0, minimo = 30): Tramo[] {
  const libres: Tramo[] = [];
  const ocup = [...ocupado].sort((a, b) => a.start - b.start);
  for (const t of tramos) {
    let cursor = Math.max(t.start, desde);
    for (const o of ocup) {
      if (o.end <= cursor || o.start >= t.end) continue;
      if (o.start - cursor >= minimo) libres.push({ start: cursor, end: Math.min(o.start, t.end) });
      cursor = Math.max(cursor, o.end);
    }
    if (t.end - cursor >= minimo) libres.push({ start: cursor, end: t.end });
  }
  return libres;
}

/** Lo que ocupa un turno vivo en la agenda (los cancelados liberan su lugar). */
export function ocupa(b: TurnoVista): boolean {
  return b.status !== "cancelada" && b.status !== "no_show";
}
