/**
 * Parte 5 — La página pública de reservas de punta a punta (QA local).
 *
 *   OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3600 \
 *   NEGOCIO=principal SHOTS_DIR=… node scripts/e2e-barberia-reservas-web.mjs
 *
 * Como cliente, en un Chromium a 390 px y sin sesión: elige servicio, «El
 * primero libre», día y hora, deja nombre y celular y reserva. Comprueba en
 * el panel (con la sesión del dueño) que el turno entró por la página, con el
 * cliente reconocido por su celular. Después cambia el turno y lo cancela
 * desde su enlace. Por API: dos clientes por el mismo horario (el segundo
 * recibe «se acaba de ocupar»), enlaces y negocios inexistentes en 404, la
 * regla de las 2 horas si hoy queda un horario que la pruebe. Con SHOTS_DIR
 * guarda capturas a 390 y 1440.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { chromium, request } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3600";
const negocio = process.env.NEGOCIO ?? "principal";
const shots = process.env.SHOTS_DIR;
const pub = `/api/reservar/${negocio}`;
const suf = randomUUID().slice(0, 6);
const checks = [];
let ip = 60;
const xff = () => `10.9.${Math.floor(ip / 250)}.${ip++ % 250}`;
const celular = () => "0981" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

async function pedir(ctx, ruta, method = "GET", data) {
  const r = await ctx.fetch(ruta, { method, ...(data !== undefined ? { data } : {}), headers: { "x-forwarded-for": xff() }, maxRedirects: 0 });
  const texto = await r.text();
  let body = null;
  try { body = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: r.status(), body, texto };
}
async function ok(ctx, ruta, method, data) {
  const r = await pedir(ctx, ruta, method, data);
  assert.ok(r.status < 300, `${method ?? "GET"} ${ruta} → ${r.status} ${r.texto.slice(0, 300)}`);
  return r.body;
}
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); console.log("✓", nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}
async function captura(page, nombre) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${nombre}.png`), fullPage: true });
}
const hoyLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
const sumar = (dia, n) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);

const browser = await chromium.launch();
const anonimo = await request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base } });
const dueno = await request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base, "x-forwarded-for": xff() } });
const login = await dueno.post("/api/auth/sign-in/email", { data: { email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD } });
assert.equal(login.status(), 200, "login del dueño");

const cliente = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": xff() } });
const page = await cliente.newPage();
const nombre = `Prueba Web ${suf}`;
const tel = celular();
let enlace = "";
let bookingId = "";
let horaReservada = "";

try {
  await test("la página existe para el negocio y no para otros", async () => {
    assert.equal((await anonimo.get(`/reservar/${negocio}`)).status(), 200);
    assert.equal((await anonimo.get("/reservar/no-existe-" + suf)).status(), 404);
    assert.equal((await pedir(anonimo, `/api/reservar/no-existe-${suf}/horarios`, "POST", { serviceId: "x", from: hoyLocal(), to: hoyLocal() })).status, 404);
  });

  await test("como cliente: servicio, «El primero libre», día y hora, datos y reserva", async () => {
    await page.goto(`/reservar/${negocio}`);
    await page.getByRole("heading", { name: "¿Qué te vas a hacer?" }).waitFor();
    assert.ok(await page.getByText("Paso 1 de 4").isVisible());
    await page.getByRole("list", { name: "Servicios" }).getByRole("button").first().click();
    await captura(page, "reservar-1-servicio-390");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "¿Con quién?" }).waitFor();
    const primero = page.getByRole("list", { name: "Profesionales" }).getByRole("button").first();
    assert.match(await primero.innerText(), /El primero libre/);
    await primero.click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "¿Cuándo?" }).waitFor();
    await page.locator('[aria-busy="true"]').waitFor({ state: "detached" });
    // Un día que no sea hoy: el turno tiene que poder cambiarse (2 horas antes).
    const dias = page.getByRole("group", { name: "Días" }).getByRole("button");
    let elegido = false;
    for (let semana = 0; semana < 5 && !elegido; semana++) {
      const n = await dias.count();
      for (let i = 0; i < n; i++) {
        const d = dias.nth(i);
        if (await d.isDisabled() || /Hoy/.test(await d.innerText())) continue;
        await d.click();
        elegido = true;
        break;
      }
      if (!elegido) { await page.getByRole("button", { name: "Días siguientes" }).click(); await page.locator('[aria-busy="true"]').waitFor({ state: "detached" }); }
    }
    assert.ok(elegido, "hay algún día con horarios libres después de hoy");
    const horas = page.locator("section button[aria-pressed]");
    await horas.first().waitFor();
    horaReservada = await horas.first().innerText();
    await horas.first().click();
    await captura(page, "reservar-3-cuando-390");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "Tus datos" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Confirmar reserva" }).isDisabled(), true, "sin datos no se confirma");
    await page.getByLabel("Nombre").fill(nombre);
    await page.getByLabel("Celular (WhatsApp)").fill("0981 12");
    assert.equal(await page.getByRole("button", { name: "Confirmar reserva" }).isDisabled(), true, "celular incompleto");
    await page.getByLabel("Celular (WhatsApp)").fill(tel);
    await captura(page, "reservar-4-datos-390");
    await page.getByRole("button", { name: "Confirmar reserva" }).click();
    await page.getByRole("heading", { name: "¡Listo, Prueba!" }).waitFor();
    assert.ok(await page.getByText(horaReservada, { exact: false }).first().isVisible());
    enlace = decodeURIComponent(new URL(page.url()).pathname.split("/turno/")[1] ?? "");
    assert.ok(enlace.includes("."), "la dirección pasa a ser el enlace del turno");
    bookingId = enlace.split(".")[0];
    await captura(page, "reservar-5-listo-390");
  });

  await test("en el panel: entró por la página, con el cliente reconocido por su celular", async () => {
    const d = await ok(dueno, `/api/barberia/v1/bookings/${bookingId}`);
    assert.equal(d.booking.creationChannel, "web");
    assert.equal(d.booking.source, "manual");
    assert.equal(d.booking.status, "agendada");
    assert.equal(d.history[0].actorRole, "cliente_web");
    const clientes = await ok(dueno, `/api/barberia/v1/clients?q=${encodeURIComponent(nombre)}`);
    const c = (clientes.clients ?? clientes.contacts ?? clientes).find?.((x) => x.name === nombre);
    assert.ok(c, "el cliente quedó creado con su nombre");
    assert.equal(c.phone, "595" + tel.slice(1));
  });

  await test("el mismo celular vuelve a ser el mismo cliente", async () => {
    const { horarios } = await ok(anonimo, `${pub}/horarios`, "POST", { serviceId: (await primerServicio()).id, from: sumar(hoyLocal(), 1), to: sumar(hoyLocal(), 6) });
    const h = horarios.find((x) => x.startUtc !== undefined);
    assert.ok(h, "hay horarios para la segunda reserva");
    const visitante = randomUUID();
    const o = await ok(anonimo, `${pub}/ofertas`, "POST", { visitante, serviceId: (await primerServicio()).id, startUtc: h.startUtc });
    const r = await ok(anonimo, `${pub}/reservas`, "POST", { visitante, offerToken: o.offerToken, operationKey: randomUUID(), name: "Otro Nombre", phone: "+595 " + tel.slice(1) });
    const a = await ok(dueno, `/api/barberia/v1/bookings/${bookingId}`), b = await ok(dueno, `/api/barberia/v1/bookings/${r.turno.id}`);
    assert.equal(b.booking.contactId, a.booking.contactId);
    await ok(anonimo, `${pub}/turno/${r.enlace}/cancelar`, "POST", { visitante, operationKey: randomUUID(), expectedVersion: r.turno.version });
  });

  await test("«Tu turno»: cambiar día u hora desde el enlace", async () => {
    await page.getByRole("button", { name: "Cambiar o cancelar" }).click();
    await page.getByRole("heading", { name: "Tu turno" }).waitFor();
    await page.getByRole("button", { name: "Cambiar día u hora" }).click();
    await page.getByRole("heading", { name: "Elegí otro día u hora" }).waitFor();
    await page.locator('[aria-busy="true"]').waitFor({ state: "detached" });
    const dias = page.getByRole("group", { name: "Días" }).getByRole("button");
    const n = await dias.count();
    for (let i = n - 1; i >= 0; i--) { const d = dias.nth(i); if (!(await d.isDisabled()) && !/Hoy/.test(await d.innerText())) { await d.click(); break; } }
    const horas = page.locator("section button[aria-pressed]");
    await horas.last().waitFor();
    await horas.last().click();
    await page.getByRole("button", { name: "Confirmar cambio" }).click();
    await page.getByRole("heading", { name: "Turno cambiado" }).waitFor();
    const d = await ok(dueno, `/api/barberia/v1/bookings/${bookingId}`);
    assert.equal(d.booking.version, 2);
    assert.ok(d.history.some((e) => e.action === "rescheduled" && e.actorRole === "cliente_web"));
  });

  await test("«Tu turno»: cancelar desde el enlace, después de recargar", async () => {
    await page.goto(`/reservar/${negocio}/turno/${enlace}`);
    await page.getByRole("heading", { name: "Tu turno" }).waitFor();
    await captura(page, "reservar-6-tu-turno-390");
    await page.getByRole("button", { name: "Cancelar turno" }).click();
    await page.getByRole("button", { name: "Sí, cancelar" }).click();
    await page.getByRole("heading", { name: "Turno cancelado" }).waitFor();
    const d = await ok(dueno, `/api/barberia/v1/bookings/${bookingId}`);
    assert.equal(d.booking.status, "cancelada");
    // Volver al enlace muestra el turno cancelado, sin botones para operarlo.
    await page.goto(`/reservar/${negocio}/turno/${enlace}`);
    await page.getByRole("heading", { name: "Turno cancelado" }).waitFor();
  });

  await test("dos clientes por el mismo horario: el segundo recibe «se acaba de ocupar»", async () => {
    const s = await primerServicio();
    const { horarios } = await ok(anonimo, `${pub}/horarios`, "POST", { serviceId: s.id, from: sumar(hoyLocal(), 1), to: sumar(hoyLocal(), 6) });
    // Un horario con un solo profesional libre: dos reservas no caben.
    const h = horarios.find((x) => x.profesionales.length === 1) ?? horarios[0];
    const pro = h.profesionales[0].id;
    const [v1, v2] = [randomUUID(), randomUUID()];
    const o1 = await ok(anonimo, `${pub}/ofertas`, "POST", { visitante: v1, serviceId: s.id, professionalId: pro, startUtc: h.startUtc });
    const o2 = await ok(anonimo, `${pub}/ofertas`, "POST", { visitante: v2, serviceId: s.id, professionalId: pro, startUtc: h.startUtc });
    const datos1 = { visitante: v1, offerToken: o1.offerToken, operationKey: randomUUID(), name: "Cliente Uno", phone: celular() };
    const r1 = await ok(anonimo, `${pub}/reservas`, "POST", datos1);
    const r2 = await pedir(anonimo, `${pub}/reservas`, "POST", { visitante: v2, offerToken: o2.offerToken, operationKey: randomUUID(), name: "Cliente Dos", phone: celular() });
    assert.equal(r2.status, 409, r2.texto);
    assert.equal(r2.body.error.message, "Ese horario se acaba de ocupar. Elegí otro, por favor.");
    // La oferta de otro visitante no sirve.
    const robada = await pedir(anonimo, `${pub}/reservas`, "POST", { visitante: v2, offerToken: o1.offerToken, operationKey: randomUUID(), name: "Cliente Dos", phone: celular() });
    assert.equal(robada.status, 409);
    // Reintentar la misma reserva (se cortó la red) devuelve el mismo turno y el mismo enlace.
    const otra = await ok(anonimo, `${pub}/reservas`, "POST", datos1);
    assert.equal(otra.turno.id, r1.turno.id);
    assert.equal(otra.enlace, r1.enlace);
    await ok(anonimo, `${pub}/turno/${r1.enlace}/cancelar`, "POST", { visitante: v1, operationKey: randomUUID(), expectedVersion: r1.turno.version });
  });

  await test("enlaces falsos o de otro turno: 404", async () => {
    assert.equal((await pedir(anonimo, `${pub}/turno/${bookingId}.firmafalsa`)).status, 404);
    assert.equal((await pedir(anonimo, `${pub}/turno/sinpunto`)).status, 404);
    assert.equal((await anonimo.get(`/reservar/${negocio}/turno/${bookingId}.firmafalsa`)).status(), 404);
    assert.equal((await pedir(anonimo, `${pub}/turno/${bookingId}.firmafalsa/cancelar`, "POST", { visitante: randomUUID(), operationKey: randomUUID(), expectedVersion: 1 })).status, 404);
  });

  await test("la regla de las 2 horas (si hoy queda un horario que la pruebe)", async () => {
    const s = await primerServicio();
    const { horarios } = await ok(anonimo, `${pub}/horarios`, "POST", { serviceId: s.id, from: hoyLocal(), to: hoyLocal() });
    const pronto = horarios.find((h) => Date.parse(h.startUtc) - Date.now() < 110 * 60000);
    if (!pronto) { console.log("  (omitido: hoy no queda un horario dentro de 2 horas)"); return; }
    const v = randomUUID();
    const o = await ok(anonimo, `${pub}/ofertas`, "POST", { visitante: v, serviceId: s.id, startUtc: pronto.startUtc });
    const r = await ok(anonimo, `${pub}/reservas`, "POST", { visitante: v, offerToken: o.offerToken, operationKey: randomUUID(), name: "Cliente Apurado", phone: celular() });
    assert.equal(r.turno.puedeGestionar, false);
    const c = await pedir(anonimo, `${pub}/turno/${r.enlace}/cancelar`, "POST", { visitante: v, operationKey: randomUUID(), expectedVersion: r.turno.version });
    assert.equal(c.status, 409);
    assert.equal(c.body.error.code, "too_late");
    // Lo deja cancelado el negocio, como corresponde.
    await ok(dueno, `/api/barberia/v1/bookings/${r.turno.id}/cancel`, "POST", { expectedVersion: r.turno.version, operationKey: randomUUID(), reason: "Limpieza del e2e" });
  });

  await test("computadora: pasos plegados y resumen al costado", async () => {
    const pc = await browser.newPage({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { "x-forwarded-for": xff() } });
    await pc.goto(`${base}/reservar/${negocio}`);
    await pc.getByRole("list", { name: "Servicios" }).getByRole("button").first().click();
    await pc.getByRole("complementary", { name: "Resumen" }).getByRole("button", { name: "Continuar" }).click();
    await pc.getByRole("list", { name: "Profesionales" }).getByRole("button").first().click();
    await pc.getByRole("complementary", { name: "Resumen" }).getByRole("button", { name: "Continuar" }).click();
    await pc.getByRole("heading", { name: "¿Cuándo?" }).waitFor();
    await pc.locator('[aria-busy="true"]').waitFor({ state: "detached" });
    assert.ok(await pc.getByText("Servicio", { exact: true }).isVisible(), "el paso 1 quedó plegado");
    assert.equal(await pc.getByText("Paso 3 de 4").isVisible(), false, "la barra de pasos es del celular");
    if (shots) await pc.screenshot({ path: path.join(shots, "reservar-3-cuando-1440.png"), fullPage: true });
    await pc.close();
  });

  console.log(`\nOK — ${checks.length} comprobaciones`);
} finally {
  await browser.close();
}

async function primerServicio() {
  const cat = await ok(dueno, "/api/barberia/v1/professionals");
  return cat.services.find((s) => s.active && cat.assignments.some((a) => a.serviceId === s.id));
}
