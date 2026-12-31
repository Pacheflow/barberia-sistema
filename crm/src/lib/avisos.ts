/**
 * Avisos flotantes (toasts): la confirmación corta de algo que ya pasó
 * («Turno reservado», «Marca guardada»). Un almacén mínimo, sin librerías:
 * cualquier componente llama `avisar(...)` y `<AvisosFlotantes />` (montado
 * una vez en el panel) los dibuja. Los errores que hay que corregir NO van
 * acá: se quedan junto al formulario que los causó.
 */
export type TipoAviso = "exito" | "info" | "error";
export type Aviso = {
  id: number;
  texto: string;
  tipo: TipoAviso;
  /** Una acción opcional («Ver turno», «Deshacer»). */
  accion?: { etiqueta: string; alHacer: () => void };
  saliendo?: boolean;
};

const MAXIMO = 3;
const DURACION: Record<TipoAviso, number> = { exito: 4000, info: 5000, error: 7000 };
const SALIDA_MS = 200;

let avisos: Aviso[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const temporizadores = new Map<number, ReturnType<typeof setTimeout>>();

function emitir() {
  for (const o of oyentes) o();
}

export function suscribirAvisos(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
export const leerAvisos = (): Aviso[] => avisos;
const SIN_AVISOS: Aviso[] = [];
export const leerAvisosServidor = (): Aviso[] => SIN_AVISOS;

/** Lo saca con su fundido de salida. */
export function cerrarAviso(id: number) {
  const t = temporizadores.get(id);
  if (t) clearTimeout(t);
  temporizadores.delete(id);
  if (!avisos.some((a) => a.id === id && !a.saliendo)) return;
  avisos = avisos.map((a) => (a.id === id ? { ...a, saliendo: true } : a));
  emitir();
  setTimeout(() => {
    avisos = avisos.filter((a) => a.id !== id);
    emitir();
  }, SALIDA_MS);
}

/** Pausa y reanuda el cierre solo (al pasar el mouse o enfocar el aviso). */
export function pausarAviso(id: number) {
  const t = temporizadores.get(id);
  if (t) clearTimeout(t);
  temporizadores.delete(id);
}
export function reanudarAviso(id: number) {
  const a = avisos.find((x) => x.id === id);
  if (!a || a.saliendo || temporizadores.has(id)) return;
  temporizadores.set(id, setTimeout(() => cerrarAviso(id), DURACION[a.tipo]));
}

export function avisar(texto: string, opciones: { tipo?: TipoAviso; accion?: Aviso["accion"] } = {}): number {
  const tipo = opciones.tipo ?? "exito";
  // El mismo texto repetido (doble clic, reintento) no se apila: se renueva.
  const igual = avisos.find((a) => a.texto === texto && a.tipo === tipo && !a.saliendo);
  if (igual) {
    pausarAviso(igual.id);
    reanudarAviso(igual.id);
    return igual.id;
  }
  const id = siguiente++;
  avisos = [...avisos, { id, texto, tipo, accion: opciones.accion }];
  // Más de 3: el más viejo se va.
  const visibles = avisos.filter((a) => !a.saliendo);
  if (visibles.length > MAXIMO) cerrarAviso(visibles[0]!.id);
  emitir();
  reanudarAviso(id);
  return id;
}
avisar.error = (texto: string) => avisar(texto, { tipo: "error" });
avisar.info = (texto: string) => avisar(texto, { tipo: "info" });

/** Solo para las pruebas. */
export function _reiniciarAvisos() {
  for (const t of temporizadores.values()) clearTimeout(t);
  temporizadores.clear();
  avisos = [];
  siguiente = 1;
  emitir();
}
