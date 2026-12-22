import { VOCERO_PKG, DATOS, BASE } from "../rutas.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(VOCERO_PKG);
const { request } = require("playwright");
const S = DATOS;
const cuenta = JSON.parse(readFileSync(S + "/qa-cuenta.json", "utf8"));
const base = BASE;
const ctx = await request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base, "x-forwarded-for": "10.77." + Math.floor(Math.random()*250) + "." + Math.floor(Math.random()*250) } });
let r = await ctx.post("/api/auth/sign-in/email", { data: { email: cuenta.email, password: cuenta.password } });
if (!r.ok()) throw Error("login " + r.status() + (await r.text()));
const api = async (path, method = "GET", data) => { const x = await ctx.fetch(base + "/api/barberia/v1" + path, { method, ...(data ? { data } : {}) }); const t = await x.text(); if (!x.ok()) throw Error(path + " " + x.status() + " " + t); return JSON.parse(t); };
// El local de prueba abre las 24 h los 7 días mientras corren los e2e, para que
// «atender ahora» no dependa de la hora del reloj. `node fixtures.mjs restaurar`
// devuelve el horario que tenía.
const modo = process.argv[2];
const h = await api("/schedules");
if (modo === "restaurar") {
  const previo = JSON.parse(readFileSync(S + "/e2e/horario-previo.json", "utf8"));
  await api("/schedules", "PUT", { professionalId: null, expectedRevision: h.policy.revision, hoursMode: "custom", weekly: previo });
  console.log("horario restaurado"); await ctx.dispose(); process.exit(0);
}
if (!JSON.stringify(h.shop).includes('"end":1440,"start":0') || h.shop.some((d) => !d.length)) {
  writeFileSync(S + "/e2e/horario-previo.json", JSON.stringify(h.shop));
  await api("/schedules", "PUT", { professionalId: null, expectedRevision: h.policy.revision, hoursMode: "custom", weekly: Array.from({ length: 7 }, () => [{ start: 0, end: 1440 }]) });
}
// `node fixtures.mjs abrir`: solo abre el local 24 h (sin crear datos nuevos).
if (modo === "abrir") { console.log("local abierto 24 h"); await ctx.dispose(); process.exit(0); }
const suffix = Math.random().toString(36).slice(2, 7);
// Fechas relativas al reloj (zona del negocio): con fechas fijas, al día
// siguiente «mañana» pasaba a ser hoy y a la noche ya no quedaban horarios.
const diaAsu = (offset) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + offset * 86400000));
const manana = diaAsu(1), anteayer = diaAsu(-2);
const s1 = await api("/services", "POST", { name: "Corte QA " + suffix, priceAmount: "75000", durationMinutes: 30, countsAsHaircut: true, isComplimentary: false });
const s2 = await api("/services", "POST", { name: "Rápido F4 " + suffix, priceAmount: "45000", durationMinutes: 15, countsAsHaircut: false, isComplimentary: false });
const id = (x) => x.id ?? x.service?.id ?? x.professional?.id ?? x.contact?.id;
const sv1 = id(s1), sv2 = id(s2);
const p1 = id(await api("/professionals", "POST", { name: "Ana QA " + suffix, serviceIds: [sv1, sv2] }));
const p2 = id(await api("/professionals", "POST", { name: "Bruno QA " + suffix, serviceIds: [sv1, sv2] }));
const c1 = await api("/clients", "POST", { name: "Cliente QA " + suffix, phone: "" });
const c2 = await api("/clients", "POST", { name: "Cliente F4 " + suffix, phone: "" });
writeFileSync(S + "/e2e/fase3.json", JSON.stringify({ suffix, service: sv1, p1, p2, client: id(c1), clientName: "Cliente QA " + suffix, dayUI: manana, dayMove: manana }));
writeFileSync(S + "/e2e/fase4.json", JSON.stringify({ suffix, service: sv2, client: id(c2), yesterday: anteayer }));
console.log("ok", suffix, JSON.stringify(s1).slice(0, 120));
await ctx.dispose();
