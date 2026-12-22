import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(VOCERO_PKG);
const { chromium } = require("playwright");
const cuenta = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json"), "utf8"));
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(BASE + "/login");
await page.getByLabel("Correo", { exact: true }).fill(cuenta.email);
await page.getByLabel("Contraseña", { exact: true }).fill(cuenta.password);
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL((u) => u.pathname !== "/login");
const abiertos = new Map();
page.on("request", (r) => { if (r.url().includes("/api/events")) abiertos.set(r, Date.now()); });
page.on("requestfinished", (r) => abiertos.delete(r));
page.on("requestfailed", (r) => abiertos.delete(r));
for (const ruta of process.argv.slice(2)) {
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    await page.goto(BASE + ruta, { waitUntil: "load" });
    const n = await page.evaluate(() => { const e = performance.getEntriesByType("navigation")[0]; return { espera: Math.round(e.requestStart - e.startTime), ttfb: Math.round(e.responseStart - e.requestStart) }; });
    console.log(ruta.padEnd(22), `total ${Date.now() - t0} ms`, `antes de enviar ${n.espera}`, `ttfb ${n.ttfb}`, `SSE abiertos ${abiertos.size}`);
  }
}
await browser.close();
