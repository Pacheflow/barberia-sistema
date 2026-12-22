import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// TTFB y total por ruta, como HTML (carga directa) y como RSC (navegación con clic).
import { readFileSync } from "node:fs";
const base = process.env.BASE ?? BASE;
const { email, password } = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json")));
const r = await fetch(base + "/api/auth/sign-in/email", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
if (!r.ok) throw new Error("login " + r.status);
const cookie = r.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
const rutas = process.argv.slice(2);
for (const ruta of rutas) {
  for (const modo of ["html", "rsc"]) {
    const ts = [];
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now();
      const res = await fetch(base + ruta, { headers: { cookie, ...(modo === "rsc" ? { rsc: "1", "next-router-state-tree": encodeURIComponent(JSON.stringify(["", { children: ["__PAGE__", {}] }, null, null, true])) } : {}) }, redirect: "manual" });
      const t1 = performance.now();
      await res.arrayBuffer();
      ts.push([Math.round(t1 - t0), Math.round(performance.now() - t0), res.status]);
    }
    console.log(ruta.padEnd(26), modo, ts.slice(1).map((t) => t.join("/")).join("  "));
  }
}
