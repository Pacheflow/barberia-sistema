import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Repone la condición previa del e2e de gestión: una atención realizada hoy (como el sembrado).
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const base = BASE;
const { email, password } = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json")));
const r = await fetch(base + "/api/auth/sign-in/email", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
const cookie = r.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
const api = async (p, m = "GET", b) => { const x = await fetch(base + "/api/barberia/v1" + p, { method: m, headers: { origin: base, cookie, ...(b ? { "content-type": "application/json" } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await x.text(); if (!x.ok) throw Error(p + " " + x.status + " " + t.slice(0, 200)); return JSON.parse(t); };
const cat = await api("/professionals");
const pro = cat.professionals.find((p) => p.name === "Carlos"), srv = cat.services.find((s) => s.name === "Corte clásico");
const lc = await api("/clients?q=Mart"); const cli = (Array.isArray(lc) ? lc : lc.clients ?? lc.items ?? lc.results ?? Object.values(lc).find(Array.isArray))[0];
const fin = new Date(Date.now() - 70 * 60000), ini = new Date(fin.getTime() - srv.durationMinutes * 60000);
const res = await api("/walk-ins", "POST", { mode: "completed", professionalId: pro.id, serviceId: srv.id, contactId: cli.id, actualStartedAt: ini.toISOString(), actualEndedAt: fin.toISOString(), priceAmount: srv.priceAmount, countsAsHaircut: true, operationKey: randomUUID() });
console.log("atención de hoy registrada", (res.bookings?.[0] ?? res.booking)?.id);
