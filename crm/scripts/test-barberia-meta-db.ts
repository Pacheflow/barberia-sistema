/** Integración PostgreSQL real; firma Meta sintética, sin servicios externos. */
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { getSql, getDb, schema } from "@/lib/db";
import { guardarProfesional, guardarServicio } from "@/server/barberia/catalogo";
import { professionalInput, serviceInput } from "@/lib/barberia-catalogo";
import { horarioInput } from "@/lib/barberia-horarios";
import { guardarHorario, leerHorarios } from "@/server/barberia/horarios";
import { activarAgenda } from "@/server/barberia/reservas";
import { disponibilidadAgente, ofertaAgente, intencionAgente, ejecutarIntencion, reservasPropias, consultarIntenciones, principal } from "@/server/barberia/agente";
import { saveCredentials } from "@/server/whatsapp/credentials";
import { sobreMeta } from "@/server/whatsapp/entrada-segura";
import { procesarFuente } from "@/server/webhooks/procesar";
import { guardarEvento } from "@/server/webhooks/eventos";
import { applyStatusUpdate } from "@/server/inbox/status";
import { detenerWorker } from "@/server/dispatch/worker";
import { getOrCreateContact } from "@/server/inbox/ingest";
import { decryptSecret } from "@/lib/crypto";
import { eq } from "drizzle-orm";
const url = new URL(process.env.DATABASE_URL || "");
if (url.hostname !== "postgres" || url.pathname !== "/barberia_fase5_meta_test") throw Error("Solo QA Meta descartable");
const db = getSql(), org = "meta_" + randomUUID(), actor = { organizationId: org, userId: "qa-owner", role: "owner" };
const suffix = randomUUID(), waba = "qa-waba-" + suffix, phone = "qa-pn-" + suffix, who = "qa-a-" + suffix, other = "qa-b-" + suffix;
const checks: string[] = [], outbound: { wamid: string; payload: Record<string, unknown> }[] = [];
const test = async (name: string, fn: () => Promise<void>) => { await fn(); checks.push(name); console.log("PASS " + name); };
const fail = (code: string) => (e: unknown) => (e as { code?: string }).code === code;
const nativeFetch = globalThis.fetch;
let loseAck = false;
globalThis.fetch = async (input, init) => {
  assert.ok(String(input).startsWith("http://meta-mock/"), "Salida externa prohibida");
  const payload = JSON.parse(String(init?.body)), wamid = "wamid.qa." + randomUUID(); outbound.push({ wamid, payload });
  if (loseAck) throw Error("Respuesta de envío perdida, solo fixture");
  return Response.json({ messages: [{ id: wamid }] });
};
const now = () => String(Math.floor(Date.now() / 1000));
async function incoming(identity: string, text: string, extra: Record<string, unknown> = {}, messageId = "wamid.in." + randomUUID()) {
  const value = { messaging_product: "whatsapp", metadata: { phone_number_id: phone }, contacts: [{ user_id: identity, profile: { name: "QA Meta" } }], messages: [{ from_user_id: identity, id: messageId, type: "text", timestamp: now(), text: { body: text }, ...extra }] };
  const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: waba, changes: [{ field: "messages", value }] }] });
  const signature = "sha256=" + createHmac("sha256", process.env.META_APP_SECRET!).update(raw).digest("hex");
  const stored = sobreMeta(raw, signature, org);
  await guardarEvento({ organizationId: org, fuente: "whatsapp", payload: stored, rawBody: raw });
  await procesarFuente("whatsapp", stored, org); detenerWorker(); return messageId;
}
async function conv(identity: string) { return (await db`select c.id from conversation c join contact ct on ct.id=c.contact_id where c.organization_id=${org} and ct.wa_identity=${"bsuid:" + identity}`)[0]!.id as string; }
let service = "", pro = "", a = "", b = "", booking = "";
async function prepare(conversationId = a, purpose: "create" | "reschedule" | "cancel" = "create", bookingId?: string, version?: number, time = "15:00") {
  let offerToken: string | undefined;
  if (purpose !== "cancel") { const q = await disponibilidadAgente(org, { conversationId, day: "tomorrow", ...(bookingId ? { bookingId, expectedVersion: version } : { serviceId: service }), professionalId: pro }); const o = q.options.find(o => o.startTime === time)!; assert.ok(o); offerToken = (await ofertaAgente(org, { conversationId, serviceId: service, professionalId: pro, startUtc: o.startUtc, ...(bookingId ? { bookingId, expectedVersion: version } : {}) })).offerToken; }
  return intencionAgente(org, { conversationId, purpose, ...(offerToken ? { offerToken } : {}), ...(bookingId ? { bookingId, expectedVersion: version } : {}), operationKey: randomUUID() });
}
async function reply(identity = who, index = outbound.length - 1, messageId?: string, action = "confirm") {
  const sent = outbound[index]!, buttons = (sent.payload.interactive as { action: { buttons: { reply: { id: string } }[] } }).action.buttons;
  const id = buttons[action === "confirm" ? 0 : 1]!.reply.id;
  return incoming(identity, "", { type: "interactive", text: undefined, context: { id: sent.wamid }, interactive: { type: "button_reply", button_reply: { id, title: action === "confirm" ? "Confirmar" : "Volver" } } }, messageId);
}
try {
  await db`insert into organization(id,name,slug,created_at) values(${org},'QA Meta aislado',${org},now())`;
  pro = await guardarProfesional(org, professionalInput.parse({ name: "Carlos" }));
  service = await guardarServicio(org, serviceInput.parse({ name: "Corte", priceAmount: "40000", durationMinutes: 30, countsAsHaircut: true, isComplimentary: false, professionalIds: [pro] }));
  let h = await leerHorarios(org); await guardarHorario(org, horarioInput.parse({ professionalId: null, hoursMode: "custom", expectedRevision: h.policy.revision, weekly: Array.from({ length: 7 }, () => [{ start: 540, end: 1080 }]) }));
  h = await leerHorarios(org); await activarAgenda(actor, h.policy.revision);
  await db`insert into agent_profile(id,organization_id,enabled) values(${"ap_"+suffix},${org},true) on conflict(organization_id) do update set enabled=true`;
  await saveCredentials({ organizationId: org, wabaId: waba, phoneNumberId: phone, token: "qa-token-sintetico" });
  await test("evento firmado cifrado crea principal WhatsApp y despacho durable", async () => { await incoming(who, "Quiero un corte"); a = await conv(who); assert.equal((await principal(org, a)).principal.source, "whatsapp"); assert.equal((await db`select count(*)::int n from dispatch where conversation_id=${a}`)[0]!.n, 1); const rows = await db`select payload from webhook_event where organization_id=${org}`; assert.ok(rows.every(r => !JSON.stringify(r.payload).includes("Quiero un corte"))); });
  await test("mensaje duplicado con cuerpo reordenado no duplica mensajes ni deuda", async () => { const id = await incoming(who, "Consulta uno"); const n = (await db`select count(*)::int n from message where conversation_id=${a}`)[0]!.n; await incoming(who, "Consulta uno", {}, id); assert.equal((await db`select count(*)::int n from message where conversation_id=${a}`)[0]!.n, n); });
  await test("otra identidad queda aislada", async () => { await incoming(other, "Hola"); b = await conv(other); assert.notEqual(a, b); assert.notEqual((await principal(org, a)).contact.id, (await principal(org, b)).contact.id); });
  let intent = await prepare();
  await test("propuesta oficial sin reserva, token fuera del DTO y un solo envío", async () => { assert.equal(intent.status, "awaiting_confirmation"); assert.equal((await reservasPropias(org, a)).bookings!.length, 0); assert.ok(!JSON.stringify(intent).includes("button")); const n = outbound.length; const row = (await db`select operation_key from barber_reservation_intent where id=${intent.id}`)[0]!; const off = (await getDb().select().from(schema.barberReservationIntent).where(eq(schema.barberReservationIntent.id, intent.id)))[0]!; await intencionAgente(org, { conversationId: a, purpose: "create", operationKey: row.operation_key, offerToken: decryptSecret(off.offerCipher!) }); assert.equal(outbound.length, n); await assert.rejects(ejecutarIntencion(org, a, intent.id, "create"), fail("confirmation_required")); });
  await test("botón ajeno no confirma y no concede reservas", async () => { await reply(other); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "awaiting_confirmation"); });
  await test("context.id incorrecto no confirma", async () => { const sent = outbound.at(-1)!; const id = (sent.payload.interactive as { action: { buttons: { reply: { id: string } }[] } }).action.buttons[0]!.reply.id; await incoming(who, "", { type: "interactive", context: { id: "wamid.ajeno" }, interactive: { type: "button_reply", button_reply: { id, title: "Confirmar" } } }); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "awaiting_confirmation"); });
  await test("confirmar/ejecutar consume una sola vez; replay no duplica", async () => { const messageId = await reply(); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "confirmed"); const r = await ejecutarIntencion(org, a, intent.id, "create"); booking = r.booking.id; await reply(who, outbound.length - 1, messageId); await reply(); const again = await ejecutarIntencion(org, a, intent.id, "create"); assert.equal(again.booking.id, booking); assert.ok(again.replayed); assert.equal((await db`select count(*)::int n from barber_booking_event where booking_id=${booking}`)[0]!.n, 1); });
  await test("reserva ajena no se consulta ni reprograma/cancela", async () => { await assert.rejects(reservasPropias(org, b, booking), fail("not_found")); await assert.rejects(prepare(b, "cancel", booking, 1), fail("not_found")); });
  await test("mover con botón conserva ID y una historia por comando", async () => { intent = await prepare(a, "reschedule", booking, 1, "16:00"); await reply(); const r = await ejecutarIntencion(org, a, intent.id, "reschedule", booking); assert.equal(r.booking.id, booking); assert.equal(r.booking.version, 2); });
  await test("cancelar con botón conserva fila y recupera respuesta perdida", async () => { intent = await prepare(a, "cancel", booking, 2); await reply(); await ejecutarIntencion(org, a, intent.id, "cancel", booking); const r = await ejecutarIntencion(org, a, intent.id, "cancel", booking); assert.equal(r.booking.id, booking); assert.equal(r.booking.status, "cancelada"); assert.ok(r.replayed); });
  await test("texto sí no confirma; un mensaje nuevo sustituye propuesta", async () => { intent = await prepare(a, "create", undefined, undefined, "15:00"); await incoming(who, "sí"); await assert.rejects(ejecutarIntencion(org, a, intent.id, "create"), fail("confirmation_required")); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "superseded"); });
  await test("botón vencido y Volver no reservan", async () => { intent = await prepare(); const real = Date.now; Date.now = () => real() + 660000; try { await reply(); } finally { Date.now = real; } assert.notEqual((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "confirmed"); intent = await prepare(); await reply(who, outbound.length - 1, undefined, "back"); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "rejected"); });
  await test("acuse de entrega perdido se recupera por botón firmado sin reenviar", async () => { loseAck = true; const before = outbound.length; await assert.rejects(prepare(), fail("delivery_uncertain")); loseAck = false; intent = (await consultarIntenciones(org, a)).intents[0]!; assert.equal(intent.status, "pending_delivery"); await reply(); assert.equal(outbound.length, before + 1); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "confirmed"); });
  await test("evento viejo no retrocede ventana ni revoca propuesta nueva", async () => { intent = await prepare(); const before = (await db`select last_inbound_at from conversation where id=${a}`)[0]!.last_inbound_at; await incoming(who, "texto atrasado", { timestamp: String(Math.floor(Date.now() / 1000) - 3600) }); assert.equal((await consultarIntenciones(org, a, intent.id)).intents[0]!.status, "awaiting_confirmation"); assert.equal(+(await db`select last_inbound_at from conversation where id=${a}`)[0]!.last_inbound_at, +before); });
  await test("estado fallido y acuses fuera de orden son monotónicos", async () => {
    const mid = outbound.at(-1)!.wamid;
    await applyStatusUpdate(org, { id: mid, status: "failed", timestamp: now(), errors: [{ code: 131030 }] }, true);
    assert.equal((await db`select status from message where wa_message_id=${mid}`)[0]!.status, "failed");
    await applyStatusUpdate(org, { id: mid, status: "read", timestamp: now() }, true);
    await applyStatusUpdate(org, { id: mid, status: "sent", timestamp: now() }, true);
    await applyStatusUpdate(org, { id: mid, status: "failed", timestamp: now() }, true);
    assert.equal((await db`select status from message where wa_message_id=${mid}`)[0]!.status, "read");
    await assert.rejects(applyStatusUpdate(org, { id: "wamid.no-registrado", status: "delivered", timestamp: now() }, true));
  });
  await test("ventana cerrada impide enviar botones y no confirma reserva", async () => {
    const n = outbound.length;
    await db`update conversation set last_inbound_at=now()-interval '25 hours' where id=${a}`;
    await assert.rejects(prepare(), fail("delivery_uncertain"));
    assert.equal(outbound.length, n);
    await db`update conversation set last_inbound_at=now() where id=${a}`;
  });
  await test("ID repetido con texto alterado no cambia el mensaje ni operaciones", async () => {
    const id = await incoming(who, "Mensaje original");
    await assert.rejects(incoming(who, "Texto distinto", {}, id));
    assert.equal((await db`select text from message where wa_message_id=${id}`)[0]!.text, "Mensaje original");
  });
  await test("contenido no textual conserva adjunto en bandeja y deriva sin IA", async () => {
    const identity = "qa-media-" + randomUUID();
    const mid = await incoming(identity, "", { type: "location", text: undefined, location: { latitude: 0, longitude: 0, name: "Ubicación ficticia QA" } });
    const c = await conv(identity);
    const rows = await db`select c.ai_enabled,c.handoff_at,m.media_asset_id,a.kind from conversation c join message m on m.conversation_id=c.id left join media_asset a on a.id=m.media_asset_id where c.id=${c} and m.wa_message_id=${mid}`;
    assert.equal(rows[0]!.ai_enabled, false); assert.ok(rows[0]!.handoff_at); assert.ok(rows[0]!.media_asset_id); assert.equal(rows[0]!.kind, "location");
    assert.equal((await db`select count(*)::int n from dispatch where conversation_id=${c}`)[0]!.n, 0);
  });
  await test("ficha manual coincidente se deriva sin principal ni acceso a su historia", async () => { const num = "595000" + String(Date.now()).slice(-7); await getOrCreateContact(org, num, "QA Manual"); const value = { metadata: { phone_number_id: phone }, contacts: [{ wa_id: num }], messages: [{ from: num, id: "wamid.manual." + randomUUID(), timestamp: now(), type: "text", text: { body: "Soy el dueño de otra reserva" } }] }; const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: waba, changes: [{ field: "messages", value }] }] }); await procesarFuente("whatsapp", sobreMeta(raw, "sha256=" + createHmac("sha256", process.env.META_APP_SECRET!).update(raw).digest("hex"), org), org); const c = (await db`select c.id,c.ai_enabled,c.handoff_at from conversation c join contact ct on ct.id=c.contact_id where ct.wa_identity=${num} and ct.organization_id=${org}`)[0]!; assert.equal(c.ai_enabled, false); assert.ok(c.handoff_at); await assert.rejects(principal(org, c.id), fail("unverified_identity")); });
  intent = await prepare();
  await test("handoff revoca propuesta y bloquea confirmación posterior", async () => { await db`update conversation set ai_enabled=false,handoff_at=now(),handoff_reason='cliente' where id=${a}`; await reply(); await assert.rejects(ejecutarIntencion(org, a, intent.id, "create"), fail("ai_paused")); });
  console.log(JSON.stringify({ suite: "Meta sintético firmado + PG real", passed: checks.length, checks, organizationId: org }, null, 2));
} finally { detenerWorker(); globalThis.fetch = nativeFetch; await db.end(); }
