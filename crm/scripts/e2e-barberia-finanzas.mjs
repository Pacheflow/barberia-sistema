/**
 * Parte 6 — Finanzas básicas de punta a punta (QA local).
 *
 *   DATABASE_URL=… OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3601 \
 *   NEGOCIO=principal node scripts/e2e-barberia-finanzas.mjs
 *
 * Comprueba: sin el módulo (Básico) Finanzas no existe; con él (Medio) el
 * dueño ve cobrado, gastos, ganancia y la caja; un cobro en efectivo suma a
 * la caja; un gasto en efectivo la descuenta y uno por transferencia no; la
 * misma clave no duplica; anular pide motivo y no borra; cerrar la caja pide
 * motivo si hay diferencia, rechaza una caja que otro ya cerró y abre la
 * siguiente con lo que quedó; Recepción no entra hasta que el dueño la
 * habilita y entonces carga gastos y cierra a ciegas, sin ver totales.
 *
 * Al terminar deja el plan y el ajuste del equipo como estaban, borra los
 * gastos y cierres que creó (solo QA: la app no los borra) y le quita el
 * acceso a la cuenta de Recepción de prueba. El cobro de prueba queda (los
 * cobros no se borran): es una atención de madrugada de días atrás.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const base = process.env.BASE_URL ?? "http://localhost:3601";
const negocio = process.env.NEGOCIO ?? "principal";
const db = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const V1 = "/api/barberia/v1";
const checks = [];
const suf = randomUUID().slice(0, 6);
let ip = 120;

async function api(ruta, { method = "GET", body, cookie } = {}) {
  const r = await fetch(base + ruta, {
    method,
    redirect: "manual",
    headers: { origin: base, "content-type": "application/json", "x-forwarded-for": `10.9.1.${ip++ % 250}`, cookie: cookie ?? "" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const texto = await r.text();
  let data = null;
  try { data = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: r.status, data, texto, headers: r.headers };
}
async function entrar(email, password) {
  const r = await api("/api/auth/sign-in/email", { method: "POST", body: { email, password } });
  assert.equal(r.status, 200, "login " + email);
  return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); console.log("✓", nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}
const esperar = async (fn, que, veces = 160, ms = 250) => {
  for (let i = 0; i < veces; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, ms)); }
  throw new Error("Tiempo agotado: " + que);
};
const n = (s) => BigInt(s);

const O = await entrar(process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD);
const ok = async (ruta, opciones = {}, cookie = O) => {
  const r = await api(ruta, { ...opciones, cookie });
  assert.ok(r.status < 300, `${opciones.method ?? "GET"} ${ruta} → ${r.status} ${r.texto.slice(0, 300)}`);
  return r.data;
};
const [{ id: org }] = await db`select id from organization where slug = ${negocio}`;
const [planAntes] = await db`select plan_id from organization_plan where organization_id = ${org}`;
const [polAntes] = await db`select reception_finance_entry from organization_team_setting where organization_id = ${org}`;
const usarPlan = async (plan, conModulo) => {
  await db`insert into organization_plan (organization_id, plan_id) values (${org}, ${plan}) on conflict (organization_id) do update set plan_id = ${plan}, updated_at = now()`;
  // La caché del plan dura 30 s.
  await esperar(async () => ((await api(`${V1}/finanzas`, { cookie: O })).status === 200) === conModulo, "la app ve el plan " + plan);
};
const resumen = async (cookie = O) => ok(`${V1}/finanzas?period=today`, {}, cookie);
const gastosCreados = [];
const cierresCreados = [];
const rec = { email: `recepcion.fin.${suf}@example.com`, password: `temp-${suf}-fin`, nueva: `propia-${suf}-fin` };
let R = "", recMemberId = null;

try {
  await test("sin el módulo (Básico) Finanzas no existe: ni API, ni página, ni el interruptor de Recepción", async () => {
    await usarPlan("basico", false);
    assert.equal((await api(`${V1}/finanzas`, { cookie: O })).status, 404);
    assert.equal((await api(`${V1}/finanzas/gastos`, { method: "POST", body: {}, cookie: O })).status, 404);
    assert.equal((await api("/finanzas", { cookie: O })).status, 404);
    assert.equal((await api("/api/settings/team/policy", { method: "PUT", body: { receptionFinanceEntry: true }, cookie: O })).status, 404);
    assert.equal((await ok("/api/settings/team")).finanzas, false);
  });

  let antes;
  await test("con el módulo (Medio) el dueño ve cobrado, gastos, ganancia y la caja", async () => {
    await usarPlan("medio", true);
    antes = await resumen();
    assert.equal(antes.modo, "total");
    assert.equal(antes.totales.ganancia, (n(antes.totales.cobrado) - n(antes.totales.gastos)).toString());
    assert.equal(antes.caja.expected, (n(antes.caja.opening) + n(antes.caja.cashIn) - n(antes.caja.cashOut)).toString());
    assert.deepEqual(antes.porMedio.map((m) => m.method), ["cash", "transfer", "card"]);
    assert.equal((await api("/finanzas", { cookie: O })).status, 200);
    assert.equal((await ok("/api/settings/team")).finanzas, true);
  });

  await test("un cobro en efectivo suma a lo cobrado y a la caja", async () => {
    const cat = await ok(`${V1}/professionals`);
    const pro = cat.professionals.find((p) => p.active);
    const servicio = cat.services.find((s) => s.active && cat.assignments.some((a) => a.professionalId === pro.id && a.serviceId === s.id));
    assert.ok(pro && servicio, "hay un profesional con un servicio");
    // Madrugada de días atrás: no choca con turnos reales.
    const dias = 2 + Math.floor(Math.random() * 20), min = Math.floor(Math.random() * 120);
    const inicio = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - dias, 5, min));
    const fin = new Date(+inicio + 20 * 60000);
    const w = await ok(`${V1}/walk-ins`, { method: "POST", body: { mode: "completed", professionalId: pro.id, serviceId: servicio.id, contactId: null, actualStartedAt: inicio.toISOString(), actualEndedAt: fin.toISOString(), priceAmount: "45000", countsAsHaircut: true, reason: "Prueba de finanzas", operationKey: randomUUID() } });
    const b = w.bookings[0];
    await ok(`${V1}/bookings/${b.id}/payment`, { method: "POST", body: { expectedVersion: b.version, amount: "45000", method: "cash", paidAt: new Date().toISOString(), adjustmentReason: "", operationKey: randomUUID() } });
    const d = await resumen();
    assert.equal(d.caja.cashIn, (n(antes.caja.cashIn) + 45000n).toString());
    assert.equal(d.caja.cashInCount, antes.caja.cashInCount + 1);
    assert.equal(d.caja.expected, (n(antes.caja.expected) + 45000n).toString());
    assert.equal(d.totales.cobrado, (n(antes.totales.cobrado) + 45000n).toString());
    assert.equal(d.porMedio[0].amount, (n(antes.porMedio[0].amount) + 45000n).toString());
    assert.ok(d.porProfesional.some((p) => p.professionalId === pro.id && n(p.amount) >= 45000n));
    antes = d;
  });

  let gEfectivo, gTransf;
  await test("los gastos: valida, la misma clave no duplica, el efectivo baja la caja y la transferencia no", async () => {
    for (const malo of [{ amount: "0", category: "productos", method: "cash" }, { amount: "1000", category: "comida", method: "cash" }, { amount: "180.000", category: "productos", method: "cash" }]) {
      assert.equal((await api(`${V1}/finanzas/gastos`, { method: "POST", body: { ...malo, operationKey: randomUUID() }, cookie: O })).status, 422, JSON.stringify(malo));
    }
    const clave = randomUUID();
    const cuerpo = { amount: "30000", category: "productos", detail: `Cera QA ${suf}`, method: "cash", operationKey: clave };
    const a = await api(`${V1}/finanzas/gastos`, { method: "POST", body: cuerpo, cookie: O });
    assert.equal(a.status, 201, a.texto);
    const b = await api(`${V1}/finanzas/gastos`, { method: "POST", body: cuerpo, cookie: O });
    assert.equal(b.status, 200);
    assert.equal(b.data.gasto.id, a.data.gasto.id);
    assert.equal((await api(`${V1}/finanzas/gastos`, { method: "POST", body: { ...cuerpo, amount: "31000" }, cookie: O })).status, 422, "otra carga con la misma clave");
    gEfectivo = a.data.gasto;
    gastosCreados.push(gEfectivo.id);
    gTransf = (await ok(`${V1}/finanzas/gastos`, { method: "POST", body: { amount: "10000", category: "servicios", detail: "Luz QA", method: "other", operationKey: randomUUID() } })).gasto;
    gastosCreados.push(gTransf.id);
    const d = await resumen();
    assert.equal(d.totales.gastos, (n(antes.totales.gastos) + 40000n).toString());
    assert.equal(d.totales.cantidadGastos, antes.totales.cantidadGastos + 2);
    assert.equal(d.totales.ganancia, (n(d.totales.cobrado) - n(d.totales.gastos)).toString());
    assert.equal(d.caja.cashOut, (n(antes.caja.cashOut) + 30000n).toString(), "solo el de efectivo");
    assert.equal(d.caja.expected, (n(antes.caja.expected) - 30000n).toString());
    const fila = d.gastos.find((g) => g.id === gEfectivo.id);
    assert.equal(fila.createdByName.length > 0, true);
    assert.equal(fila.detail, `Cera QA ${suf}`);
    antes = d;
  });

  await test("anular pide motivo, no borra y deja de sumar", async () => {
    assert.equal((await api(`${V1}/finanzas/gastos/${gTransf.id}/anular`, { method: "POST", body: { reason: " " }, cookie: O })).status, 422);
    await ok(`${V1}/finanzas/gastos/${gTransf.id}/anular`, { method: "POST", body: { reason: "Prueba: se cargó de más" } });
    assert.equal((await api(`${V1}/finanzas/gastos/${gTransf.id}/anular`, { method: "POST", body: { reason: "otra vez" }, cookie: O })).status, 409);
    assert.equal((await api(`${V1}/finanzas/gastos/gx_no_existe/anular`, { method: "POST", body: { reason: "x" }, cookie: O })).status, 404);
    const d = await resumen();
    const fila = d.gastos.find((g) => g.id === gTransf.id);
    assert.equal(fila.status, "voided");
    assert.equal(fila.voidReason, "Prueba: se cargó de más");
    assert.equal(d.totales.gastos, (n(antes.totales.gastos) - 10000n).toString());
    antes = d;
  });

  await test("cerrar la caja: motivo si hay diferencia, caja vieja rechazada y la siguiente abre con lo que quedó", async () => {
    const caja = antes.caja;
    const contado = n(caja.expected) > 1000n ? (n(caja.expected) - 1000n).toString() : (n(caja.expected) + 1000n).toString();
    const cuerpo = { counted: contado, withdrawn: "0", openedAt: caja.openedAt, operationKey: randomUUID() };
    const sinMotivo = await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: cuerpo, cookie: O });
    assert.equal(sinMotivo.status, 422);
    assert.equal(sinMotivo.data.error.code, "reason_required");
    assert.equal((await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { ...cuerpo, withdrawn: (n(contado) + 1n).toString() }, cookie: O })).status, 422, "sacar más de lo contado");
    assert.equal((await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { ...cuerpo, reason: "x", openedAt: "2020-01-01T00:00:00.000Z" }, cookie: O })).status, 409, "caja que ya no está abierta");
    const sacar = n(contado) >= 500n ? "500" : "0";
    const r = await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { ...cuerpo, withdrawn: sacar, reason: "Prueba QA: vuelto" }, cookie: O });
    assert.equal(r.status, 201, r.texto);
    cierresCreados.push(r.data.cierre.id);
    assert.equal(r.data.cierre.expected, caja.expected);
    assert.equal(r.data.cierre.difference, (n(contado) - n(caja.expected)).toString());
    assert.equal(r.data.cierre.remaining, (n(contado) - n(sacar)).toString());
    const repetido = await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { ...cuerpo, withdrawn: sacar, reason: "Prueba QA: vuelto" }, cookie: O });
    assert.equal(repetido.data.cierre.id, r.data.cierre.id, "la misma clave devuelve el mismo cierre");
    assert.equal((await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { ...cuerpo, reason: "x", operationKey: randomUUID() }, cookie: O })).status, 409, "la caja vieja ya está cerrada");
    const d = await resumen();
    assert.equal(d.caja.openedAt, r.data.cierre.closedAt);
    assert.equal(d.caja.primera, false);
    assert.equal(d.caja.opening, r.data.cierre.remaining);
    assert.equal(d.caja.cashIn, "0");
    assert.equal(d.caja.cashOut, "0");
    assert.equal(d.caja.expected, r.data.cierre.remaining);
    assert.equal(d.cierres[0].id, r.data.cierre.id);
    assert.equal(d.cierres[0].reason, "Prueba QA: vuelto");
    assert.equal(d.cierres[0].blind, false);
    antes = d;
  });

  await test("Recepción no entra a Finanzas hasta que el dueño la habilita", async () => {
    await ok("/api/settings/team", { method: "POST", body: { name: `Recepción Finanzas ${suf}`, email: rec.email, password: rec.password, role: "recepcion" } });
    recMemberId = (await ok("/api/settings/team")).members.find((m) => m.email === rec.email).id;
    R = await entrar(rec.email, rec.password);
    await ok("/api/account/password", { method: "POST", body: { currentPassword: rec.password, newPassword: rec.nueva } }, R);
    // Cambiar la contraseña cierra las sesiones: se vuelve a entrar con la nueva.
    R = await entrar(rec.email, rec.nueva);
    await ok("/api/settings/team/policy", { method: "PUT", body: { receptionFinanceEntry: false } });
    assert.equal((await api(`${V1}/finanzas`, { cookie: R })).status, 404);
    assert.equal((await api("/finanzas", { cookie: R })).status, 404);
    assert.equal((await api("/api/settings/team/policy", { method: "PUT", body: { receptionFinanceEntry: true }, cookie: R })).status, 403, "Recepción no se habilita sola");
  });

  await test("habilitada, Recepción carga gastos y ve solo los suyos de hoy, sin totales ni caja", async () => {
    await ok("/api/settings/team/policy", { method: "PUT", body: { receptionFinanceEntry: true } });
    const v = await ok(`${V1}/finanzas`, {}, R);
    assert.equal(v.modo, "carga");
    assert.equal(v.totales, undefined);
    assert.deepEqual(Object.keys(v.caja).sort(), ["openedAt", "primera"]);
    assert.deepEqual(v.gastos, []);
    assert.equal((await api("/finanzas", { cookie: R })).status, 200);
    const g = (await ok(`${V1}/finanzas/gastos`, { method: "POST", body: { amount: "12000", category: "limpieza", detail: "Lavandina QA", method: "cash", operationKey: randomUUID() } }, R)).gasto;
    gastosCreados.push(g.id);
    const despues = await ok(`${V1}/finanzas`, {}, R);
    assert.deepEqual(despues.gastos.map((x) => x.id), [g.id], "solo el suyo, no los del dueño");
    assert.equal((await api(`${V1}/finanzas/gastos/${g.id}/anular`, { method: "POST", body: { reason: "x" }, cookie: R })).status, 404, "anular es del dueño");
    const { auditoria } = await ok("/api/settings/team");
    assert.ok(auditoria.some((a) => a.action === "team.policy_changed" && a.detail.receptionFinanceEntry === true));
  });

  await test("Recepción cierra la caja a ciegas: no se le pide motivo y no ve la diferencia; el dueño sí", async () => {
    const v = await ok(`${V1}/finanzas`, {}, R);
    const r = await api(`${V1}/finanzas/caja/cerrar`, { method: "POST", body: { counted: "7000", withdrawn: "0", openedAt: v.caja.openedAt, operationKey: randomUUID() }, cookie: R });
    assert.equal(r.status, 201, r.texto);
    cierresCreados.push(r.data.cierre.id);
    assert.deepEqual(Object.keys(r.data.cierre).sort(), ["closedAt", "id", "remaining"]);
    const d = await resumen();
    const c = d.cierres.find((x) => x.id === r.data.cierre.id);
    assert.equal(c.blind, true);
    // Debía haber = lo que quedó del cierre del dueño − el gasto en efectivo de Recepción.
    assert.equal(c.expected, (n(antes.caja.expected) - 12000n).toString());
    assert.equal(c.difference, (7000n - n(c.expected)).toString());
  });

  console.log(JSON.stringify({ suite: "parte6-finanzas", passed: checks.length, checks }, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  // Deja el negocio de QA como estaba (solo QA: la app no borra gastos ni cierres).
  if (cierresCreados.length) await db`delete from barber_cash_close where organization_id = ${org} and id in ${db(cierresCreados)}`;
  if (gastosCreados.length) await db`delete from barber_expense where organization_id = ${org} and id in ${db(gastosCreados)}`;
  if (recMemberId) await api(`/api/settings/team/${recMemberId}`, { method: "PATCH", body: { acceso: "quitar" }, cookie: O }).catch(() => {});
  if (polAntes) await db`update organization_team_setting set reception_finance_entry = ${polAntes.reception_finance_entry} where organization_id = ${org}`;
  else await db`update organization_team_setting set reception_finance_entry = false where organization_id = ${org}`;
  if (planAntes) await db`update organization_plan set plan_id = ${planAntes.plan_id}, updated_at = now() where organization_id = ${org}`;
  await db.end();
}
