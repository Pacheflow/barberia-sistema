import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
import { readFileSync } from "node:fs";
const base = BASE;
const { email, password, hoy } = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json")));
const r = await fetch(base + "/api/auth/sign-in/email", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
const cookie = r.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
const B = "/api/barberia/v1";
const rutas = [
  "/api/conversations", B + `/bookings?from=${hoy}&to=${hoy}`, B + "/bookings?from=2026-12-14&to=2026-12-20", B + "/professionals", B + "/schedules",
  B + `/summary?period=today&date=${hoy}`, B + `/summary?period=week&date=${hoy}`, B + `/summary?period=month&date=${hoy}`,
  "/api/contacts", "/api/contacts?q=Juan", "/api/pipeline/stages", B + "/clients?q=Mar", "/api/templates", "/api/settings/ai", "/api/settings/appearance", "/api/settings/branding",
];
for (const ruta of rutas) {
  const ts = []; let bytes = 0, st = 0;
  for (let i = 0; i < 4; i++) { const t0 = performance.now(); const res = await fetch(base + ruta, { headers: { cookie } }); const b = await res.arrayBuffer(); bytes = b.byteLength; st = res.status; ts.push(Math.round(performance.now() - t0)); }
  ts.shift(); ts.sort((a, b) => a - b);
  console.log(ruta.padEnd(58), String(st).padStart(4), `${ts[1]} ms`.padStart(9), `${Math.round(bytes / 1024)} KB`.padStart(8));
}
