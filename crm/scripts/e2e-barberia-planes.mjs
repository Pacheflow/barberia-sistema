/**
 * Parte 4 — Planes de punta a punta contra un servidor real (QA local).
 *
 *   OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3600 \
 *   SHOTS_DIR=… node scripts/e2e-barberia-planes.mjs
 *
 * El dueño de QA tiene que estar en SUPERADMIN_EMAILS del servidor. Pasa el
 * negocio a Básico desde Plataforma y comprueba que WhatsApp desaparece (menú,
 * páginas y APIs en 404), que el tope de profesionales frena un alta con el
 * mensaje del plan, que lo ya activo se sigue editando, que «a medida» prende
 * un módulo suelto y que nadie más ve Plataforma. Al final deja el plan que
 * tenía. Con SHOTS_DIR guarda capturas a 1440 y 390.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { chromium, request } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3600";
const api = "/api/barberia/v1";
const shots = process.env.SHOTS_DIR;
const suf = randomUUID().slice(0, 6);
const checks = [];
let ip = 40;
const xff = () => `10.8.${Math.floor(ip / 250)}.${ip++ % 250}`;

async function pedir(ctx, ruta, method = "GET", data) {
  const r = await ctx.fetch(ruta, { method, ...(data !== undefined ? { data } : {}), maxRedirects: 0 });
  const texto = await r.text();
  let body = null;
  try { body = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: r.status(), body, texto };
}
async function ok(ctx, ruta, method, data) {
  const r = await pedir(ctx, ruta, method, data);
  assert.ok(r.status < 300, `${method ?? "GET"} ${ruta} → ${r.status} ${r.texto.slice(0, 200)}`);
  return r.body;
}
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}

const browser = await chromium.launch();
const contexto = await browser.newContext({ baseURL: base, extraHTTPHeaders: { origin: base, "x-forwarded-for": xff() } });
const login = await contexto.request.post("/api/auth/sign-in/email", { data: { email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD } });
assert.equal(login.status(), 200, "login del dueño");
const O = contexto.request;

async function captura(nombre, ruta) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  for (const [ancho, alto] of [[1440, 900], [390, 844]]) {
    const page = await contexto.newPage();
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto(ruta, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(shots, `${nombre}-${ancho}.png`), fullPage: true });
    await page.close();
  }
}
async function navHrefs(ruta = "/") {
  const page = await contexto.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ruta, { waitUntil: "load" });
    await page.waitForTimeout(1500);
  const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
  await page.close();
  return hrefs;
}

const inicial = await ok(O, "/api/plataforma");
const negocio = inicial.negocios[0];
const planOriginal = negocio.planId;
const extrasOriginales = negocio.extras;
const creados = [];

try {
  await test("Plataforma lista los 4 planes y el negocio", async () => {
    assert.deepEqual(inicial.planes.map((p) => p.id), ["basico", "medio", "profesional", "premium"]);
    assert.ok(negocio.id);
    await captura("plataforma", "/settings/plataforma");
    await captura("menu-premium", "/settings/whatsapp");
  });

  await test("nadie más ve Plataforma: sin sesión, 404", async () => {
    const anon = await request.newContext({ baseURL: base });
    assert.equal((await pedir(anon, "/api/plataforma")).status, 404);
    assert.equal((await pedir(anon, `/api/plataforma/negocios/${negocio.id}`, "PATCH", { planId: "premium" })).status, 404);
    await anon.dispose();
  });

  await test("a Básico: WhatsApp no existe (APIs 404, páginas 404, menú sin enlaces)", async () => {
    await ok(O, `/api/plataforma/negocios/${negocio.id}`, "PATCH", { planId: "basico", extras: [] });
    for (const ruta of ["/api/conversations", "/api/settings/whatsapp", "/api/quick-replies", "/api/settings/ai", "/api/conversations/unread"]) {
      const r = await pedir(O, ruta);
      assert.equal(r.status, 404, `${ruta} → ${r.status}`);
      assert.equal(r.texto, "", `${ruta} responde vacío`);
    }
    for (const ruta of ["/inbox", "/settings/whatsapp", "/agent", "/settings/templates"]) {
      assert.equal((await pedir(O, ruta)).status, 404, `página ${ruta}`);
    }
    const hrefs = await navHrefs("/settings/barberos");
    for (const h of ["/inbox", "/settings/whatsapp", "/settings/ai", "/agent", "/settings/templates", "/settings/quick-replies"]) {
      assert.ok(!hrefs.includes(h), `el menú no muestra ${h}`);
    }
    assert.ok(hrefs.includes("/settings/barberos"));
    assert.ok(hrefs.includes("/settings/plataforma"));
    await captura("menu-basico", "/settings/barberos");
  });

  await test("tope de profesionales: el alta activa se frena con el mensaje del plan", async () => {
    const cat = await ok(O, `${api}/professionals`);
    const activos = cat.professionals.filter((p) => p.active).length;
    const servicio = cat.services.find((s) => s.active);
    // Si hay menos de 3 activos, se llenan hasta el tope (y se desactivan al final).
    for (let i = activos; i < 3; i++) {
      const n = await ok(O, `${api}/professionals`, "POST", { name: `Barbero Plan ${suf} ${i}`, active: true, serviceIds: [servicio.id] });
      creados.push(n.id);
    }
    const r = await pedir(O, `${api}/professionals`, "POST", { name: `Barbero Plan ${suf} tope`, active: true, serviceIds: [servicio.id] });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "plan_limit");
    assert.equal(r.body.error.message, "Llegaste al máximo de profesionales de tu plan. Escribinos para ampliarlo.");
  });

  await test("lo ya activo se sigue editando aunque el negocio esté sobre el tope", async () => {
    const cat = await ok(O, `${api}/professionals`);
    const p = cat.professionals.find((x) => x.active);
    const servicios = cat.assignments.filter((a) => a.professionalId === p.id).map((a) => a.serviceId);
    await ok(O, `${api}/professionals/${p.id}`, "PATCH", { name: p.name, active: true, serviceIds: servicios, expectedVersion: p.version });
  });

  await test("«a medida»: prender la bandeja en Básico la hace aparecer", async () => {
    await ok(O, `/api/plataforma/negocios/${negocio.id}`, "PATCH", { extras: ["bandeja"] });
    assert.equal((await pedir(O, "/api/conversations")).status, 200);
    assert.equal((await pedir(O, "/api/settings/ai")).status, 404, "la IA sigue apagada");
    await ok(O, `/api/plataforma/negocios/${negocio.id}`, "PATCH", { extras: [] });
    assert.equal((await pedir(O, "/api/conversations")).status, 404);
  });

  await test("los cambios quedan en el registro de auditoría", async () => {
    const team = await ok(O, "/api/settings/team");
    const acciones = team.auditoria.map((a) => a.action);
    assert.ok(acciones.includes("plan.changed"), "plan.changed");
    assert.ok(acciones.includes("plan.modules_changed"), "plan.modules_changed");
  });
} finally {
  await ok(O, `/api/plataforma/negocios/${negocio.id}`, "PATCH", { planId: planOriginal, extras: extrasOriginales });
  if (creados.length) {
    const cat = await ok(O, `${api}/professionals`);
    for (const id of creados) {
      const p = cat.professionals.find((x) => x.id === id);
      const servicios = cat.assignments.filter((a) => a.professionalId === id).map((a) => a.serviceId);
      if (p) await ok(O, `${api}/professionals/${id}`, "PATCH", { name: p.name, active: false, serviceIds: servicios, expectedVersion: p.version });
    }
  }
  assert.equal((await ok(O, "/api/plataforma")).negocios[0].planId, planOriginal, "el plan quedó como estaba");
  await browser.close();
}

console.log(`Planes e2e OK (${checks.length}/${checks.length}):`);
for (const c of checks) console.log(`  ✓ ${c}`);
