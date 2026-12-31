import { cn } from "@/lib/utils";

/**
 * El título de pantalla con su palabra de acento: «AGENDA *de hoy*»,
 * «BUEN DÍA, *Martín*». En Brasa el título va en Anton y el acento en
 * Instrument Serif itálica del color del acento; en los demás temas el acento
 * es parte del mismo título, sin cambio de voz (ver `.acento-titulo`).
 */
export function Titulo({
  children,
  acento,
  nivel = 1,
  className,
}: {
  children: React.ReactNode;
  acento?: React.ReactNode;
  nivel?: 1 | 2;
  className?: string;
}) {
  const Tag = nivel === 1 ? "h1" : "h2";
  return (
    <Tag className={cn(nivel === 1 ? "titulo-pagina" : "titulo-seccion", className)}>
      {children}
      {acento != null && acento !== "" && (
        <>
          {" "}
          <em className="acento-titulo">{acento}</em>
        </>
      )}
    </Tag>
  );
}
