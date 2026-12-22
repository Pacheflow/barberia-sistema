import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Datos de ejemplo para la QA visual de Piedra (base descartable piedra-qa-pg).
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const base = BASE;
const email = "axel.qa@example.com", password = process.env.QA_PASSWORD || "piedra-qa-" + randomUUID().slice(0, 8);
let cookie = "";
const TZ = "America/Asuncion";
const dia = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const horaLocal = (d = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));

async function req(path, method = "GET", body) {
  const r = await fetch(base + path, {
    method,
    headers: { origin: base, cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const set = r.headers.getSetCookie?.() ?? [];
  if (set.length) {
    const jar = Object.fromEntries(cookie.split("; ").filter(Boolean).map((c) => c.split(/=(.*)/s).slice(0, 2)));
    for (const s of set) { const [kv] = s.split(";"); const [k, v] = kv.split(/=(.*)/s); jar[k] = v; }
    cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
  }
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${text.slice(0, 300)}`);
  return data;
}
const api = (p, m, b) => req("/api/barberia/v1" + p, m, b);

await req("/api/auth/sign-up/email", "POST", { name: "Axel", email, password });
await req("/api/settings/branding", "PUT", { name: "Barbería Don Ramón", accent: "#9a4a26", currency: "PYG", rubro: "barberia", ciudad: "Asunción" });

const servicios = [
  ["Corte + barba", 45, "70000"], ["Corte clásico", 30, "45000"], ["Fade", 40, "55000"],
  ["Arreglo de barba", 30, "30000"], ["Corte niño", 30, "35000"],
];
for (const [name, durationMinutes, priceAmount] of servicios) {
  await api("/services", "POST", { name, durationMinutes, priceAmount, countsAsHaircut: name !== "Arreglo de barba", isComplimentary: false });
}
let cat = await api("/professionals");
const sids = cat.services.map((s) => s.id);
for (const name of ["Carlos", "Ana", "Diego"]) await api("/professionals", "POST", { name, serviceIds: sids });

let h = await api("/schedules");
const abierto = [{ start: 360, end: 1440 }];
await api("/schedules", "PUT", {
  professionalId: null, expectedRevision: h.policy.revision, hoursMode: "custom",
  weekly: [[], abierto, abierto, abierto, abierto, abierto, abierto],
  policy: { stepMinutes: 30, minNoticeMinutes: 0, noShowGraceMinutes: 10, maxDaysAhead: 60 },
});
h = await api("/schedules");
if (h.policy.mode !== "barber") await api("/activation", "POST", { expectedRevision: h.policy.revision });

cat = await api("/professionals");
const P = Object.fromEntries(cat.professionals.map((p) => [p.name, p.id]));
const S = Object.fromEntries(cat.services.map((s) => [s.name, s]));
const nombres = ["Martín Benítez", "Laura Giménez", "Rodrigo Acosta", "Belén Duarte", "Hugo Ramírez", "Camila Ortiz", "Diego Fernández", "José Villalba", "Andrea Molinas", "Paola Cáceres", "Lucas Benítez", "Sofía Romero"];
const C = {};
for (const [i, n] of nombres.entries()) C[n] = (await api("/clients", "POST", { name: n, phone: `0981 ${String(234567 + i * 1111).slice(0, 3)} ${String(234567 + i * 1111).slice(3)}` })).contact.id;

const hoy = dia(), ahora = new Date(), h0 = horaLocal();
const iso = (d) => new Date(Math.floor(d.getTime() / 60000) * 60000).toISOString();
// Atenciones pasadas de hoy (si ya abrió) — realizadas, unas cobradas y otras no.
const pasadas = [["Martín Benítez", "Carlos", "Corte + barba", true], ["José Villalba", "Ana", "Corte clásico", true], ["Lucas Benítez", "Diego", "Fade", false], ["Sofía Romero", "Carlos", "Corte clásico", false]];
let realizadas = 0;
for (const [i, [cli, pro, srv, cobra]] of pasadas.entries()) {
  const fin = new Date(ahora.getTime() - (i + 1) * 50 * 60000), ini = new Date(fin.getTime() - S[srv].durationMinutes * 60000);
  if (dia(ini) !== hoy) continue;
  try {
    const r = await api("/walk-ins", "POST", { mode: "completed", professionalId: P[pro], serviceId: S[srv].id, contactId: C[cli], actualStartedAt: iso(ini), actualEndedAt: iso(fin), priceAmount: S[srv].priceAmount, countsAsHaircut: true, operationKey: randomUUID() });
    const id = r.bookings?.[0]?.id ?? r.booking?.id;
    realizadas++;
    if (cobra && id) {
      const d = await api(`/bookings/${id}`);
      await api(`/bookings/${id}/payment`, "POST", { amount: S[srv].priceAmount, method: "cash", paidAt: iso(new Date(fin.getTime() + 60000)), expectedVersion: d.booking.version, operationKey: randomUUID() });
    }
  } catch (e) { console.log("pasada omitida:", e.message.slice(0, 160)); }
}
// En curso sin turno (Diego).
try { await api("/walk-ins", "POST", { mode: "now", professionalId: P.Diego, serviceId: S["Corte niño"].id, contactId: C["Paola Cáceres"], operationKey: randomUUID() }); } catch (e) { console.log("en curso omitido:", e.message.slice(0, 160)); }

// Próximos turnos: hoy si queda horario, si no mañana.
async function reservar(cli, pro, srv, fecha, idx, confirmar) {
  const q = await api("/availability", "POST", { serviceId: S[srv].id, professionalId: P[pro], from: fecha, to: fecha });
  const o = q.options[idx];
  if (!o) return null;
  const of = await api("/offers", "POST", { serviceId: S[srv].id, professionalId: P[pro], startUtc: o.startUtc });
  const b = await api("/bookings", "POST", { contactId: C[cli], offerToken: of.offerToken, operationKey: randomUUID() });
  const id = b.bookings[0].id;
  if (confirmar) { const d = await api(`/bookings/${id}`); await api(`/bookings/${id}/attendance`, "POST", { expectedVersion: d.booking.version, operationKey: randomUUID() }); }
  return id;
}
const fechas = [hoy];
const manana = dia(new Date(ahora.getTime() + 86400000));
fechas.push(manana);
for (const f of fechas) {
  for (const [cli, pro, srv, idx, conf] of [
    ["Camila Ortiz", "Carlos", "Fade", 0, true], ["Hugo Ramírez", "Ana", "Corte + barba", 1, true],
    ["Diego Fernández", "Diego", "Fade", 2, false], ["José Villalba", "Carlos", "Corte clásico", 3, false],
    ["Andrea Molinas", "Ana", "Corte + barba", 4, true], ["Belén Duarte", "Ana", "Arreglo de barba", 0, true],
    ["Rodrigo Acosta", "Carlos", "Fade", 6, true],
  ]) {
    try { await reservar(cli, pro, srv, f, idx, conf); } catch (e) { console.log("reserva omitida:", e.message.slice(0, 160)); }
  }
}
// Almuerzo de Carlos mañana 12:00–13:00 (bloqueo).
try {
  const ini = new Date(`${manana}T12:00:00-03:00`), fin = new Date(`${manana}T13:00:00-03:00`);
  await api("/blocks", "POST", { target: "selected", professionalIds: [P.Carlos], startUtc: ini.toISOString(), endUtc: fin.toISOString(), reason: "Almuerzo", operationKey: randomUUID() });
} catch (e) { console.log("bloqueo omitido:", e.message.slice(0, 160)); }

writeFileSync((DATOS+"/qa-cuenta.json"), JSON.stringify({ email, password, hoy, manana, realizadas }));
console.log(JSON.stringify({ ok: true, hoy, manana, h0, realizadas, profesionales: Object.keys(P) }));
