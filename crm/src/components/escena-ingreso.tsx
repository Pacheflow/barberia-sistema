import type { Branding } from "@/lib/branding";
import { urlPortada } from "@/lib/portada";
import { VOCABULARIOS } from "@/lib/vocabulario";

/**
 * Brasa — La mitad izquierda del ingreso: el nombre del local gigante (Anton)
 * detrás de la foto de portada, una línea roja diagonal con brillo y, abajo,
 * la dirección y «Barbería desde 2016». Lo que el dueño no cargó en Marca no
 * aparece: sin foto queda el degradado; sin año, esa línea no se dibuja.
 * Decorativa: el nombre ya lo anuncia el formulario de la derecha.
 */
export function EscenaIngreso({ branding }: { branding: Branding }) {
  const foto = urlPortada(branding.portada);
  const palabras = branding.name.trim().split(/\s+/);
  const lugar = [branding.direccion, branding.ciudad].filter(Boolean).join(" · ");
  return (
    <section
      aria-hidden
      className="portada-escena escena-ingreso relative flex min-h-[260px] flex-col justify-end overflow-hidden px-6 pb-7 pt-10 sm:px-10 lg:min-h-dvh lg:px-11 lg:pb-14"
    >
      <p className="portada-nombre portada-nombre-ingreso absolute inset-x-0 top-[9%] px-6 text-center lg:top-[12%]">
        {palabras.map((p, i) => (
          <span key={i} className="block">
            {p}
          </span>
        ))}
      </p>
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt="" className="portada-foto portada-foto-ingreso absolute inset-x-0 bottom-0 mx-auto h-[62%] w-[68%] object-cover" />
      )}
      <span className="linea-brasa" />
      <div className="relative">
        {lugar && <p className="etiqueta etiqueta-acento">{lugar}</p>}
        {branding.apertura && (
          <p className="mt-2 text-[28px] font-bold leading-tight tracking-[-0.01em] text-foreground lg:text-[34px]">
            {VOCABULARIOS[branding.rubro].nombre}{" "}
            <em className="acento-titulo">desde {branding.apertura}.</em>
          </p>
        )}
      </div>
    </section>
  );
}
