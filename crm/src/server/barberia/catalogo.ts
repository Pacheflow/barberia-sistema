import { publish } from "@/server/events/bus";
import { CatalogoError } from "@/lib/barberia-error";
import { materializarBloqueosGenerales } from "./bloqueos";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { planDe } from "@/server/planes/modulos";
import { MENSAJE_TOPE_PROFESIONALES } from "@/lib/planes/modulos";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import type { CatalogoDto, ProfessionalInput, ServiceInput } from "@/lib/barberia-catalogo";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export { CatalogoError } from "@/lib/barberia-error";
export async function listarCatalogo(org: string): Promise<CatalogoDto> {
  const db = getDb();
  const [professionals, services, assignments] = await Promise.all([
    db.select().from(schema.professional).where(scoped(schema.professional.organizationId, org)).orderBy(asc(schema.professional.name)),
    db.select().from(schema.service).where(scoped(schema.service.organizationId, org)).orderBy(asc(schema.service.name)),
    db.select({ professionalId: schema.professionalService.professionalId, serviceId: schema.professionalService.serviceId }).from(schema.professionalService).where(scoped(schema.professionalService.organizationId, org, eq(schema.professionalService.active, true))),
  ]);
  return { professionals, services: services.map(s => ({ ...s, priceAmount: s.priceAmount.split(".")[0]! })), assignments };
}
async function transaccion<T>(org: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await getDb().transaction(async tx => {
      // Un solo catálogo por negocio: serializa escrituras breves, no consultas ni red.
      const [organization] = await tx.select({ id: schema.organization.id }).from(schema.organization).where(scoped(schema.organization.id, org)).for("update");
      if (!organization) throw new CatalogoError(404, "not_found", "No existe el negocio");
      return fn(tx);
    });
  } catch (error) {
    const code = (error as {code?: string; cause?: {code?: string}})?.code ?? (error as {cause?: {code?: string}})?.cause?.code;
    if (code === "23505") throw new CatalogoError(409, "duplicate_name", "Ya existe ese nombre en el negocio. Usa un nombre que lo distinga.");
    throw error;
  }
}
function revisarVersion(actual: {version: number} | undefined, esperada?: number) {
  if (!actual) throw new CatalogoError(404, "not_found", "No se encontró el registro");
  if (actual.version !== esperada) throw new CatalogoError(409, "version_conflict", "Otro cambio actualizó este registro. Cierra el editor y vuelve a abrirlo para revisar la versión actual; tus cambios no se guardaron.");
}
async function asignar(tx: Tx, org: string, kind: "professional" | "service", id: string, ids: string[]) {
  const ps = schema.professionalService;
  const campo = kind === "professional" ? ps.professionalId : ps.serviceId;
  const otraTabla = kind === "professional" ? schema.service : schema.professional;
  if (ids.length) {
    const validos = await tx.select({id: otraTabla.id}).from(otraTabla).where(scoped(otraTabla.organizationId, org, inArray(otraTabla.id, ids)));
    if (validos.length !== ids.length) throw new CatalogoError(422, "invalid_assignment", "Alguna asignación no existe en este negocio. Actualiza la lista.");
  }
  const anteriores = await tx.select().from(ps).where(scoped(ps.organizationId, org, eq(campo, id), eq(ps.active, true)));
  const viejos = anteriores.map(r => kind === "professional" ? r.serviceId : r.professionalId);
  const cambios = [...viejos.filter(v => !ids.includes(v)), ...ids.filter(v => !viejos.includes(v))];
  if (!cambios.length) return;
  const now = new Date();
  await tx.update(ps).set({active: false, updatedAt: now}).where(scoped(ps.organizationId, org, eq(campo, id)));
  if (ids.length) await tx.insert(ps).values(ids.map(otro => ({organizationId: org, professionalId: kind === "professional" ? id : otro, serviceId: kind === "professional" ? otro : id}))).onConflictDoUpdate({target: [ps.organizationId, ps.professionalId, ps.serviceId], set: {active: true, updatedAt: now}});
  // Invalida también editores abiertos en el otro lado de la relación.
  if (kind === "professional") await tx.update(schema.service).set({version: sql`${schema.service.version} + 1`, updatedAt: now}).where(scoped(schema.service.organizationId, org, inArray(schema.service.id, cambios)));
  else await tx.update(schema.professional).set({version: sql`${schema.professional.version} + 1`, updatedAt: now}).where(scoped(schema.professional.organizationId, org, inArray(schema.professional.id, cambios)));
}
async function revisarTopeProfesionales(tx: Tx, org: string, tope: number, id?: string) {
  const [fila] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.professional).where(scoped(schema.professional.organizationId, org, id ? and(eq(schema.professional.active, true), ne(schema.professional.id, id)) : eq(schema.professional.active, true)));
  if ((fila?.n ?? 0) >= tope) throw new CatalogoError(409, "plan_limit", MENSAJE_TOPE_PROFESIONALES);
}
export async function guardarProfesional(org: string, input: ProfessionalInput, id?: string, expectedVersion?: number) {
  const materializados:string[]=[];
  const tope=(await planDe(org)).limites.maxProfessionals;
  const saved=await transaccion(org, async tx => {
    if (id) {
      const [actual] = await tx.select().from(schema.professional).where(scoped(schema.professional.organizationId, org, eq(schema.professional.id, id)));
      revisarVersion(actual, expectedVersion);
      // Parte 4 — El tope solo frena ACTIVAR a alguien: tras bajar de plan,
      // los que ya estaban activos se siguen editando.
      if (input.active && !actual?.active && tope !== null) await revisarTopeProfesionales(tx, org, tope, id);
      await tx.update(schema.professional).set({name: input.name, active: input.active, version: sql`${schema.professional.version} + 1`, updatedAt: new Date()}).where(scoped(schema.professional.organizationId, org, eq(schema.professional.id, id)));
    } else {
      // Parte 4 — Tope de profesionales activos del plan. La fila del negocio
      // ya está bloqueada (`transaccion`): dos altas a la vez no lo pasan.
      if (input.active && tope !== null) await revisarTopeProfesionales(tx, org, tope);
      id = newId("professional");
      await tx.insert(schema.professional).values({id, organizationId: org, name: input.name, active: input.active});
    }
    await asignar(tx, org, "professional", id, input.serviceIds);
    if(input.active) materializados.push(...await materializarBloqueosGenerales(tx,org,id));
    return id;
  });
  for(const bookingId of materializados){try{publish(org,{type:"booking.updated",data:{bookingId}});}catch{console.error("[barberia] invalidación pendiente tras alta de equipo");}}
  return saved;
}
export async function guardarServicio(org: string, input: ServiceInput, id?: string, expectedVersion?: number) {
  return transaccion(org, async tx => {
    const {professionalIds, ...datos} = input;
    const valores = {...datos, description: datos.description || null};
    if (id) {
      const [actual] = await tx.select().from(schema.service).where(scoped(schema.service.organizationId, org, eq(schema.service.id, id)));
      revisarVersion(actual, expectedVersion);
      await tx.update(schema.service).set({...valores, version: sql`${schema.service.version} + 1`, updatedAt: new Date()}).where(scoped(schema.service.organizationId, org, eq(schema.service.id, id)));
    } else {
      id = newId("service");
      await tx.insert(schema.service).values({id, organizationId: org, ...valores});
    }
    await asignar(tx, org, "service", id, professionalIds);
    return id;
  });
}
