import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
const base = process.env.API_BASE_URL || "http://app:3000";
const dbUrl = new URL(process.env.DATABASE_URL || "");
if (dbUrl.hostname !== "postgres" || dbUrl.pathname !== "/barberia_dev") throw new Error("Pruebas solo permitidas en barberia_dev");
const db = postgres(process.env.DATABASE_URL, {connection:{TimeZone:"UTC"}, onnotice:()=>{}});
let cookie=""; const checks=[]; const pids=[], sids=[];
async function api(path, method="GET", body, auth=cookie, origin="http://127.0.0.1:3400") {
  const res=await fetch(base+path,{method,headers:{"Content-Type":"application/json",Origin:origin,...(auth?{Cookie:auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const raw=await res.text(); let data={}; try {data=JSON.parse(raw);}catch{}
  return {status:res.status,data,headers:res.headers};
}
async function test(name, fn){await fn();checks.push(name);}
async function login(email,password){const r=await api("/api/auth/sign-in/email","POST",{email,password},"");assert.equal(r.status,200,"Login de prueba");return r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");}
const root="/api/barberia/v1";
let org, memberId;
try {
  cookie=await login(process.env.OWNER_EMAIL,process.env.OWNER_PASSWORD);
  const [owner]=await db`select m.organization_id from member m join "user" u on u.id=m.user_id where u.email=${process.env.OWNER_EMAIL}`;
  org=owner.organization_id;
  await test("listados owner y respuesta consistente",async()=>{for(const k of ["professionals","services"]){const r=await api(`${root}/${k}`);assert.equal(r.status,200);assert.ok(Array.isArray(r.data.assignments));}});
  await test("anónimo rechazado",async()=>{assert.equal((await api(`${root}/services`,"GET",undefined,"")).status,401);});
  const suffix=randomUUID();
  await test("crear profesional por API",async()=>{const r=await api(`${root}/professionals`,"POST",{name:`HTTP ${suffix}`,serviceIds:[]});assert.equal(r.status,201);pids.push(r.data.id);});
  const input={name:`Corte HTTP ${suffix}`,priceAmount:"60000",durationMinutes:45,countsAsHaircut:true,isComplimentary:false,professionalIds:pids};
  await test("crear servicio y asignar",async()=>{const r=await api(`${root}/services`,"POST",input);assert.equal(r.status,201);sids.push(r.data.id);assert.ok(r.data.assignments.some(a=>a.professionalId===pids[0]&&a.serviceId===sids[0]));});
  await test("duplicado da 409",async()=>{assert.equal((await api(`${root}/services`,"POST",input)).status,409);});
  for(const [name,patch] of [["precio negativo",{priceAmount:"-1"}],["precio decimal",{priceAmount:"12.5"}],["duración inválida",{durationMinutes:4}],["cero sin gratuidad",{priceAmount:"0"}],["clasificación ausente",{countsAsHaircut:undefined}],["org no editable",{organizationId:"ajena"}],["relación inexistente",{professionalIds:["no_existe"]}],["asignación repetida",{professionalIds:[pids[0],pids[0]]}]]) await test(name,async()=>{assert.equal((await api(`${root}/services`,"POST",{...input,...patch,name:`${name} ${suffix}`})).status,422);});
  await test("origen ajeno rechazado",async()=>{assert.equal((await api(`${root}/services`,"POST",input,cookie,"https://ajeno.example")).status,403);});
  await test("ID inexistente da 404",async()=>{assert.equal((await api(`${root}/professionals/no_existe`,"PATCH",{name:"No existe",serviceIds:[],expectedVersion:1})).status,404);});
  await test("editar y desactivar/reactivar conserva asignaciones",async()=>{for(const active of [false,true]){const c=await api(`${root}/services`);const s=c.data.services.find(s=>s.id===sids[0]);const r=await api(`${root}/services/${s.id}`,"PATCH",{...input,active,priceAmount:"65000",expectedVersion:s.version});assert.equal(r.status,200);assert.equal(r.data.services.find(v=>v.id===s.id).active,active);assert.equal(r.data.assignments.filter(a=>a.serviceId===s.id).length,1);}});
  await test("versión obsoleta da 409",async()=>{const r=await api(`${root}/services/${sids[0]}`,"PATCH",{...input,expectedVersion:1});assert.equal(r.status,409);assert.equal(r.data.error.code,"version_conflict");});
  await test("carrera HTTP confirma solo una edición",async()=>{const c=await api(`${root}/professionals`);const p=c.data.professionals.find(v=>v.id===pids[0]);const results=await Promise.all(["A","B"].map(n=>api(`${root}/professionals/${p.id}`,"PATCH",{name:`HTTP carrera ${n} ${suffix}`,serviceIds:sids,expectedVersion:p.version})));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);});
  await test("asignaciones editables desde ambos formularios",async()=>{let c=await api(`${root}/professionals`);let p=c.data.professionals.find(v=>v.id===pids[0]);assert.equal((await api(`${root}/professionals/${p.id}`,"PATCH",{name:p.name,serviceIds:[],expectedVersion:p.version})).status,200);c=await api(`${root}/services`);const s=c.data.services.find(v=>v.id===sids[0]);const r=await api(`${root}/services/${s.id}`,"PATCH",{...input,expectedVersion:s.version});assert.equal(r.status,200);assert.ok(r.data.assignments.some(a=>a.serviceId===s.id));});
  const email=`miembro-${suffix}@barberia.local`,password=randomUUID()+randomUUID();
  await test("member sin permisos de lectura/escritura",async()=>{assert.equal((await api("/api/settings/team","POST",{name:"Miembro de prueba",email,password})).status,201);const [u]=await db`select id from "user" where email=${email}`;memberId=u.id;const memberCookie=await login(email,password);assert.equal((await api(`${root}/services`,"GET",undefined,memberCookie)).status,403);assert.equal((await api(`${root}/services`,"POST",input,memberCookie)).status,403);assert.equal((await api(`${root}/professionals/${pids[0]}`,"PATCH",{name:"Invasión",serviceIds:[],expectedVersion:1},memberCookie)).status,403);});
  await test("admin autorizado de verdad en sesión",async()=>{await db`update member set role='admin' where organization_id=${org} and user_id=${memberId}`;const adminCookie=await login(email,password);assert.equal((await api(`${root}/services`,"GET",undefined,adminCookie)).status,200);const r=await api(`${root}/professionals`,"POST",{name:`HTTP admin ${suffix}`,serviceIds:[]},adminCookie);assert.equal(r.status,201);pids.push(r.data.id);});
  console.log(JSON.stringify({suite:"barberia-http",passed:checks.length,checks}));
} finally {
  for(const p of pids) await db`delete from professional_service where organization_id=${org} and professional_id=${p}`;
  for(const s of sids){await db`delete from professional_service where organization_id=${org} and service_id=${s}`;await db`delete from service where organization_id=${org} and id=${s}`;}
  for(const p of pids) await db`delete from professional where organization_id=${org} and id=${p}`;
  if(memberId) await db`delete from "user" where id=${memberId}`;
  await db.end();
}
