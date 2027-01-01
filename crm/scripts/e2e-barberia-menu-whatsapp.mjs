/**
 * Parte 5 — El menú de WhatsApp del plan Medio, de punta a punta (QA local).
 *
 *   DATABASE_URL=… OWNER_EMAIL=… OWNER_PASSWORD=… BASE_URL=http://localhost:3601 \
 *   BOT_API_KEY=… NEGOCIO=principal node scripts/e2e-barberia-menu-whatsapp.mjs
 *
 * Necesita la app con el WhatsApp simulado (WA_MOCK_ENABLED=true,
 * META_GRAPH_BASE_URL → /api/dev/wa-mock/graph, META_APP_SECRET para firmar el
 * webhook, BARBERIA_AGENT=on). Conecta un número ficticio al negocio de QA y
 * al terminar deja el plan y la conexión como estaban.
 *
 * Comprueba: Medio recibe `barberia_menu_v1` y Profesional `barberia_agenda_v1`;
 * en Medio la IA no puede agendar en el chat (404) y en Profesional no hay menú;
 * el menú sale en dos mensajes con el enlace del cliente; ese enlace deja la
 * reserva en la misma ficha del chat; «Mis reservas» devuelve el turno con su
 * enlace sin pasar por la IA; «Hablar con alguien» deja la conversación para
 * una persona.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const base = process.env.BASE_URL ?? "http://localhost:3601";
const negocio = process.env.NEGOCIO ?? "principal";
const botKey = process.env.BOT_API_KEY;
assert.ok(botKey, "falta BOT_API_KEY");
const db = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const checks = [];
const suf = randomUUID().slice(0, 6);
const telefono = "595981" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const PHONE_ID = "qa-menu-" + suf;
let cookie = "";
let ip = 40;

async function api(ruta, { method = "GET", body, headers = {} } = {}) {
  const r = await fetch(base + ruta, {
    method,
    headers: { origin: base, "content-type": "application/json", "x-forwarded-for": `10.8.0.${ip++ % 250}`, cookie, ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const texto = await r.text();
  let data = null;
  try { data = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: r.status, data, texto, headers: r.headers };
}
const bot = (ruta, opts = {}) => api(ruta, { ...opts, headers: { "x-api-key": botKey, cookie: "" } });
async function test(nombre, fn) {
  try { await fn(); checks.push(nombre); console.log("✓", nombre); } catch (e) { throw new Error(`${nombre}: ${e.message}`, { cause: e }); }
}
const esperar = async (fn, que, veces = 60) => {
  for (let i = 0; i < veces; i++) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 250)); }
  throw new Error("Tiempo agotado: " + que);
};
const outbox = async () => (await api("/api/dev/wa-mock/outbox")).data.outbox;
const entrante = (extra) => api("/api/dev/wa-mock/inbound", { method: "POST", body: { phoneNumberId: PHONE_ID, from: telefono, name: `Cliente Menú ${suf}`, waMessageId: "wamid.qa-menu." + randomUUID(), ...extra } });
const boton = (id, title) => entrante({ type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

// --- preparación ---
const login = await api("/api/auth/sign-in/email", { method: "POST", body: { email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD } });
assert.equal(login.status, 200, "login del dueño");
cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
const [{ id: org }] = await db`select id from organization where slug = ${negocio}`;
const [planAntes] = await db`select plan_id from organization_plan where organization_id = ${org}`;
const [credAntes] = await db`select phone_number_id from meta_credentials where organization_id = ${org}`;
assert.ok(!credAntes, "el negocio de QA ya tiene un número conectado: no se toca");
// Al conectar el número se pide sola la plantilla de la confirmación (Parte 5).
const [tplAntes] = await db`select id from template where organization_id = ${org} and name = 'confirmacion_turno'`;
const usarPlan = async (plan) => {
  await db`insert into organization_plan (organization_id, plan_id) values (${org}, ${plan}) on conflict (organization_id) do update set plan_id = ${plan}, updated_at = now()`;
  // La caché del plan dura 30 s: se espera a que la app vea el cambio.
  await esperar(async () => {
    const r = await bot("/api/bot/profile");
    const caps = r.data?.capabilities ?? [];
    return plan === "medio" ? caps.includes("barberia_menu_v1") : caps.includes("barberia_agenda_v1");
  }, "la app ve el plan " + plan, 160);
};
const [{ n: perfiles }] = await db`select count(*)::int n from agent_profile where organization_id = ${org}`;
let perfilCreado = false;
if (!perfiles) {
  await db`insert into agent_profile (id, organization_id, name) values (${"ap_qa_menu_" + suf}, ${org}, 'Asistente')`;
  perfilCreado = true;
}

let conv = "";
let contacto = "";
try {
  await test("conectar un número ficticio de WhatsApp", async () => {
    await api("/api/dev/wa-mock/outbox", { method: "DELETE" });
    const r = await api("/api/settings/whatsapp", { method: "PUT", body: { wabaId: "qa-menu-waba-" + suf, phoneNumberId: PHONE_ID, token: "qa-menu-token-no-real" } });
    assert.ok(r.status < 300, `${r.status} ${r.texto.slice(0, 200)}`);
  });

  await test("Profesional: la IA agenda en el chat y no tiene menú", async () => {
    await usarPlan("profesional");
    assert.deepEqual((await bot("/api/bot/profile")).data.capabilities, ["barberia_agenda_v1"]);
  });

  await test("el cliente escribe y queda con identidad verificada", async () => {
    assert.equal((await entrante({ text: "Hola, quiero un turno" })).status, 200);
    const row = await esperar(async () => (await db`select c.id conv, c.contact_id from conversation c join contact ct on ct.id = c.contact_id where c.organization_id = ${org} and ct.wa_identity = ${telefono}`)[0], "conversación");
    conv = row.conv; contacto = row.contact_id;
    // La conversación nace un instante antes que la identidad verificada del canal.
    await esperar(async () => (await db`select count(*)::int n from barber_channel_principal where conversation_id = ${conv}`)[0].n === 1, "identidad del canal");
    assert.equal((await bot("/api/bot/barberia/v1/menu", { method: "POST", body: { conversationId: conv } })).status, 404, "Profesional no usa el menú");
  });

  await test("Medio: recibe barberia_menu_v1 y no puede agendar en el chat", async () => {
    await usarPlan("medio");
    assert.deepEqual((await bot("/api/bot/profile")).data.capabilities, ["barberia_menu_v1"]);
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
    for (const [ruta, body] of [["availability", { conversationId: conv, from: hoy, to: hoy }], ["offers", { conversationId: conv, professionalId: "x", startUtc: new Date().toISOString() }], ["intents", { conversationId: conv, purpose: "cancel" }]]) {
      const r = await bot(`/api/bot/barberia/v1/${ruta}`, { method: "POST", body });
      assert.equal(r.status, 404, `${ruta} → ${r.status}`);
      assert.equal(r.texto, "", `${ruta} responde vacío`);
    }
    assert.equal((await bot(`/api/bot/barberia/v1/catalog?conversationId=${conv}`)).status, 200, "consultar el catálogo sí");
  });

  let enlaceCliente = "";
  await test("el menú sale en dos mensajes: enlace a la página y opciones", async () => {
    await api("/api/dev/wa-mock/outbox", { method: "DELETE" });
    const r = await bot("/api/bot/barberia/v1/menu", { method: "POST", body: { conversationId: conv } });
    assert.equal(r.status, 201, r.texto.slice(0, 200));
    assert.equal(r.data.messageIds.length, 2);
    const salidas = (await outbox()).filter(m => m.body?.type === "interactive");
    assert.equal(salidas.length, 2);
    const [uno, dos] = salidas.map(m => m.body.interactive);
    assert.equal(uno.type, "cta_url");
    assert.equal(uno.action.parameters.display_text, "Hacer una reserva");
    enlaceCliente = uno.action.parameters.url;
    assert.match(enlaceCliente, new RegExp(`/reservar/${negocio}\\?c=`));
    assert.deepEqual(dos.action.buttons.map(b => b.reply.title), ["Mis reservas", "Hablar con alguien"]);
    const hilo = await db`select type, text, origin from message where conversation_id = ${conv} and direction = 'out' order by created_at`;
    assert.equal(hilo.filter(m => m.type === "interactive").length, 2, "quedan en la bandeja");
  });

  let turnoUrl = "";
  await test("el enlace del chat deja la reserva en la misma ficha", async () => {
    const c = new URL(enlaceCliente).searchParams.get("c");
    assert.equal((await api(`/reservar/${negocio}?c=${encodeURIComponent(c)}`)).status, 200);
    const pub = `/api/reservar/${negocio}`;
    const pagina = (await api(`/reservar/${negocio}`)).texto;
    assert.ok(pagina.length > 0);
    const servicio = (await db`select s.id from service s where s.organization_id = ${org} and s.active order by s.created_at limit 1`)[0]?.id;
    assert.ok(servicio, "el negocio de QA tiene servicios");
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
    const hasta = new Date(Date.parse(hoy) + 6 * 86400000).toISOString().slice(0, 10);
    const horarios = (await api(`${pub}/horarios`, { method: "POST", body: { serviceId: servicio, from: hoy, to: hasta } })).data.horarios;
    const libre = horarios.find(h => Date.parse(h.startUtc) > Date.now() + 3 * 3600000);
    assert.ok(libre, "hay un horario libre en la semana");
    const visitante = randomUUID();
    const oferta = await api(`${pub}/ofertas`, { method: "POST", body: { visitante, serviceId: servicio, startUtc: libre.startUtc } });
    assert.equal(oferta.status, 201, oferta.texto.slice(0, 200));
    const r = await api(`${pub}/reservas`, { method: "POST", body: { visitante, offerToken: oferta.data.offerToken, operationKey: randomUUID(), name: `Cliente Menú ${suf}`, phone: "+" + telefono, cliente: c } });
    assert.equal(r.status, 201, r.texto.slice(0, 200));
    const [b] = await db`select contact_id, creation_channel from booking where id = ${r.data.turno.id}`;
    assert.equal(b.contact_id, contacto, "misma ficha que el chat");
    assert.equal(b.creation_channel, "web");
    turnoUrl = `/reservar/${negocio}/turno/${r.data.enlace}`;
  });

  await test("«Mis reservas» devuelve el turno con su enlace, sin pasar por la IA", async () => {
    await api("/api/dev/wa-mock/outbox", { method: "DELETE" });
    assert.equal((await boton("barberia:menu:mis_reservas", "Mis reservas")).status, 200);
    const salida = await esperar(async () => (await outbox()).find(m => m.body?.type === "interactive"), "respuesta a Mis reservas");
    assert.equal(salida.body.interactive.action.parameters.display_text, "Ver mi turno");
    assert.ok(salida.body.interactive.action.parameters.url.endsWith(turnoUrl), salida.body.interactive.action.parameters.url);
    assert.match(salida.body.interactive.body.text, /2 horas/);
    assert.equal((await db`select count(*)::int n from dispatch where conversation_id = ${conv}`.catch(() => [{ n: 0 }]))[0].n, 0, "no se despachó a la IA");
  });

  await test("un botón del menú repetido no responde dos veces", async () => {
    await api("/api/dev/wa-mock/outbox", { method: "DELETE" });
    const id = "wamid.qa-menu.rep-" + suf;
    await entrante({ waMessageId: id, type: "interactive", interactive: { type: "button_reply", button_reply: { id: "barberia:menu:mis_reservas", title: "Mis reservas" } } });
    await esperar(async () => (await outbox()).length === 1, "primera respuesta");
    await entrante({ waMessageId: id, type: "interactive", interactive: { type: "button_reply", button_reply: { id: "barberia:menu:mis_reservas", title: "Mis reservas" } } });
    await new Promise(r => setTimeout(r, 1500));
    assert.equal((await outbox()).length, 1);
  });

  await test("«Hablar con alguien» deja la conversación para una persona", async () => {
    await api("/api/dev/wa-mock/outbox", { method: "DELETE" });
    assert.equal((await boton("barberia:menu:persona", "Hablar con alguien")).status, 200);
    const c = await esperar(async () => { const [r] = await db`select ai_enabled, handoff_reason from conversation where id = ${conv}`; return r.ai_enabled === false ? r : null; }, "toma humana");
    assert.equal(c.handoff_reason, "cliente");
    assert.match((await outbox()).map(m => m.body?.text?.body ?? "").join(" "), /persona del equipo/);
    // Ya con una persona, el menú no vuelve a salir.
    assert.equal((await bot("/api/bot/barberia/v1/menu", { method: "POST", body: { conversationId: conv } })).status, 409);
  });

  console.log(JSON.stringify({ suite: "parte5-menu-whatsapp", passed: checks.length, checks }, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  // Deja el negocio de QA como estaba.
  await db`delete from meta_credentials where organization_id = ${org} and phone_number_id = ${PHONE_ID}`;
  if (!tplAntes) await db`delete from template where organization_id = ${org} and name = 'confirmacion_turno'`;
  if (planAntes) await db`update organization_plan set plan_id = ${planAntes.plan_id}, updated_at = now() where organization_id = ${org}`;
  if (perfilCreado) await db`delete from agent_profile where organization_id = ${org} and id = ${"ap_qa_menu_" + suf}`;
  await db.end();
}
