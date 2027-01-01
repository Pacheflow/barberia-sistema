/**
 * Brasa · Fase 5 — Mientras carga una sección: el esqueleto de la pantalla
 * (título, indicadores y filas) con el brillo que la recorre. La pantalla de
 * carga grande es solo para la primera entrada; acá va esto.
 */
export default function CargandoSeccion() {
  return (
    <div className="h-full overflow-hidden p-4 sm:p-6 lg:p-8" aria-busy="true" aria-label="Cargando">
      <div className="esqueleto h-10 w-56 rounded-md sm:h-12 sm:w-72" />
      <div className="esqueleto mt-3 h-4 w-40 rounded" />
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="esqueleto h-24 rounded-lg" />
        ))}
      </div>
      <div className="mt-6 space-y-2.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="esqueleto h-14 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
