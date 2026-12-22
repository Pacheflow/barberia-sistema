/** Integración PG real, solo BD aislada de desarrollo. No borra bases ni datos ajenos. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";
import { guardarProfesional, guardarServicio, listarCatalogo, CatalogoError } from "@/server/barberia/catalogo";
import { professionalInput, serviceInput } from "@/lib/barberia-catalogo";
const url = new URL(process.env.DATABASE_URL || "");
if (url.hostname !== "postgres" || url.pathname !== "/barberia_fase5_test") throw new Error("Base no autorizada para estas pruebas");
const db = getSql();
const a = `test_catalogo_${randomUUID()}`, b = `test_catalogo_${randomUUID()}`;
const results: string[] = [];
const test = async (name: string, fn: () => Promise<void>) => { await fn(); results.push(name); };
const pgCode = (error: unknown) => (error as {code?: string; cause?: {code?: string}})?.code ?? (error as {cause?: {code?: string}})?.cause?.code;
let p = "", s = "";
const profesional = (name: string, serviceIds: string[] = [], active = true) => professionalInput.parse({name, serviceIds, active});
const servicio = (professionalIds: string[] = []) => serviceInput.parse({name: "Corte PG", priceAmount: "50000", durationMinutes: 30, countsAsHaircut: true, isComplimentary: false, professionalIds});
try {
  await db`insert into organization (id,name,slug,created_at) values (${a},'Prueba catálogo A',${a},now()),(${b},'Prueba catálogo B',${b},now())`;
  await test("crear barbero y servicio con relación", async () => { p = await guardarProfesional(a, profesional("Barbero PG")); s = await guardarServicio(a, servicio([p])); const c = await listarCatalogo(a); assert.equal(c.assignments.length,1); assert.equal(c.services[0]?.priceAmount,"50000"); });
  await test("aislamiento de lectura", async () => { assert.equal((await listarCatalogo(b)).professionals.length,0); });
  await test("FK compuesta impide cruce de organización", async () => { const p2 = await guardarProfesional(b, profesional("Otro")); await assert.rejects(db`insert into professional_service(organization_id,professional_id,service_id) values(${b},${p2},${s})`, e => pgCode(e)==="23503"); });
  await test("relación duplicada rechazada en BD", async () => { await assert.rejects(db`insert into professional_service(organization_id,professional_id,service_id) values(${a},${p},${s})`, e => pgCode(e)==="23505"); });
  await test("FK de edición no permite ID ajeno y revierte cambios", async () => { const c=await listarCatalogo(a); await assert.rejects(guardarProfesional(a,profesional("Nombre que no debe quedar",["srv_ajeno"]),p,c.professionals[0]!.version),e=>e instanceof CatalogoError && e.status===422); assert.equal((await listarCatalogo(a)).professionals[0]!.name,"Barbero PG"); });
  await test("ID de otra organización no editable", async () => { await assert.rejects(guardarProfesional(b,profesional("Invasión"),p,1),e=>e instanceof CatalogoError && e.status===404); });
  for (const [label, price, duration, currency, free] of [
    ["precio fraccionario SQL","1.001",30,"PYG",false],
    ["precio negativo SQL","-1",30,"PYG",false],
    ["precio cero no explícito","0",30,"PYG",false],
    ["duración inválida","50000",4,"PYG",false],
    ["moneda inválida","50000",30,"USD",false],
  ] as const) await test(label, async () => { await assert.rejects(db`insert into service(id,organization_id,name,price_amount,currency,duration_minutes,counts_as_haircut,is_complimentary) values(${randomUUID()},${a},${label},${price},${currency},${duration},true,${free})`,e=>pgCode(e)==="23514"); });
  await test("nombre vacío rechazado por BD", async () => { await assert.rejects(db`insert into professional(id,organization_id,name) values(${randomUUID()},${a},' ')`,e=>pgCode(e)==="23514"); });
  await test("servicio gratuito explícito persistente", async () => { await guardarServicio(a,serviceInput.parse({...servicio(),name:"Cortesía PG",priceAmount:"0",isComplimentary:true})); assert.equal((await listarCatalogo(a)).services.find(v=>v.name==="Cortesía PG")?.isComplimentary,true); });
  await test("desactivar conserva filas y asignaciones", async () => { const c=await listarCatalogo(a); await guardarProfesional(a,profesional("Barbero PG",[s],false),p,c.professionals[0]!.version); const after=await listarCatalogo(a); assert.equal(after.professionals[0]!.active,false); assert.equal(after.assignments.length,1); });
  await test("quitar y reponer asignación conserva una fila lógica", async () => { let c=await listarCatalogo(a); await guardarProfesional(a,profesional("Barbero PG",[]),p,c.professionals[0]!.version); assert.equal((await listarCatalogo(a)).assignments.length,0); c=await listarCatalogo(a); await guardarProfesional(a,profesional("Barbero PG",[s]),p,c.professionals[0]!.version); const [row]=await db`select count(*)::int as n from professional_service where organization_id=${a}`; assert.equal(row!.n,1); });
  await test("dos ediciones concurrentes: solo una confirma", async () => { const version=(await listarCatalogo(a)).professionals[0]!.version; const r=await Promise.allSettled([guardarProfesional(a,profesional("Carrera A",[s]),p,version),guardarProfesional(a,profesional("Carrera B",[s]),p,version)]); assert.equal(r.filter(x=>x.status==="fulfilled").length,1); const rejected=r.find(x=>x.status==="rejected") as PromiseRejectedResult; assert.equal(rejected.reason.code,"version_conflict"); });
  await test("edición desde servicio invalida versión del barbero", async () => { const c=await listarCatalogo(a), prof=c.professionals[0]!, serv=c.services.find(v=>v.id===s)!; await guardarServicio(a,servicio([]),s,serv.version); await assert.rejects(guardarProfesional(a,profesional(prof.name,[s]),p,prof.version),e=>e instanceof CatalogoError && e.code==="version_conflict"); });
  await test("duplicado concurrente respaldado por unicidad", async () => { const r=await Promise.allSettled([guardarProfesional(a,profesional("Duplicado")),guardarProfesional(a,profesional("duplicado"))]); assert.equal(r.filter(x=>x.status==="fulfilled").length,1); });
  console.log(JSON.stringify({suite:"barberia-postgres",passed:results.length,checks:results}));
} finally {
  // Solo fixtures con UUID creados por esta ejecución, en la BD autorizada.
  await db`delete from professional_service where organization_id in (${a},${b})`;
  await db`delete from service where organization_id in (${a},${b})`;
  await db`delete from professional where organization_id in (${a},${b})`;
  await db`delete from organization where id in (${a},${b})`;
  await db.end();
}
