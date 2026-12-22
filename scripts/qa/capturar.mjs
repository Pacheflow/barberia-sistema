import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Capturas de QA: node capturar.mjs <prefijo> <ruta1> [ruta2...]  (anchos 1440 y 390)
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(VOCERO_PKG);
const { chromium } = require("playwright");
const dir = (DATOS+"/capturas");
mkdirSync(dir, { recursive: true });
const dueno = JSON.parse(readFileSync((DATOS+"/qa-cuenta.json"), "utf8"));
// CUENTA=recepcion|profesional → cuentas de qa-roles-cuentas.json (Parte 3).
const cuenta = process.env.CUENTA ? { ...dueno, ...JSON.parse(readFileSync((DATOS+"/qa-roles-cuentas.json"), "utf8"))[process.env.CUENTA] } : dueno;
const [prefijo, ...rutas] = process.argv.slice(2);
const anchos = (process.env.ANCHOS ?? "1440,390").split(",").map(Number);
const browser = await chromium.launch();
const errores = [];
for (const ancho of anchos) {
  const alto = { 768: 1024, 1024: 768 }[ancho] ?? (ancho > 800 ? 900 : 844);
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, timezoneId: "America/Asuncion", locale: "es-PY", extraHTTPHeaders: { "x-forwarded-for": `10.66.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
  // TEMA=piedra-oscuro → cookie personal de apariencia (la misma que guarda Configuración › Apariencia).
  if (process.env.TEMA) await ctx.addCookies([{ name: "vocero-apariencia", value: encodeURIComponent(JSON.stringify({ tema: process.env.TEMA, letra: "inter", tamano: "normal", densidad: "normal" })), url: BASE }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errores.push(`${ancho} ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errores.push(`${ancho} console: ${m.text().slice(0, 200)}`); });
  await page.goto(BASE + "/login");
  await page.getByLabel("Correo", { exact: true }).fill(cuenta.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(cuenta.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => u.pathname !== "/login");
  for (const ruta of rutas) {
    // ruta|clic1|clic2…: cada clic es el nombre accesible de un botón (o radio) visible; «@n» = n-ésima tarjeta de turno.
    const [base, ...clics] = ruta.split("|");
    const r = base.replace("{hoy}", cuenta.hoy).replace("{manana}", cuenta.manana);
    await page.goto(BASE + r);
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(Number(process.env.ESPERA ?? 2500));
    for (const c of clics) {
      try {
        if (c.startsWith("@")) await page.locator("main button[aria-label*=':'] , main li button").filter({ visible: true }).nth(Number(c.slice(1))).click();
        else if (c.startsWith("r:")) await page.getByRole("radio", { name: c.slice(2) }).filter({ visible: true }).first().click();
        else await page.locator(`button:visible, [role=radio]:visible`).filter({ hasText: c }).first().click();
        if (process.env.TRAZA) console.log("  clic", c);
      } catch (e) { errores.push(`${ancho} clic «${c}»: ${e.message.split("\n")[0]}`); }
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(900);
    }
    const nombre = `${prefijo}-${ruta.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "inicio"}-${ancho}.png`;
    await page.screenshot({ path: `${dir}/${nombre}`, fullPage: process.env.FULL === "1" });
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    console.log(nombre, desborde ? "DESBORDE HORIZONTAL" : "");
  }
  await ctx.close();
}
await browser.close();
if (errores.length) console.log("ERRORES:\n" + [...new Set(errores)].join("\n"));
