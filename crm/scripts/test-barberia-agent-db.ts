/** Prueba real de contrato/consentimiento; exclusivamente base descartable Fase5. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getSql, getDb, schema } from "@/lib/db";
import { eq, sql } from "drizzle-orm";
import { guardarProfesional, guardarServicio } from "@/server/barberia/catalogo";
import { professionalInput, serviceInput } from "@/lib/barberia-catalogo";
import { horarioInput } from "@/lib/barberia-horarios";
import { guardarHorario, leerHorarios } from "@/server/barberia/horarios";
import { activarAgenda, actorDelCanal, accionReserva, crearReserva } from "@/server/barberia/reservas";
import { nuevaSimulacion, leerSimulacion, entradaSimulada } from "@/server/barberia/simulador";
import { principal, catalogoAgente, disponibilidadAgente, ofertaAgente, intencionAgente, ejecutarIntencion, reservasPropias, consultarIntenciones, registrarConsumo, descartarIntencion } from "@/server/barberia/agente";
import { consumoCanal } from "@/lib/barberia-agent";
const u = new URL(process.env.DATABASE_URL || "");
if (u.hostname !== "postgres" || u.pathname !== "/barberia_fase5_test")
    throw Error("Solo barberia_fase5_test");
const db = getSql(), org = "f5_" + randomUUID(), other = "f5_" + randomUUID(), actor = { organizationId: org, userId: "qa-owner", role: "owner" }, checks: string[] = [], key = () => randomUUID();
const test = async (n: string, f: () => Promise<void>) => { await f(); checks.push(n); };
const code = (s: string) => (e: unknown) => (e as {
    code?: string;
}).code === s;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => { assert.ok(String(input).includes("barberia-dev-nea-qa-fase5")); assert.ok(new Headers(init?.headers).get("X-Vocero-Signature")); return new Response('{"ok":true}', { status: 200 }); };
let ca = "", cb = "", p1 = "", p2 = "", service = "", booking = "", firstIntent = "";
try {
    await db `insert into organization(id,name,slug,created_at) values(${org},'QA contrato F5',${org},now()),(${other},'Otro QA',${other},now())`;
    p1 = await guardarProfesional(org, professionalInput.parse({ name: "Carlos" }));
    p2 = await guardarProfesional(org, professionalInput.parse({ name: "Ana" }));
    service = await guardarServicio(org, serviceInput.parse({ name: "Corte", priceAmount: "40000", durationMinutes: 30, countsAsHaircut: true, isComplimentary: false, professionalIds: [p1, p2] }));
    let h = await leerHorarios(org);
    await guardarHorario(org, horarioInput.parse({ professionalId: null, hoursMode: "custom", expectedRevision: h.policy.revision, weekly: Array.from({ length: 7 }, () => [{ start: 540, end: 720 }, { start: 780, end: 1080 }]) }));
    h = await leerHorarios(org);
    await activarAgenda(actor, h.policy.revision);
    ca = (await nuevaSimulacion(org, "A", key())).conversationId;
    cb = (await nuevaSimulacion(org, "B", key())).conversationId;
    const offer = async (conv = ca, p = p1, bookingId?: string, expectedVersion?: number) => { const q = await disponibilidadAgente(org, { conversationId: conv, day: "tomorrow", ...(bookingId ? { bookingId, expectedVersion } : { serviceId: service }), professionalId: p }); const o = q.options.find(o => o.startTime === "15:00")!; assert.ok(o); return ofertaAgente(org, { conversationId: conv, serviceId: service, professionalId: p, startUtc: o.startUtc, ...(bookingId ? { bookingId, expectedVersion } : {}) }); };
    const prepare = async (conv = ca, p = p1) => { const o = await offer(conv, p); return intencionAgente(org, { conversationId: conv, purpose: "create", offerToken: o.offerToken, operationKey: key() }); };
    const confirm = async (conv: string, id: string, action: "confirm" | "back" = "confirm", operationKey = key()) => { const sim = await leerSimulacion(org, conv), button = sim.buttons.find(b => b.intentId === id)!; assert.ok(button); return entradaSimulada(org, { action, conversationId: conv, intentId: id, buttonToken: button.buttonToken, replyToMessageId: button.replyToMessageId!, operationKey }); };
    await test("vínculo de identidad generado por adaptador, sin teléfono", async () => { const p = await principal(org, ca); assert.equal(p.contact.phone, null); assert.ok(p.contact.waIdentity.startsWith("sim:")); await assert.rejects(principal(other, ca), code("unverified_identity")); });
    await test("catálogo/precio real y habilitación", async () => { const c = await catalogoAgente(org, ca); assert.equal(c.services[0]!.priceAmount, "40000"); assert.equal(c.professionals.length, 2); });
    await test("motor real descuenta descanso y permite cualquiera", async () => { const r = await disponibilidadAgente(org, { conversationId: ca, serviceId: service, day: "tomorrow" }); assert.ok(r.options.length); assert.equal(r.options.find(o => o.startTime === "15:00")!.professionals.length, 2); assert.ok(!r.options.some(o => o.startTime === "12:00")); });
    await test("preparar no crea reserva ni filtra token al bot", async () => { const i = await prepare(); firstIntent = i.id; assert.equal(i.status, "awaiting_confirmation"); assert.ok(i.summary.includes("40.000")); assert.equal(JSON.stringify(i).includes("buttonToken"), false); assert.equal((await db `select count(*)::int n from booking where organization_id=${org}`)[0]!.n, 0); });
    await test("sin confirmación verificable no se ejecuta", async () => { await assert.rejects(ejecutarIntencion(org, ca, firstIntent, "create"), code("confirmation_required")); });
    await test("confirmación desde conversación ajena rechazada", async () => { const button = (await leerSimulacion(org, ca)).buttons[0]!; await assert.rejects(entradaSimulada(org, { action: "confirm", conversationId: cb, intentId: firstIntent, buttonToken: button.buttonToken, replyToMessageId: button.replyToMessageId!, operationKey: key() }), code("invalid_confirmation")); });
    await test("misma clave no admite otro botón ni contexto", async () => { const fresh = await intencionAgente(org, { conversationId: cb, purpose: "create", offerToken: (await offer(cb, p2)).offerToken, operationKey: key() }); const b = (await leerSimulacion(org, cb)).buttons.find(b => b.intentId === fresh.id)!; const op = key(); const input = { action: "back" as const, conversationId: cb, intentId: fresh.id, buttonToken: b.buttonToken, replyToMessageId: b.replyToMessageId!, operationKey: op }; await entradaSimulada(org, input); await assert.rejects(entradaSimulada(org, { ...input, buttonToken: "0".repeat(64) }), code("idempotency_conflict")); });
    await test("texto sí no confirma ni se reutiliza intención anterior", async () => { await entradaSimulada(org, { action: "message", conversationId: ca, text: "sí, confirmo", operationKey: key() }); await assert.rejects(ejecutarIntencion(org, ca, firstIntent, "create"), code("confirmation_required")); assert.equal((await consultarIntenciones(org, ca, firstIntent)).intents[0]!.status, "superseded"); });
    await test("SQL no acepta elevar intención mediante booleano/texto", async () => { await assert.rejects(db `update barber_reservation_intent set status='confirmed' where id=${firstIntent}`); });
    let i = await prepare();
    firstIntent = i.id;
    await test("botón correlacionado confirma una sola propuesta", async () => { await confirm(ca, i.id); assert.equal((await consultarIntenciones(org, ca, i.id)).intents[0]!.status, "confirmed"); });
    await test("crear consume intención/recibo/historia en transacción", async () => { const r = await ejecutarIntencion(org, ca, i.id, "create"); booking = r.booking.id; assert.equal(r.booking.status, "agendada"); assert.ok(r.confirmationText.includes(booking)); assert.equal((await consultarIntenciones(org, ca, i.id)).intents[0]!.status, "consumed"); assert.equal((await db `select actor_role from barber_booking_event where booking_id=${booking}`)[0]!.actor_role, "agent"); });
    await test("reintento concurrente mismo recibo no duplica booking/evento", async () => { const r = await Promise.all([ejecutarIntencion(org, ca, i.id, "create"), ejecutarIntencion(org, ca, i.id, "create")]); assert.ok(r.every(x => x.replayed)); assert.equal((await db `select count(*)::int n from barber_booking_event where booking_id=${booking}`)[0]!.n, 1); });
    await test("listado/consulta de reserva ajena no filtra existencia", async () => { assert.equal((await reservasPropias(org, cb)).bookings!.length, 0); await assert.rejects(reservasPropias(org, cb, booking), code("not_found")); });
    await test("actor canal no puede finalizar ni entrar sin guardia", async () => { await assert.rejects(accionReserva(actorDelCanal(org, ca), booking, "complete", { expectedVersion: 1, operationKey: key(), reason: "Intrusión" }), code("forbidden")); await assert.rejects(crearReserva(actorDelCanal(org, ca), { contactId: "libre", offerToken: "a".repeat(64), operationKey: key() }), code("forbidden")); });
    await test("cancelación propia exige nueva intención; ajena rechazada", async () => { await assert.rejects(intencionAgente(org, { conversationId: cb, purpose: "cancel", bookingId: booking, expectedVersion: 1, operationKey: key() }), code("not_found")); const cancel = await intencionAgente(org, { conversationId: ca, purpose: "cancel", bookingId: booking, expectedVersion: 1, operationKey: key() }); await assert.rejects(ejecutarIntencion(org, ca, cancel.id, "cancel", booking), code("confirmation_required")); await confirm(ca, cancel.id); const r = await ejecutarIntencion(org, ca, cancel.id, "cancel", booking); assert.equal(r.booking.status, "cancelada"); assert.equal(r.booking.id, booking); });
    await test("Volver descarta sin crear reserva", async () => { const i = await prepare(); await confirm(ca, i.id, "back"); assert.equal((await consultarIntenciones(org, ca, i.id)).intents[0]!.status, "rejected"); await assert.rejects(ejecutarIntencion(org, ca, i.id, "create"), code("confirmation_required")); });
    await test("oferta/intención vencidas no mutan", async () => { const i = await prepare(); await confirm(ca, i.id); const old = Date.now; Date.now = () => old() + 660000; try {
        await assert.rejects(ejecutarIntencion(org, ca, i.id, "create"), code("confirmation_required"));
    }
    finally {
        Date.now = old;
    } });
    await test("dos titulares confirmados compiten por GiST; un solo ganador", async () => { const a = await prepare(ca), b = await prepare(cb); await confirm(ca, a.id); await confirm(cb, b.id); const results = await Promise.allSettled([ejecutarIntencion(org, ca, a.id, "create"), ejecutarIntencion(org, cb, b.id, "create")]); assert.equal(results.filter(r => r.status === "fulfilled").length, 1); assert.equal(results.filter(r => r.status === "rejected").length, 1); });
    await test("handoff releído impide consumo de confirmación previa", async () => { const cc = (await nuevaSimulacion(org, "C", key())).conversationId; const i = await prepare(cc, p2); await confirm(cc, i.id); await db `update conversation set ai_enabled=false,handoff_at=now(),handoff_reason='cliente' where organization_id=${org} and id=${cc}`; await assert.rejects(ejecutarIntencion(org, cc, i.id, "create"), code("ai_paused")); assert.equal((await db `select status from barber_reservation_intent where id=${i.id}`)[0]!.status, "superseded"); });
    await test("consumo simulado idempotente y tenant, sin prompts", async () => { const input = consumoCanal.parse({ conversationId: ca, operationId: key(), provider: "simulator", model: "deterministic-fase5", inputTokens: 10, outputTokens: 2, result: "success", basis: "simulated" }); await registrarConsumo(org, input); assert.equal((await registrarConsumo(org, input)).replayed, true); await assert.rejects(registrarConsumo(org, { ...input, inputTokens: 99 }), code("idempotency_conflict")); assert.equal((await db `select count(*)::int n from barber_ai_usage where operation_id=${input.operationId}`)[0]!.n, 1); });
    await test("consumo desconocido no inventa tokens y append-only SQL", async () => { await registrarConsumo(org, consumoCanal.parse({ conversationId: ca, operationId: key(), provider: "openai-compatible", model: "no_llamado_en_esta_prueba", inputTokens: null, outputTokens: null, result: "error", basis: "unknown" })); await assert.rejects(db `update barber_ai_usage set input_tokens=0 where organization_id=${org}`); });
    await test("reprogramar propia conserva ID/snapshots y requiere otro botón", async () => { const i = await prepare(ca, p2); await confirm(ca, i.id); const created = await ejecutarIntencion(org, ca, i.id, "create"); const b = created.booking; await assert.rejects(disponibilidadAgente(org, { conversationId: cb, bookingId: b.id, expectedVersion: b.version, day: "tomorrow" }), code("not_found")); const a = await disponibilidadAgente(org, { conversationId: ca, bookingId: b.id, expectedVersion: b.version, professionalId: p2, day: "tomorrow" }); const selected = a.options.find(o => o.startTime === "17:00")!; const offer = await ofertaAgente(org, { conversationId: ca, bookingId: b.id, expectedVersion: b.version, professionalId: p2, startUtc: selected.startUtc }); const move = await intencionAgente(org, { conversationId: ca, purpose: "reschedule", bookingId: b.id, expectedVersion: b.version, offerToken: offer.offerToken, operationKey: key() }); await assert.rejects(ejecutarIntencion(org, ca, move.id, "reschedule", b.id), code("confirmation_required")); await confirm(ca, move.id); const result = await ejecutarIntencion(org, ca, move.id, "reschedule", b.id); assert.equal(result.booking.id, b.id); assert.equal(result.booking.startUtc, selected.startUtc); assert.equal(result.booking.price.amount, "40000"); });
    await test("identidad no puede crearse por INSERT ordinario", async () => { await assert.rejects(db `insert into barber_channel_principal(organization_id,conversation_id,contact_id,identity,source) select organization_id,id,contact_id,'inventada','whatsapp' from conversation where organization_id=${org} limit 1`); });
    await test("catálogo excluye inactivos y refleja precio actualizado", async () => { const pro = await guardarProfesional(org, professionalInput.parse({ name: "Inactivo QA", active: false })); const input = { name: "Servicio QA adicional", priceAmount: "27000", durationMinutes: 30, countsAsHaircut: false, isComplimentary: false, professionalIds: [p1, pro] }; const sid = await guardarServicio(org, serviceInput.parse(input)); let c = await catalogoAgente(org, ca); assert.ok(!c.professionals.some(p => p.id === pro)); assert.deepEqual(c.services.find(s => s.id === sid)!.professionalIds, [p1]); await guardarServicio(org, serviceInput.parse({ ...input, priceAmount: "29000" }), sid, 1); c = await catalogoAgente(org, ca); assert.equal(c.services.find(s => s.id === sid)!.priceAmount, "29000"); await guardarServicio(org, serviceInput.parse({ ...input, active: false }), sid, 2); assert.ok(!(await catalogoAgente(org, ca)).services.some(s => s.id === sid)); await assert.rejects(disponibilidadAgente(org, { conversationId: ca, serviceId: sid, day: "tomorrow" }), code("inactive_service")); });
    await test("servicio sin habilitación y profesional inactivo no ofrecen cupos", async () => { const sid = await guardarServicio(org, serviceInput.parse({ name: "Exclusivo QA", priceAmount: "30000", durationMinutes: 30, countsAsHaircut: false, isComplimentary: false, professionalIds: [p1] })); const q = await disponibilidadAgente(org, { conversationId: ca, serviceId: sid, professionalId: p2, day: "tomorrow" }); assert.equal(q.options.length, 0); });
    console.log(JSON.stringify({ suite: "fase5-postgresql", passed: checks.length, checks }, null, 2));
}
catch (e) {
    console.error(e);
    process.exitCode = 1;
}
finally {
    globalThis.fetch = realFetch;
    await db.end();
}
