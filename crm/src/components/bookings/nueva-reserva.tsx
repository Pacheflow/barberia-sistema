"use client";
/**
 * Piedra — Nueva reserva (y reprogramar) en una sola pantalla, todo por toque
 * y sin selects nativos: cliente, servicio, profesional y horario, con el pie
 * fijo que resume y confirma. Solo presentación: consultar horarios, tomar la
 * oferta y confirmar son los de siempre (`agenda-barberia-client.tsx`).
 */
import { useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fechaCorta, guaranies, hora, inicialDia, sumarDias } from "@/lib/agenda-vista";
import { Avatar, Esqueleto, FOCO } from "./agenda-piezas";
import { cn } from "@/lib/utils";

export type ClienteReserva = { id: string; name: string; phone: string | null };
export type OpcionHorario = { startUtc: string; startTime: string; endTime: string; professionals: { id: string; name: string }[] };
export type OfertaReserva = {
  terms: { serviceName: string; startUtc: string; priceAmount: string; durationMinutes: number };
  professionals: { id: string; name: string }[];
};

const tarjeta = "rounded-lg border bg-background";

function Rotulo({ children, accion }: { children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between gap-3 first:mt-2">
      <h3 className="rotulo">{children}</h3>
      {accion}
    </div>
  );
}

export function NuevaReserva<O extends OpcionHorario>({
  modo,
  cliente,
  clientes,
  onBuscarClientes,
  minimoBusqueda,
  onElegirCliente,
  onRegistrarCliente,
  servicios,
  servicio,
  onServicio,
  profesionales,
  profesional,
  onProfesional,
  fecha,
  hoy,
  onFecha,
  cerrado,
  opciones,
  consultado,
  cargando,
  oferta,
  onElegirHorario,
  etiquetas,
  disabled,
}: {
  modo: "new" | "move";
  cliente: ClienteReserva | null;
  clientes: ClienteReserva[];
  onBuscarClientes: (q: string) => void;
  /** Parte 3 — Un profesional busca con un mínimo de caracteres y sin ver la lista. */
  minimoBusqueda?: number;
  onElegirCliente: (c: ClienteReserva) => void;
  onRegistrarCliente: (nombre: string, telefono: string) => void;
  servicios: { id: string; name: string; durationMinutes: number; priceAmount: string }[];
  servicio: string;
  onServicio: (id: string) => void;
  profesionales: { id: string; name: string }[];
  profesional: string;
  onProfesional: (id: string) => void;
  fecha: string;
  hoy: string;
  onFecha: (dia: string) => void;
  cerrado: (dia: string) => boolean;
  opciones: O[];
  consultado: boolean;
  cargando: boolean;
  oferta: OfertaReserva | null;
  onElegirHorario: (o: O) => void;
  etiquetas: { cliente: string; profesional: string };
  disabled?: boolean;
}) {
  const [cambiando, setCambiando] = useState(!cliente);
  const [q, setQ] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [otroDia, setOtroDia] = useState(false);
  const elegida = oferta?.terms.startUtc ?? null;

  return (
    <fieldset disabled={disabled} className="min-w-0 pb-2">
      <legend className="sr-only">{modo === "new" ? "Nueva reserva" : "Reprogramar turno"}</legend>

      {/* 1 · Cliente */}
      <Rotulo>{etiquetas.cliente}</Rotulo>
      {cliente && !cambiando ? (
        <div className={cn(tarjeta, "flex items-center gap-3 p-4")}>
          <Avatar nombre={cliente.name} className="h-11 w-11 text-[14px]" />
          <div className="min-w-0 flex-1">
            <p className="texto-nombre truncate">{cliente.name}</p>
            <p className="truncate text-[14px] text-text-2">{cliente.phone || "Sin teléfono"}</p>
          </div>
          {modo === "new" && (
            <button type="button" onClick={() => setCambiando(true)} className={cn("min-h-11 rounded-md px-2 text-[15px] font-semibold text-brand-text hover:underline", FOCO)}>
              Cambiar
            </button>
          )}
        </div>
      ) : (
        <div className={cn(tarjeta, "space-y-3 p-4")}>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (minimoBusqueda && q.trim().length < minimoBusqueda) return;
              onBuscarClientes(q);
            }}
          >
            <label htmlFor="buscar-cliente" className="sr-only">Buscar por nombre o teléfono</label>
            <Input id="buscar-cliente" className="h-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-describedby={minimoBusqueda ? "buscar-cliente-ayuda" : undefined} />
            <Button type="submit" variant="outline" className="h-11 w-11 shrink-0 px-0" aria-label="Buscar" disabled={!!minimoBusqueda && q.trim().length < minimoBusqueda}>
              <Search className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
            </Button>
          </form>
          {minimoBusqueda ? <p id="buscar-cliente-ayuda" className="text-[13px] text-text-3">Escribí al menos {minimoBusqueda} letras o números del nombre o el teléfono.</p> : null}
          {clientes.length > 0 && (
            <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
              {clientes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onElegirCliente(c);
                      setCambiando(false);
                    }}
                    className={cn("flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-row-hover", FOCO)}
                  >
                    <Avatar nombre={c.name} className="h-8 w-8 text-[11px]" />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{c.name}</span>
                    <span className="text-[13px] text-text-3">{c.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {nuevo ? (
            <div className="space-y-3 border-t pt-3">
              <label className="block text-[14px] font-medium">
                Nombre
                <Input className="mt-1 h-11" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} />
              </label>
              <label className="block text-[14px] font-medium">
                Teléfono <span className="font-normal text-text-3">(opcional)</span>
                <Input className="mt-1 h-11" inputMode="tel" value={telefono} maxLength={25} onChange={(e) => setTelefono(e.target.value)} />
              </label>
              <Button
                type="button"
                className="h-11 w-full"
                disabled={!nombre.trim()}
                onClick={() => {
                  onRegistrarCliente(nombre, telefono);
                  setCambiando(false);
                  setNuevo(false);
                }}
              >
                Guardar y usar
              </Button>
            </div>
          ) : (
            <button type="button" onClick={() => setNuevo(true)} className={cn("flex min-h-11 items-center gap-2 text-[14px] font-semibold text-brand-text", FOCO)}>
              <UserPlus className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
              Registrar {etiquetas.cliente.toLowerCase()} nuevo
            </button>
          )}
          {cliente && (
            <button type="button" onClick={() => setCambiando(false)} className={cn("min-h-11 text-[14px] text-text-2 underline", FOCO)}>
              Seguir con {cliente.name}
            </button>
          )}
        </div>
      )}

      {/* 2 · Servicio */}
      <Rotulo>Servicio</Rotulo>
      <div role="radiogroup" aria-label="Servicio" className="space-y-2">
        {servicios.map((s) => {
          const activo = s.id === servicio;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={activo}
              disabled={modo === "move" && !activo}
              onClick={() => onServicio(s.id)}
              className={cn(
                "flex min-h-[64px] w-full items-center justify-between gap-3 rounded-lg bg-background px-4 py-3 text-left",
                activo ? "border-2 border-brand" : "border hover:border-border-strong",
                modo === "move" && !activo && "hidden",
                FOCO
              )}
            >
              <span>
                <span className="texto-nombre block">{s.name}</span>
                <span className="text-[14px] text-text-2">{s.durationMinutes} min</span>
              </span>
              <span className="text-[16px] font-semibold tabular-nums">{guaranies(s.priceAmount)}</span>
            </button>
          );
        })}
      </div>

      {/* 3 · Profesional */}
      <Rotulo>{etiquetas.profesional}</Rotulo>
      <div role="radiogroup" aria-label={etiquetas.profesional} className="grid grid-cols-4 gap-2">
        {[{ id: "", name: "Cualquiera" }, ...profesionales].map((p) => {
          const activo = p.id === profesional;
          return (
            <button
              key={p.id || "cualquiera"}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onProfesional(p.id)}
              className={cn(
                "flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-lg px-0.5 py-3",
                activo ? "border-2 border-brand bg-brand-tint" : "border bg-background hover:border-border-strong",
                FOCO
              )}
            >
              {p.id ? (
                <Avatar nombre={p.name} className="h-10 w-10" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-[15px] font-semibold text-text-2" aria-hidden>?</span>
              )}
              <span className="w-full truncate text-center text-[13px] font-medium tracking-tight">{p.name}</span>
            </button>
          );
        })}
      </div>

      {/* 4 · Horario */}
      <Rotulo
        accion={
          <button type="button" onClick={() => setOtroDia((v) => !v)} aria-expanded={otroDia} className={cn("min-h-11 text-[15px] font-semibold text-brand-text", FOCO)}>
            Otro día
          </button>
        }
      >
        Horario · {fechaCorta(fecha)}
      </Rotulo>
      {otroDia && (
        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Día">
          {Array.from({ length: 21 }, (_, i) => sumarDias(hoy, i)).map((d) => {
            const { inicial, numero } = inicialDia(d), off = cerrado(d), activo = d === fecha;
            return (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={activo}
                aria-label={`${fechaCorta(d)}${off ? ", cerrado" : ""}`}
                disabled={off}
                onClick={() => {
                  onFecha(d);
                  setOtroDia(false);
                }}
                className={cn(
                  "flex h-16 w-12 shrink-0 flex-col items-center justify-center rounded-md text-[13px]",
                  activo ? "bg-brand text-brand-fg" : off ? "text-text-4" : "border bg-background",
                  FOCO
                )}
              >
                {inicial}
                <span className="text-[17px] font-semibold tabular-nums">{numero}</span>
              </button>
            );
          })}
        </div>
      )}
      {!servicio ? (
        <p className="rounded-lg border border-dashed px-4 py-5 text-center text-[14px] text-text-2">Elegí un servicio para ver los horarios libres.</p>
      ) : cargando && !consultado ? (
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 8 }, (_, i) => <Esqueleto key={i} className="h-12" />)}
        </div>
      ) : opciones.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-5 text-center text-[14px] text-text-2">
          {cerrado(fecha) ? "Ese día el local está cerrado." : "No quedan horarios libres ese día."} Probá con otro día o con «Cualquiera».
        </p>
      ) : (
        <div role="radiogroup" aria-label="Horario" className="grid grid-cols-4 gap-2">
          {opciones.map((o) => {
            const activo = o.startUtc === elegida;
            return (
              <button
                key={o.startUtc}
                type="button"
                role="radio"
                aria-checked={activo}
                aria-label={`${o.startTime}${o.professionals.length ? ", " + o.professionals.map((p) => p.name).join(", ") : ""}`}
                onClick={() => onElegirHorario(o)}
                className={cn(
                  "h-12 rounded-md text-[16px] font-semibold tabular-nums",
                  activo ? "bg-brand text-brand-fg" : "border bg-background hover:border-border-strong",
                  FOCO
                )}
              >
                {o.startTime}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

/** El pie fijo: resumen («Corte + barba · 11:30 · Ana» + importe) y confirmar. */
export function PieReserva({
  modo,
  oferta,
  profesional,
  listo,
  onConfirmar,
  disabled,
  falta,
}: {
  modo: "new" | "move";
  oferta: OfertaReserva | null;
  profesional: string;
  listo: boolean;
  onConfirmar: () => void;
  disabled?: boolean;
  /** Qué falta para confirmar (p. ej. «Falta elegir el cliente»); se muestra con el botón apagado. */
  falta?: string | null;
}) {
  const quien = oferta ? (profesional ? oferta.professionals.find((p) => p.id === profesional)?.name : oferta.professionals.length === 1 ? oferta.professionals[0]?.name : "Cualquiera") : null;
  return (
    <div className="space-y-3">
      <div className="flex min-h-6 items-center justify-between gap-3 text-[15px]">
        <span className="min-w-0 truncate text-text-2">
          {oferta ? [oferta.terms.serviceName, hora(oferta.terms.startUtc), quien].filter(Boolean).join(" · ") : "Elegí servicio y horario"}
        </span>
        {oferta && <span className="shrink-0 font-semibold tabular-nums">{guaranies(oferta.terms.priceAmount)}</span>}
      </div>
      <Button className="h-[52px] w-full text-[17px]" disabled={!listo || disabled} onClick={onConfirmar} aria-describedby={!listo && falta ? "pie-reserva-falta" : undefined}>
        {modo === "move" ? "Confirmar cambio" : "Confirmar reserva"}
      </Button>
      {!listo && falta && <p id="pie-reserva-falta" className="text-center text-[13px] text-text-2">{falta}</p>}
    </div>
  );
}
