/**
 * Brasa · Fase 5 — Cambio de sección: Next vuelve a montar la plantilla en
 * cada navegación, así que el contenido nuevo entra con fundido y 8 px hacia
 * arriba (`.entrada-seccion`, solo transform y opacity). Ocupa todo el alto
 * para no cambiar cómo cada pantalla maneja su propio scroll.
 */
export default function SeccionTemplate({ children }: { children: React.ReactNode }) {
  return <div className="entrada-seccion h-full min-h-0">{children}</div>;
}
