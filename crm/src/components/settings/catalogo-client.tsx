"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Pencil, Scissors, Users, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CatalogoDto, ProfessionalDto, ServiceDto } from "@/lib/barberia-catalogo";

import { seleccionarActivos } from "@/lib/barberia-horarios";
import { Titulo } from "@/components/ui/titulo";
import { cn, initials } from "@/lib/utils";
const vacio: CatalogoDto = {professionals: [], services: [], assignments: []};
const guaranies = (n: string) => new Intl.NumberFormat("es-PY", {maximumFractionDigits: 0}).format(BigInt(n));
export function CatalogoClient({kind}: {kind: "professionals" | "services"}) {
  const profesional = kind === "professionals";
  const [data, setData] = useState<CatalogoDto>(vacio);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [editor, setEditor] = useState<ProfessionalDto | "new" | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("30");
  const [buffer, setBuffer] = useState("0");
  const [haircut, setHaircut] = useState("");
  const [free, setFree] = useState(false);
  const [active, setActive] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const nameInput = useRef<HTMLInputElement>(null);
  const endpoint = `/api/barberia/v1/${kind}`;
  const cargar = useCallback(async () => {
    try {
      const res = await fetch(endpoint, {cache: "no-store"});
      const body = await res.json();
      if (!res.ok) { setForbidden(res.status === 403 || res.status === 401); throw new Error(body.error?.message || "No se pudo cargar el catálogo"); }
      setData(body);
      setForbidden(false);
    } catch(e) { setError(e instanceof Error ? e.message : "No se pudo cargar el catálogo. Intenta otra vez."); }
    finally { setLoading(false); }
  }, [endpoint]);
  useEffect(() => { void cargar(); const refrescar = () => { void cargar(); }; window.addEventListener("focus", refrescar); return () => window.removeEventListener("focus", refrescar); }, [cargar]);
  useEffect(() => { if (editor !== null) nameInput.current?.focus(); }, [editor]);
  function abrir(item?: ProfessionalDto) {
    const servicio = !profesional ? item as ServiceDto | undefined : undefined;
    setEditor(item || "new"); setName(item?.name || ""); setActive(item?.active ?? true);
    setDescription(servicio?.description || ""); setPrice(servicio?.priceAmount || ""); setDuration(String(servicio?.durationMinutes ?? 30));
    setBuffer(String(servicio?.bufferAfterMinutes ?? 0));
    setHaircut(servicio ? (servicio.countsAsHaircut ? "yes" : "no") : ""); setFree(servicio?.isComplimentary ?? false);
    setSelected(item ? data.assignments.filter(a => profesional ? a.professionalId === item.id : a.serviceId === item.id).map(a => profesional ? a.serviceId : a.professionalId) : []);
    setError(""); setSuccess("");
  }
  const actionLock = useRef(false);
  async function cambiarEstado(item: ProfessionalDto) {
    if (actionLock.current || saving) return;
    if (item.active && !window.confirm(`¿Desactivar a ${item.name}? No podrá recibir nuevas reservas. Las citas existentes se conservarán.`)) return;
    actionLock.current=true; setSaving(true); setError(""); setSuccess("");
    try {
      const serviceIds=data.assignments.filter(a=>a.professionalId===item.id).map(a=>a.serviceId);
      const res=await fetch(`${endpoint}/${item.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:item.name,active:!item.active,serviceIds,expectedVersion:item.version})});
      const body=await res.json();
      if(!res.ok){if(res.status===409) await cargar();throw new Error(body.error?.message||"No se pudo cambiar el estado");}
      setData(body);setSuccess(`${item.name}: ${item.active ? "desactivado" : "activado"}.`);
    }catch(e){setError(e instanceof Error?e.message:"No se pudo cambiar el estado");}
    finally{actionLock.current=false;setSaving(false);}
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); if (saving || editor === null) return;
    setSaving(true); setError(""); setSuccess("");
    const edit = editor !== "new";

    const payload = profesional ? {name, active, serviceIds: selected} : {
      name, active, description, priceAmount: free ? "0" : price, durationMinutes: Number(duration),
      countsAsHaircut: haircut === "yes", isComplimentary: free, professionalIds: selected,
      bufferAfterMinutes: Number(buffer),
    };
    try {
      if (!profesional && haircut === "") throw new Error("Indica si este servicio cuenta como corte de cabello");
      const res = await fetch(edit ? `${endpoint}/${editor.id}` : endpoint, {method: edit ? "PATCH" : "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({...payload, ...(edit ? {expectedVersion: editor.version} : {})})});
      const body = await res.json();
      if (!res.ok) { if (res.status === 409) await cargar(); throw new Error(body.error?.message || "No se guardaron los cambios"); }
      setData(body); setEditor(null); setSuccess(profesional ? "Barbero guardado correctamente." : "Servicio guardado correctamente.");
    } catch(e) { setError(e instanceof Error ? e.message : "No se guardaron los cambios. Intenta otra vez."); }
    finally { setSaving(false); }
  }
  const items = profesional ? data.professionals : data.services;
  const options = profesional ? data.services : data.professionals;
  const Icon = profesional ? Users : Scissors;
  return <div className="mx-auto max-w-4xl space-y-5 pb-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><Titulo acento={profesional ? "del equipo" : "del local"} className="text-xl font-bold tracking-tight">{profesional ? "Barberos" : "Servicios"}</Titulo>
      <p className="mt-1 max-w-lg text-sm text-text-2">{profesional ? "Organiza tu equipo y los servicios que puede realizar cada uno. No necesitan una cuenta de acceso." : "Define qué ofreces, cuánto cuesta y quién puede realizarlo."}</p></div>
      {!forbidden && editor === null && <Button onClick={() => abrir()} disabled={loading}><Plus className="h-4 w-4" />{profesional ? "Nuevo barbero" : "Nuevo servicio"}</Button>}
    </header>
    {error && <div role="alert" className="rounded-md border border-destructive bg-subtle p-3 text-sm"><p>{error}</p>{editor === null && !forbidden && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => {setError(""); void cargar();}}>Reintentar</Button>}</div>}
    {success && <p role="status" className="rounded-md border bg-brand-tint p-3 text-sm text-brand-text">{success}</p>}
    {loading && <div role="status" aria-label="Cargando catálogo" className="space-y-3">{[1,2,3].map(i => <div key={i} className="esqueleto h-20 rounded-md" />)}<span className="sr-only">Cargando catálogo…</span></div>}
    {editor !== null && !forbidden && <section aria-labelledby="editor-title" className="rounded-lg border bg-subtle p-4 sm:p-5">
      <h4 id="editor-title" className="mb-4 font-semibold">{editor === "new" ? "Nuevo" : "Editar"} {profesional ? "barbero" : "servicio"}</h4>
      <form onSubmit={guardar} className="space-y-4">
        <fieldset disabled={saving} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="catalog-name">Nombre</Label><Input ref={nameInput} id="catalog-name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder={profesional ? "Nombre del barbero" : "Nombre del servicio"} /></div>
          {!profesional && <>
            <div className="space-y-2"><Label htmlFor="catalog-description">Descripción <span className="font-normal text-text-3">(opcional)</span></Label><Textarea id="catalog-description" maxLength={500} value={description} onChange={e => setDescription(e.target.value)} /></div>
            <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="catalog-price">Precio (Gs.)</Label><Input id="catalog-price" inputMode="numeric" pattern="[0-9]+" required={!free} disabled={free} maxLength={14} value={free ? "0" : price} onChange={e => setPrice(e.target.value)} placeholder="Sin decimales" /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={free} onChange={e => setFree(e.target.checked)} className="h-4 w-4 accent-primary" />Servicio gratuito</label></div>
            <div className="space-y-2"><Label htmlFor="catalog-duration">Duración (minutos)</Label><Input id="catalog-duration" type="number" min={5} max={600} step={1} required value={duration} onChange={e => setDuration(e.target.value)} /><p className="text-xs text-text-3">Entre 5 y 600 minutos.</p></div></div>
            <div className="space-y-2"><Label htmlFor="catalog-buffer">Margen posterior (minutos)</Label><Input id="catalog-buffer" type="number" min={0} max={120} step={1} required value={buffer} onChange={e=>setBuffer(e.target.value)} /><p className="text-xs text-text-3">Este tiempo también ocupa al barbero dentro de su jornada.</p></div>
            <div className="space-y-2"><Label htmlFor="catalog-haircut">¿Cuenta como corte de cabello?</Label><select id="catalog-haircut" required value={haircut} onChange={e => setHaircut(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="" disabled>Selecciona una opción</option><option value="yes">Sí, cuenta como corte</option><option value="no">No cuenta como corte</option></select></div>
          </>}
          <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">{profesional ? "Servicios habilitados" : "Barberos habilitados"}</legend>
          {profesional && options.some(o=>o.active) && <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={options.filter(o=>o.active).every(o=>selected.includes(o.id))} onChange={e=>setSelected(seleccionarActivos(selected,options,e.target.checked))} />Seleccionar todos los servicios activos</label>}
          {options.length === 0 ? <p className="text-sm text-text-2">{profesional ? "Aún no hay servicios. Puedes guardar el barbero y asignarlos después." : "Aún no hay barberos. Puedes guardar el servicio y asignarlos después."}</p> : <div className="grid gap-2 sm:grid-cols-2">{options.map(o => <label key={o.id} className="flex items-center gap-2 rounded-md border bg-background p-3 text-sm"><input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={selected.includes(o.id)} onChange={e => setSelected(e.target.checked ? [...selected, o.id] : selected.filter(id => id !== o.id))} /><span className="min-w-0 break-words">{o.name}{!o.active && <span className="ml-1 text-text-3">(inactivo)</span>}</span></label>)}</div>}
          </fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={active} onChange={e => setActive(e.target.checked)} />{profesional ? "Barbero activo" : "Servicio activo"}</label>
          <p className="text-xs text-text-3">Desactivar conserva los datos y las asignaciones.</p>
        </fieldset>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={saving}>{saving ? "Guardando…" : profesional ? "Guardar barbero" : "Guardar servicio"}</Button><Button type="button" variant="outline" disabled={saving} onClick={() => {setEditor(null); setError("");}}>Cancelar</Button></div>
      </form>
    </section>}
    {!loading && !forbidden && <>
      <div className="flex items-center justify-between"><p className="text-xs text-text-3">{items.length} {profesional ? "barberos" : "servicios"}</p><Button variant="ghost" size="sm" onClick={() => {setError(""); void cargar();}}><RefreshCw className="h-3.5 w-3.5" />Actualizar</Button></div>
      {items.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center"><Icon className="mx-auto mb-3 h-7 w-7 text-text-3" /><h4 className="font-semibold">{profesional ? "Tu equipo empieza aquí" : "Crea tu primer servicio"}</h4><p className="mx-auto mt-2 max-w-sm text-sm text-text-2">{profesional ? "Registra un barbero y asigna los servicios que puede realizar." : "Añade nombre, precio y duración. Después podrás habilitarlo para tus barberos."}</p></div> :
      <ul className="lista-escalonada divide-y rounded-lg border bg-background">{items.map(item => {
        const servicio = !profesional ? item as ServiceDto : null; const related = data.assignments.filter(a => profesional ? a.professionalId === item.id : a.serviceId === item.id).map(a => options.find(o => o.id === (profesional ? a.serviceId : a.professionalId))?.name).filter(Boolean);
        return <li key={item.id} className={cn("fila-catalogo flex items-start justify-between gap-3 p-4", !item.active && "fila-inactiva")}><div className="flex min-w-0 items-start gap-3">{profesional && <span aria-hidden className={cn("avatar-barbero hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px]", item.active ? "bg-brand text-brand-fg" : "bg-secondary text-text-3")}>{initials(item.name)}</span>}<div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-2"><h4 className="nombre-fila break-words font-semibold">{item.name}</h4><span className={cn("rounded-full border px-2 py-0.5 text-xs", item.active ? "estado-activo text-text-2" : "text-text-2")}>{item.active ? "Activo" : "Inactivo"}</span></div>
          {servicio && <p className="text-sm text-text-2">Gs. {guaranies(servicio.priceAmount)} · {servicio.durationMinutes} min · {servicio.countsAsHaircut ? "Cuenta como corte" : "No cuenta como corte"}</p>}
          <p className="break-words text-sm text-text-3">{related.length ? `${profesional ? `${data.assignments.filter(a=>a.professionalId===item.id && data.services.some(s=>s.id===a.serviceId && s.active)).length} servicios habilitados · ` : ""}${related.join(" · ")}` : profesional ? "Sin servicios asignados" : "Sin barberos asignados"}</p></div></div>
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row"><Button variant="ghost" size="sm" disabled={saving} aria-label={`Editar ${item.name}`} onClick={() => abrir(item)}><Pencil className="h-3.5 w-3.5" />Editar</Button>
          {profesional && <Button variant="outline" size="sm" disabled={saving || editor!==null} aria-label={`${item.active ? "Desactivar" : "Activar"} ${item.name}`} onClick={()=>void cambiarEstado(item)}>{item.active ? "Desactivar" : "Activar"}</Button>}</div>
        </li>;
      })}</ul>}
    </>}
  </div>;
}
