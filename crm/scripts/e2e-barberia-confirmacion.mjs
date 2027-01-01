/**
 * Parte 5 — La confirmación de turnos por WhatsApp, de punta a punta (QA local).
 *
 *   DATABASE_URL=… OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3601 \
 *   NEGOCIO=principal node scripts/e2e-barberia-confirmacion.mjs
 *
 * Necesita la app con el WhatsApp simulado (WA_MOCK_ENABLED=true,
 * META_GRAPH_BASE_URL → /api/dev/wa-mock/graph, META_APP_SECRET para firmar el
 * webhook). Conecta un número ficticio al negocio de QA y al terminar deja el
 * plan, la conexión, la plantilla y el ajuste como estaban; cancela los turnos
 * que reservó. Tarda unos dos minutos: el envío corre una vez por minuto.
 *
 * Comprueba: la tarjeta existe con el módulo y no sin él; al conectar el número
 * se le pide la plantilla a Meta con los dos botones; el ajuste valida 2/24/48;
 * con la plantilla aprobada sale el pedido solo, una vez, con los botones
 * firmados; la agenda muestra «Esperando respuesta»; «Confirmo» marca la
 * asistencia (sin pasar por la IA) y responde; un botón repetido, uno ya
 * contestado y uno falsificado no cambian nada; «Necesito cambiar» manda el
 * enlace del turno.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const base = process.env.BASE_URL ?? "http://localhost:3601";
const negocio = process.env.NEGOCIO ?? "principal";
const db = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const checks = [];
const suf = randomUUID().slice(0, 6);
const PHONE_ID = "qa-conf-" + suf;
const WABA = "qa-conf-waba-" + suf;
const PLANTILLA = "confirmacion_turno";
let cookie = "";
let ip = 60;

async function api(ruta, { method = "GET", body, headers = {} } = {}) {
  const r = await fetch(base + ruta, {
    method,
    headers: { origin: base, "content-type": "application/json", "x-forwarded-for": `10.9.0.${ip++ % 250}`, cookie, ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const texto = await r.text();
  let data = null;
  try { data = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: r.status, data, texto, headers: r.headers };
}
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); console.log("✓", nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}
const esperar = async (fn, que, veces = 60, ms = 250) => {
  for (let i = 0; i < veces; i++) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, ms)); }
  throw new Error("Tiempo agotado: " + que);
};
const outbox = async () => (await api("/api/dev/wa-mock/outbox")).data.outbox;
const vaciarOutbox = () => api("/api/dev/wa-mock/outbox", { method: "DELETE" });
const tocar = (telefono, texto, payload, replyTo, waMessageId = "wamid.qa-conf." + randomUUID()) =>
  api("/api/dev/wa-mock/inbound", { method: "POST", body: { phoneNumberId: PHONE_ID, from: telefono, name: "Cliente QA", waMessageId, type: "button", button: { text: texto, payload }, ...(replyTo ? { replyTo } : {}) } });

// --- preparación ---
const login = await api("/api/auth/sign-in/email", { method: "POST", body: { email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD } });
assert.equal(login.status, 200, "login del dueño");
cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
const [{ id: org }] = await db`select id from organization where slug = ${negocio}`;
const [planAntes] = await db`select plan_id from organization_plan where organization_id = ${org}`;
const [credAntes] = await db`select phone_number_id from meta_credentials where organization_id = ${org}`;
assert.ok(!credAntes, "el negocio de QA ya tiene un número conectado: no se toca");
const [tplAntes] = await db`select id from template where organization_id = ${org} and name = ${PLANTILLA}`;
assert.ok(!tplAntes, "el negocio de QA ya tiene la plantilla de confirmación: no se toca");
const [polAntes] = await db`select enabled, hours_before from barber_confirmation_policy where organization_id = ${org}`;
const usarPlan = async (plan, conModulo) => {
  await db`insert into organization_plan (organization_id, plan_id) values (${org}, ${plan}) on conflict (organization_id) do update set plan_id = ${plan}, updated_at = now()`;
  // La caché del plan dura 30 s: se espera a que la app vea el cambio.
  await esperar(async () => ((await api("/api/settings/whatsapp/confirmacion")).status === 200) === conModulo, "la app ve el plan " + plan, 160);
};
const turnos = [];

/** Reserva desde la página un horario dentro de las próximas 48 h, a más de 2 h. */
async function reservar(telefono, nombre) {
  const pub = `/api/reservar/${negocio}`;
  const servicio = (await db`select s.id from service s where s.organization_id = ${org} and s.active order by s.created_at limit 1`)[0]?.id;
  assert.ok(servicio, "el negocio de QA tiene servicios");
  const dia = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date(ms));
  const horarios = (await api(`${pub}/horarios`, { method: "POST", body: { serviceId: servicio, from: dia(Date.now()), to: dia(Date.now() + 2 * 86400000) } })).data.horarios;
  const libre = horarios.find(h => Date.parse(h.startUtc) > Date.now() + 3 * 3600000 && Date.parse(h.startUtc) < Date.now() + 47 * 3600000);
  assert.ok(libre, "hay un horario libre en las próximas 48 horas");
  const visitante = randomUUID();
  const oferta = await api(`${pub}/ofertas`, { method: "POST", body: { visitante, serviceId: servicio, startUtc: libre.startUtc } });
  assert.equal(oferta.status, 201, oferta.texto.slice(0, 200));
  const r = await api(`${pub}/reservas`, { method: "POST", body: { visitante, offerToken: oferta.data.offerToken, operationKey: randomUUID(), name: nombre, phone: "+" + telefono } });
  assert.equal(r.status, 201, r.texto.slice(0, 200));
  turnos.push({ id: r.data.turno.id, enlace: r.data.enlace });
  // Reservado «hace días»: si no, ya tiene su confirmación al reservar y no le toca el pedido.
  // Solo QA: la base exige pasar por un comando para tocar un turno.
  await db.begin(async tx => {
    await tx`select set_config('barberia.command_v2', 'on', true)`;
    await tx`update booking set created_at = scheduled_at - interval '72 hours' where id = ${r.data.turno.id}`;
  });
  return { id: r.data.turno.id, enlace: r.data.enlace };
}
const pedidoDe = async (id) => (await db`select status, message_id, response, error from barber_confirmation_request where booking_id = ${id}`)[0];
const plantillaEnviada = async (telefono) => (await outbox()).find(m => m.type === "template" && m.to === telefono);
const payloadDe = (envio, indice) => envio.body.template.components.find(c => c.type === "button" && c.index === String(indice)).parameters[0].payload;
const estadoEnAgenda = async (id) => {
  const r = await api(`/api/barberia/v1/bookings/${id}`);
  assert.equal(r.status, 200, r.texto.slice(0, 200));
  return r.data.booking;
};

try {
  await test("sin el módulo (Básico) la tarjeta no existe", async () => {
    await usarPlan("basico", false);
    assert.equal((await api("/api/settings/whatsapp/confirmacion")).status, 404);
  });

  await test("con el módulo (Medio): prendida, 24 horas, sin número", async () => {
    await usarPlan("medio", true);
    const r = await api("/api/settings/whatsapp/confirmacion");
    assert.equal(r.data.disponible, true);
    assert.equal(r.data.conectado, false);
    assert.deepEqual(r.data.politica, polAntes ? { enabled: polAntes.enabled, hoursBefore: polAntes.hours_before } : { enabled: true, hoursBefore: 24 });
    assert.equal(r.data.plantilla, null);
  });

  await test("al conectar el número se le pide la plantilla a Meta, con los dos botones", async () => {
    await vaciarOutbox();
    const r = await api("/api/settings/whatsapp", { method: "PUT", body: { wabaId: WABA, phoneNumberId: PHONE_ID, token: "qa-conf-token-no-real" } });
    assert.ok(r.status < 300, `${r.status} ${r.texto.slice(0, 200)}`);
    const [t] = await db`select status, category, language, body from template where organization_id = ${org} and name = ${PLANTILLA}`;
    assert.ok(t, "la plantilla quedó guardada");
    assert.equal(t.status, "pending");
    assert.equal(t.category, "UTILITY");
    const estado = (await api("/api/settings/whatsapp/confirmacion")).data;
    assert.equal(estado.conectado, true);
    assert.equal(estado.plantilla.status, "pending");
  });

  await test("el ajuste acepta 2, 24 o 48 horas y nada más", async () => {
    assert.equal((await api("/api/settings/whatsapp/confirmacion", { method: "PUT", body: { enabled: true, hoursBefore: 12 } })).status, 422);
    const r = await api("/api/settings/whatsapp/confirmacion", { method: "PUT", body: { enabled: true, hoursBefore: 48 } });
    assert.equal(r.status, 200, r.texto.slice(0, 200));
    assert.deepEqual(r.data.politica, { enabled: true, hoursBefore: 48 });
  });

  const tel1 = "595982" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  const tel2 = "595983" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  let t1, t2;
  await test("mientras Meta revisa la plantilla no sale ningún pedido", async () => {
    t1 = await reservar(tel1, "Juan QA");
    t2 = await reservar(tel2, "Ana QA");
    // Una pasada completa del envío (corre cada minuto).
    await new Promise(r => setTimeout(r, 65000));
    assert.equal(await pedidoDe(t1.id), undefined);
    assert.equal(await plantillaEnviada(tel1), undefined);
  });

  await test("Meta aprueba la plantilla", async () => {
    const r = await api("/api/dev/wa-mock/template-status", { method: "POST", body: { wabaId: WABA, name: PLANTILLA, language: "es", event: "APPROVED" } });
    assert.equal(r.status, 200, r.texto.slice(0, 200));
    await esperar(async () => (await api("/api/settings/whatsapp/confirmacion")).data.plantilla?.status === "approved", "plantilla aprobada");
  });

  let envio1, envio2;
  await test("sale el pedido solo, una vez, con los datos del turno y los botones firmados", async () => {
    envio1 = await esperar(() => plantillaEnviada(tel1), "pedido del turno 1", 100, 1000);
    const tpl = envio1.body.template;
    assert.equal(tpl.name, PLANTILLA);
    assert.equal(tpl.language.code, "es");
    const vars = tpl.components.find(c => c.type === "body").parameters.map(p => p.text);
    assert.equal(vars.length, 4);
    assert.equal(vars[0], "Juan");
    assert.ok(vars.every(v => !/\n/.test(v)), "sin saltos de línea");
    assert.match(payloadDe(envio1, 0), new RegExp(`^barberia:confirmacion:v1:confirmo:${t1.id}:`));
    assert.match(payloadDe(envio1, 1), new RegExp(`^barberia:confirmacion:v1:cambiar:${t1.id}:`));
    const p = await esperar(async () => { const x = await pedidoDe(t1.id); return x?.status === "sent" ? x : null; }, "pedido marcado como enviado");
    assert.ok(p.message_id, "quedó en la bandeja");
    const [m] = await db`select origin, type from message where id = ${p.message_id}`;
    assert.equal(m.type, "template");
    envio2 = await esperar(() => plantillaEnviada(tel2), "pedido del turno 2", 20, 1000);
    // Otra pasada no lo repite.
    await new Promise(r => setTimeout(r, 65000));
    assert.equal((await outbox()).filter(m => m.type === "template" && m.to === tel1).length, 1, "un solo pedido");
  });

  await test("la agenda muestra «Esperando respuesta»", async () => {
    const b = await estadoEnAgenda(t1.id);
    assert.equal(b.esperandoRespuesta, true);
    assert.equal(b.attendanceConfirmedAt, null);
  });

  await test("un botón falsificado no confirma nada", async () => {
    await vaciarOutbox();
    const falso = payloadDe(envio1, 0).replace(/:[A-Za-z0-9_-]{32}$/, ":" + "x".repeat(32));
    assert.equal((await tocar(tel1, "Confirmo", falso, envio1.waMessageId)).status, 200);
    const r = await esperar(async () => (await outbox()).find(m => m.to === tel1 && m.type === "text"), "respuesta al botón falso");
    assert.match(r.body.text.body, /dejó de valer/);
    assert.equal((await estadoEnAgenda(t1.id)).attendanceConfirmedAt, null);
    assert.equal((await pedidoDe(t1.id)).response, null);
  });

  await test("«Confirmo» marca la asistencia y responde, sin pasar por la IA", async () => {
    await vaciarOutbox();
    const id = "wamid.qa-conf.ok-" + suf;
    assert.equal((await tocar(tel1, "Confirmo", payloadDe(envio1, 0), envio1.waMessageId, id)).status, 200);
    const r = await esperar(async () => (await outbox()).find(m => m.to === tel1 && m.type === "text"), "respuesta a Confirmo");
    assert.match(r.body.text.body, /^¡Gracias, Juan! Te esperamos (hoy|mañana|el .+) a las \d\d:\d\d\.$/);
    const b = await estadoEnAgenda(t1.id);
    assert.ok(b.attendanceConfirmedAt, "asistencia confirmada");
    assert.equal(b.esperandoRespuesta, false);
    assert.match(b.attendanceActor, /^whatsapp:/);
    assert.equal((await pedidoDe(t1.id)).response, "confirmo");
    const [ev] = await db`select actor_role from barber_booking_event where booking_id = ${t1.id} and action = 'attendance'`;
    assert.equal(ev.actor_role, "cliente_whatsapp");
    const [entrante] = await db`select text, direction from message where wa_message_id = ${id}`;
    assert.deepEqual(entrante, { text: "Confirmo", direction: "in" });
    assert.equal((await db`select count(*)::int n from dispatch d join conversation c on c.id = d.conversation_id join contact ct on ct.id = c.contact_id where ct.wa_identity = ${tel1}`.catch(() => [{ n: 0 }]))[0].n, 0, "no se despachó a la IA");
  });

  await test("el mismo botón repetido por Meta no responde dos veces", async () => {
    await vaciarOutbox();
    await tocar(tel1, "Confirmo", payloadDe(envio1, 0), envio1.waMessageId, "wamid.qa-conf.ok-" + suf);
    await new Promise(r => setTimeout(r, 1500));
    assert.equal((await outbox()).length, 0);
  });

  await test("después de contestar, el otro botón ya no cambia nada", async () => {
    await vaciarOutbox();
    await tocar(tel1, "Necesito cambiar", payloadDe(envio1, 1), envio1.waMessageId);
    const r = await esperar(async () => (await outbox()).find(m => m.to === tel1), "respuesta al segundo botón");
    assert.equal(r.body.text?.body, "Ya tenemos tu respuesta, ¡gracias!");
    assert.equal((await pedidoDe(t1.id)).response, "confirmo");
  });

  await test("«Necesito cambiar» manda el enlace del turno", async () => {
    await vaciarOutbox();
    await tocar(tel2, "Necesito cambiar", payloadDe(envio2, 1), envio2.waMessageId);
    const r = await esperar(async () => (await outbox()).find(x => x.to === tel2 && x.body?.type === "interactive"), "respuesta a Necesito cambiar");
    assert.equal(r.body.interactive.action.parameters.display_text, "Ver mi turno");
    assert.ok(r.body.interactive.action.parameters.url.endsWith(`/reservar/${negocio}/turno/${t2.enlace}`), r.body.interactive.action.parameters.url);
    assert.match(r.body.interactive.body.text, /hasta 2 horas antes/);
    assert.equal((await pedidoDe(t2.id)).response, "cambiar");
    const b = await estadoEnAgenda(t2.id);
    assert.equal(b.attendanceConfirmedAt, null, "no confirma la asistencia");
    assert.equal(b.esperandoRespuesta, false, "ya contestó: queda «Sin confirmar»");
  });

  console.log(JSON.stringify({ suite: "parte5-confirmacion", passed: checks.length, checks }, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  // Deja el negocio de QA como estaba.
  for (const t of turnos) {
    const [b] = await db`select version, status from booking where id = ${t.id}`;
    if (b?.status === "agendada") {
      await api(`/api/reservar/${negocio}/turno/${t.enlace}/cancelar`, { method: "POST", body: { visitante: randomUUID(), operationKey: randomUUID(), expectedVersion: b.version } }).catch(() => {});
    }
  }
  await db`delete from template where organization_id = ${org} and name = ${PLANTILLA}`;
  if (polAntes) await db`update barber_confirmation_policy set enabled = ${polAntes.enabled}, hours_before = ${polAntes.hours_before} where organization_id = ${org}`;
  else await db`delete from barber_confirmation_policy where organization_id = ${org}`;
  await db`delete from meta_credentials where organization_id = ${org} and phone_number_id = ${PHONE_ID}`;
  if (planAntes) await db`update organization_plan set plan_id = ${planAntes.plan_id}, updated_at = now() where organization_id = ${org}`;
  await db.end();
}
