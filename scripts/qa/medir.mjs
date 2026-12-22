import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Parte 2 — medición de navegación. node medir.mjs <etiqueta> [vueltas=3]
// Mide, con clics reales en el menú (navegación de cliente):
//   «percibido»: del clic a que la pantalla nueva está pintada (URL nueva + h1/main)
//   «listo»:     del clic a que no queda ningún «Cargando»/esqueleto en pantalla
// y, por carga directa (page.goto), el tiempo de respuesta del servidor (TTFB).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(VOCERO_PKG);
const { chromium } = require("playwright");


const [etiqueta = "medicion", vueltasTxt = "3"] = process.argv.slice(2);
const vueltas = Number(vueltasTxt);
const cuenta = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json"), "utf8"));

const RECORRIDO = [
  ["Inicio", "/"],
  ["Agenda", "/bookings"],
  ["Clientes", "/contacts"],
  ["WhatsApp", "/inbox"],
  ["Configuración", "/settings"],
];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/Asuncion", locale: "es-PY" });
// «Listo» también exige que no quede ningún fetch de datos en vuelo (el SSE no es fetch).
await ctx.addInitScript(() => {
  window.__enVuelo = 0;
  const f = window.fetch.bind(window);
  // Solo datos de la app (/api/…): las precargas de Next (RSC) no son la pantalla.
  window.fetch = (...a) => {
    const u = typeof a[0] === "string" ? a[0] : a[0] instanceof URL ? a[0].href : a[0]?.url ?? "";
    if (!u.includes("/api/")) return f(...a);
    window.__enVuelo++;
    return f(...a).finally(() => { window.__enVuelo--; });
  };
});
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
await page.goto(BASE + "/login");
await page.getByLabel("Correo", { exact: true }).fill(cuenta.email);
await page.getByLabel("Contraseña", { exact: true }).fill(cuenta.password);
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL((u) => u.pathname !== "/login");

// Subpantallas de Configuración: las que el menú lateral de ajustes muestra.
await page.goto(BASE + "/settings");
await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
const subs = await page.$$eval('main a[href^="/settings/"]', (as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
// «Configuración» redirige a /settings/whatsapp: esa subpantalla ya queda medida ahí.
const pasos = [...RECORRIDO, ...subs.filter((h) => h !== "/settings/whatsapp").map((h) => [`Config › ${h.replace("/settings/", "")}`, h])];
console.log("pasos:", pasos.map((p) => p[1]).join(" "));

const LISTO = `(() => {
  const m = document.querySelector("main") ?? document.body;
  const cargando = m.querySelector('[role=status][aria-label^="Cargando"], [aria-busy=true], .animate-pulse');
  return !cargando && window.__enVuelo === 0;
})()`;

async function clic(href) {
  // Volver a un punto de partida distinto si ya estamos en la ruta.
  const t = await page.evaluate((href) => {
    const a = [...document.querySelectorAll(`a[href="${href}"]`)].find((x) => x.offsetParent !== null);
    if (!a) return null;
    window.__t0 = performance.now();
    window.__url0 = location.pathname + location.search;
    a.click();
    return true;
  }, href);
  if (!t) return null;
  const percibido = await page.waitForFunction((href) => {
    const p = location.pathname;
    const ok = (href === "/" ? p === "/" : p === href || p.startsWith(href + "/") || p.startsWith(href + "?")) && p + location.search !== window.__url0;
    return ok && document.querySelector("main") ? performance.now() - window.__t0 : false;
  }, href, { polling: "raf" }).then((h) => h.jsonValue());
  const listo = await page.waitForFunction(`${LISTO} ? performance.now() - window.__t0 : false`, null, { polling: "raf" }).then((h) => h.jsonValue());
  return { percibido, listo };
}

async function directa(href) {
  // /settings redirige a /settings/whatsapp: se mide la dirección final.
  await page.goto(BASE + (href === "/settings" ? "/settings/whatsapp" : href), { waitUntil: "load" });
  return page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    return { ttfb: n.responseStart - n.requestStart, carga: n.loadEventEnd - n.startTime };
  });
}

const res = {};
for (let v = 0; v < vueltas; v++) {
  // Cada vuelta arranca desde /settings/team para que el primer clic (Inicio) sea navegación real.
  await page.goto(BASE + "/settings/team");
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  for (const [nombre, href] of pasos) {
    let r = null;
    if (href.startsWith("/settings/")) {
      // Las subpantallas se alcanzan desde el menú de ajustes.
      r = await clic(href);
    } else r = await clic(href);
    if (process.env.TRAZA) console.log(v, nombre, r && Math.round(r.listo));
    (res[nombre] ??= { href, nav: [], directa: [] }).nav.push(r);
    await page.waitForTimeout(300);
  }
}
for (const [nombre, href] of pasos) {
  for (let v = 0; v < Math.min(vueltas, 3); v++) res[nombre].directa.push(await directa(href));
}
await browser.close();

const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null; };
const filas = Object.entries(res).map(([nombre, r]) => ({
  nombre, href: r.href,
  primera: r.nav[0] && Math.round(r.nav[0].listo),
  percibido: med(r.nav.slice(1).map((x) => x?.percibido)),
  listo: med(r.nav.slice(1).map((x) => x?.listo)),
  ttfb: med(r.directa.map((x) => x.ttfb)),
  carga: med(r.directa.map((x) => x.carga)),
}));
writeFileSync(new URL(`./medicion-${etiqueta}.json`, import.meta.url), JSON.stringify({ etiqueta, base: BASE, vueltas, filas, crudo: res }, null, 2));
console.log(`\n${etiqueta} (mediana de ${vueltas - 1} vueltas calientes; «primera» = primera visita)`);
console.log("pantalla".padEnd(28), "primera".padStart(8), "percib.".padStart(8), "listo".padStart(8), "TTFB".padStart(8), "carga".padStart(8));
for (const f of filas) console.log(f.nombre.padEnd(28), String(f.primera ?? "—").padStart(8), String(f.percibido ?? "—").padStart(8), String(f.listo ?? "—").padStart(8), String(f.ttfb ?? "—").padStart(8), String(f.carga ?? "—").padStart(8));
