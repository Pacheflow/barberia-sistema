/**
 * Parte 3 — Roles de punta a punta contra un servidor real (QA local).
 *
 *   OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3600 node scripts/e2e-barberia-roles.mjs
 *
 * Crea una cuenta de Recepción y una de Profesional (vinculada a un perfil
 * nuevo) y comprueba en el servidor: contraseña temporal obligatoria,
 * permisos por API, alcance del profesional (reserva solo para sí, busca
 * clientes sin ver la lista, lo ajeno es 404, la grilla de los demás como
 * «Ocupado»), acceso quitado / profesional desactivado y el registro de
 * auditoría de cada acción.
 *
 * Cada inicio de sesión manda su propio `x-forwarded-for`: el límite de 10
 * intentos por IP cada 10 minutos es por IP y este script entra 8 veces.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3600";
const api = "/api/barberia/v1";
const suf = randomUUID().slice(0, 6);
const checks = [];
let ip = 10;

async function entrar(email, password) {
  const ctx = await request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base, "x-forwarded-for": `10.9.${Math.floor(ip / 250)}.${ip++ % 250}` } });
  const r = await ctx.post("/api/auth/sign-in/email", { data: { email, password } });
  return { ctx, status: r.status(), body: await r.json().catch(() => ({})) };
}
async function pedir(ctx, path, method = "GET", data) {
  const r = await ctx.fetch(path, { method, ...(data !== undefined ? { data } : {}), maxRedirects: 0 });
  let body = null;
  try { body = await r.json(); } catch { /* sin JSON */ }
  return { status: r.status(), body, location: r.headers()["location"] };
}
async function ok(ctx, path, method, data) {
  const r = await pedir(ctx, path, method, data);
  assert.ok(r.status < 300, `${method ?? "GET"} ${path} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}
const dia = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date(Date.now() + n * 86400000));

const owner = await entrar(process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD);
assert.equal(owner.status, 200, "login del dueño");
const O = owner.ctx;
const rec = { email: `recepcion.${suf}@example.com`, password: `temp-${suf}-rec`, nueva: `propia-${suf}-rec` };
const pro = { email: `profesional.${suf}@example.com`, password: `temp-${suf}-pro`, nueva: `propia-${suf}-pro` };
let R, P, perfil, servicio, cliente, turnoMio, turnoAjeno;

try {
  await test("el dueño crea un perfil y las cuentas de Recepción y Profesional", async () => {
    const cat = await ok(O, `${api}/professionals`);
    servicio = cat.services.find((s) => s.active && Number(s.priceAmount) > 0) ?? cat.services.find((s) => s.active);
    const nuevo = await ok(O, `${api}/professionals`, "POST", { name: `Pro Roles ${suf}`, serviceIds: [servicio.id] });
    perfil = nuevo.professionals.find((p) => p.id === nuevo.id);
    await ok(O, "/api/settings/team/policy", "PUT", { professionalsSeeOthers: false });
    await ok(O, "/api/settings/team", "POST", { name: `Recepción ${suf}`, email: rec.email, password: rec.password, role: "recepcion" });
    await ok(O, "/api/settings/team", "POST", { name: `Profesional ${suf}`, email: pro.email, password: pro.password, role: "profesional", professionalId: perfil.id });
    const equipo = await ok(O, "/api/settings/team");
    assert.ok(equipo.members.find((m) => m.email === rec.email && m.role === "recepcion" && m.mustChangePassword));
    assert.ok(equipo.members.find((m) => m.email === pro.email && m.role === "profesional" && m.professional?.id === perfil.id));
  });

  await test("contraseña temporal: hasta cambiarla, ni APIs ni páginas", async () => {
    const r = await entrar(rec.email, rec.password);
    assert.equal(r.status, 200);
    R = r.ctx;
    const a = await pedir(R, `${api}/bookings?from=${dia(0)}&to=${dia(0)}`);
    assert.equal(a.status, 403);
    assert.equal(a.body.error.code, "password_change_required");
    const p = await pedir(R, "/bookings");
    assert.ok([303, 307, 308].includes(p.status) && p.location?.includes("/cambiar-contrasena"), `página → ${p.status} ${p.location}`);
    await ok(R, "/api/account/password", "POST", { currentPassword: rec.password, newPassword: rec.nueva });
    assert.equal((await pedir(R, `${api}/bookings?from=${dia(0)}&to=${dia(0)}`)).status, 200);
  });

  await test("Recepción: agenda y Bandeja sí; configuración, números del negocio y usuarios no", async () => {
    for (const [path, method, data] of [["/api/settings/whatsapp"], ["/api/settings/ai"], [`${api}/summary?period=today`], ["/api/settings/team"], [`${api}/schedules`, "PUT", {}], ["/api/settings/team/policy", "PUT", { professionalsSeeOthers: true }]]) {
      assert.equal((await pedir(R, path, method, data)).status, 403, `${path} debería ser 403`);
    }
    assert.equal((await pedir(R, "/api/conversations")).status, 200);
    assert.equal((await pedir(R, "/api/contacts")).status, 200);
    assert.equal((await pedir(R, "/settings/whatsapp")).status, 404);
  });

  await test("Profesional: cambia la contraseña y no ve WhatsApp ni la lista de clientes", async () => {
    const r = await entrar(pro.email, pro.password);
    P = r.ctx;
    await ok(P, "/api/account/password", "POST", { currentPassword: pro.password, newPassword: pro.nueva });
    for (const path of ["/api/conversations", "/api/conversations/unread", "/api/templates", "/api/settings/whatsapp", `/api/contacts/x`, "/api/pipeline/board"]) {
      assert.equal((await pedir(P, path)).status, 403, `${path} debería ser 403`);
    }
    assert.equal((await pedir(P, "/inbox")).status, 404);
    const mios = await ok(P, "/api/contacts");
    assert.equal(mios.contacts.length, 0, "todavía no atendió a nadie");
  });

  await test("Profesional: busca clientes por teléfono sin ver la lista (mínimo 3, hasta 10, solo nombre y teléfono)", async () => {
    const todos = await ok(O, `${api}/clients?q=`);
    const conTel = todos.contacts.find((c) => (c.phone ?? "").replace(/\D/g, "").length >= 6);
    assert.ok(conTel, "hace falta algún cliente con teléfono");
    const corta = await ok(P, `${api}/clients?q=${encodeURIComponent((conTel.phone ?? "").replace(/\D/g, "").slice(0, 2))}`);
    assert.deepEqual(corta.contacts, []);
    assert.equal(corta.minimo, 3);
    assert.deepEqual((await ok(P, `${api}/clients?q=`)).contacts, []);
    const digitos = (conTel.phone ?? "").replace(/\D/g, "").slice(-6);
    const r = await ok(P, `${api}/clients?q=${encodeURIComponent(digitos)}`);
    assert.ok(r.contacts.length >= 1 && r.contacts.length <= 10);
    for (const c of r.contacts) assert.deepEqual(Object.keys(c).sort(), ["id", "name", "phone"]);
    cliente = (await ok(P, `${api}/clients`, "POST", { name: `Cliente Roles ${suf}`, phone: "" }, 201)).contact;
  });

  await test("Profesional: reserva solo para sí; pedir otro profesional es 404", async () => {
    let opcion, dia0;
    for (let n = 1; n <= 7 && !opcion; n++) {
      dia0 = dia(n);
      const disp = await ok(P, `${api}/availability`, "POST", { serviceId: servicio.id, from: dia0, to: dia0 });
      opcion = disp.options[0];
    }
    assert.ok(opcion, "no hay horarios libres en la semana");
    assert.ok(opcion.professionals.every((p) => p.id === perfil.id));
    const otro = (await ok(O, `${api}/professionals`)).professionals.find((p) => p.active && p.id !== perfil.id);
    assert.equal((await pedir(P, `${api}/availability`, "POST", { serviceId: servicio.id, professionalId: otro.id, from: dia0, to: dia0 })).status, 404);
    const oferta = await ok(P, `${api}/offers`, "POST", { serviceId: servicio.id, startUtc: opcion.startUtc });
    const hecho = await ok(P, `${api}/bookings`, "POST", { contactId: cliente.id, offerToken: oferta.offerToken, operationKey: randomUUID() });
    turnoMio = hecho.bookings[0];
    assert.equal(turnoMio.professionalId, perfil.id);
    const mios = await ok(P, "/api/contacts");
    assert.deepEqual(mios.contacts.map((c) => c.id), [cliente.id]);
  });

  await test("Profesional: lo ajeno no existe (404) y la agenda le llega recortada", async () => {
    const semana = await ok(O, `${api}/bookings?from=${dia(-3)}&to=${dia(3)}`);
    turnoAjeno = semana.bookings.find((b) => b.kind === "session" && b.professionalId && b.professionalId !== perfil.id);
    assert.ok(turnoAjeno, "hace falta algún turno de otro profesional");
    assert.equal((await pedir(P, `${api}/bookings/${turnoAjeno.id}`)).status, 404);
    assert.equal((await pedir(P, `${api}/bookings/${turnoAjeno.id}/cancel`, "POST", { expectedVersion: turnoAjeno.version, operationKey: randomUUID() })).status, 404);
    const suya = await ok(P, `${api}/bookings?from=${dia(-3)}&to=${dia(3)}`);
    assert.ok(suya.bookings.every((b) => b.professionalId === perfil.id));
    assert.equal((await pedir(P, `${api}/blocks`, "POST", { target: "selected", professionalIds: [perfil.id], startUtc: new Date(Date.now() + 86400000).toISOString(), endUtc: new Date(Date.now() + 90000000).toISOString(), reason: "", operationKey: randomUUID() })).status, 403);
  });

  await test("con «ver la grilla de los demás», los turnos ajenos llegan como «Ocupado» sin datos del cliente", async () => {
    await ok(O, "/api/settings/team/policy", "PUT", { professionalsSeeOthers: true });
    const r = await ok(P, `${api}/bookings?from=${dia(-3)}&to=${dia(3)}`);
    const ajenos = r.bookings.filter((b) => b.professionalId !== perfil.id);
    assert.ok(ajenos.length > 0);
    for (const b of ajenos) {
      assert.equal(b.kind, "block");
      assert.equal(b.notes, "Ocupado");
      assert.equal(b.contactName, null);
      assert.equal(b.contactPhone, null);
      assert.equal(b.serviceNameSnapshot, null);
      assert.equal(b.priceAmountSnapshot, null);
      assert.match(b.id, /^oculto_/);
    }
    await ok(O, "/api/settings/team/policy", "PUT", { professionalsSeeOthers: false });
  });

  await test("profesional desactivado: pierde el acceso en el pedido siguiente; reactivado, vuelve", async () => {
    const editar = async (active) => {
      const p = (await ok(O, `${api}/professionals`)).professionals.find((x) => x.id === perfil.id);
      const servicios = (await ok(O, `${api}/professionals`)).assignments.filter((a) => a.professionalId === perfil.id).map((a) => a.serviceId);
      await ok(O, `${api}/professionals/${perfil.id}`, "PATCH", { name: p.name, active, serviceIds: servicios, expectedVersion: p.version });
    };
    await editar(false);
    assert.equal((await pedir(P, `${api}/bookings?from=${dia(0)}&to=${dia(0)}`)).status, 401);
    const bloqueado = await entrar(pro.email, pro.nueva);
    assert.equal(bloqueado.status, 403);
    assert.match(bloqueado.body.message ?? "", /perfil de profesional está desactivado/);
    const equipo = await ok(O, "/api/settings/team");
    assert.equal(equipo.members.find((m) => m.email === pro.email).sinAcceso, "Perfil de profesional desactivado");
    await editar(true);
    const otraVez = await entrar(pro.email, pro.nueva);
    assert.equal(otraVez.status, 200);
    P = otraVez.ctx;
    assert.equal((await pedir(P, `${api}/bookings?from=${dia(0)}&to=${dia(0)}`)).status, 200);
  });

  await test("quitar acceso y regenerar contraseña", async () => {
    const id = (await ok(O, "/api/settings/team")).members.find((m) => m.email === rec.email).id;
    await ok(O, `/api/settings/team/${id}`, "PATCH", { acceso: "quitar" });
    assert.equal((await pedir(R, "/api/conversations")).status, 401);
    assert.equal((await entrar(rec.email, rec.nueva)).status, 403);
    await ok(O, `/api/settings/team/${id}`, "PATCH", { acceso: "restaurar" });
    const de = await entrar(rec.email, rec.nueva);
    assert.equal(de.status, 200);
    const temporal = `nueva-temp-${suf}`;
    await ok(O, `/api/settings/team/${id}/password`, "POST", { password: temporal });
    assert.equal((await pedir(de.ctx, "/api/conversations")).status, 401, "las sesiones abiertas se cierran");
    assert.equal((await entrar(rec.email, rec.nueva)).status, 401, "la contraseña anterior ya no vale");
    const t = await entrar(rec.email, temporal);
    assert.equal(t.status, 200);
    assert.equal((await pedir(t.ctx, "/api/conversations")).body.error.code, "password_change_required");
  });

  await test("cada acción de usuarios quedó en el registro de auditoría", async () => {
    const { auditoria } = await ok(O, "/api/settings/team");
    const de = (email) => auditoria.filter((a) => (a.targetLabel ?? "").includes(email)).map((a) => a.action);
    const recA = de(rec.email), proA = de(pro.email);
    for (const accion of ["user.created", "user.password_changed", "user.access_removed", "user.access_restored", "user.password_reset"]) assert.ok(recA.includes(accion), `recepción: falta ${accion}`);
    for (const accion of ["user.created", "user.professional_linked", "user.password_changed", "user.access_removed", "user.access_restored"]) assert.ok(proA.includes(accion), `profesional: falta ${accion}`);
    assert.ok(auditoria.some((a) => a.action === "team.policy_changed"));
    const quitado = auditoria.find((a) => a.action === "user.access_removed" && (a.targetLabel ?? "").includes(pro.email));
    assert.equal(quitado.detail.motivo, "Perfil de profesional desactivado");
  });

  // Limpieza: el turno de prueba se cancela y el perfil queda inactivo.
  await ok(P, `${api}/bookings/${turnoMio.id}/cancel`, "POST", { expectedVersion: turnoMio.version, operationKey: randomUUID(), reason: "Prueba de roles" });
  const cat = await ok(O, `${api}/professionals`);
  const p = cat.professionals.find((x) => x.id === perfil.id);
  await ok(O, `${api}/professionals/${perfil.id}`, "PATCH", { name: p.name, active: false, serviceIds: cat.assignments.filter((a) => a.professionalId === perfil.id).map((a) => a.serviceId), expectedVersion: p.version });
  console.log(JSON.stringify({ suite: "parte3-roles", passed: checks.length, checks, cuentas: { recepcion: rec.email, profesional: pro.email, perfil: perfil?.id } }, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
