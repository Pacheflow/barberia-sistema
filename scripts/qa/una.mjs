import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
import { readFileSync } from "node:fs";
const base = BASE;
const { email, password } = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json")));
const r = await fetch(base + "/api/auth/sign-in/email", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
const cookie = r.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
await new Promise((ok) => setTimeout(ok, 1500));
console.log("MARCA", new Date().toISOString());
for (const ruta of process.argv.slice(2)) { const res = await fetch(base + ruta, { headers: { cookie, rsc: "1" } }); await res.arrayBuffer(); console.log("MARCA-FIN", ruta, new Date().toISOString()); await new Promise((ok) => setTimeout(ok, 800)); }
