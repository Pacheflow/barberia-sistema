import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Devuelve la marca del local de prueba a la del sembrado (rubro barbería).
import { readFileSync } from "node:fs";
const base = BASE;
const { email, password } = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json")));
const r = await fetch(base + "/api/auth/sign-in/email", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
if (!r.ok) throw new Error("login " + r.status);
const cookie = r.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
const body = { name: "Barbería Don Ramón", accent: "#9a4a26", currency: "PYG", rubro: process.argv[2] || "barberia", ciudad: "Asunción" };
const p = await fetch(base + "/api/settings/branding", { method: "PUT", headers: { origin: base, cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
console.log("branding", p.status, (await p.text()).slice(0, 200));
