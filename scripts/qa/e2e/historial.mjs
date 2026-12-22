import { VOCERO_PKG, DATOS, BASE } from "../rutas.mjs";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(VOCERO_PKG)("playwright");
const S = DATOS;
const cuenta = JSON.parse(readFileSync(S + "/qa-cuenta.json", "utf8"));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Asuncion" });
const page = await ctx.newPage();
const errores = []; page.on("pageerror", e => errores.push(e.message));
await page.goto(BASE + "/login");
await page.getByLabel("Correo", { exact: true }).fill(cuenta.email);
await page.getByLabel("Contraseña", { exact: true }).fill(cuenta.password);
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL(u => u.pathname !== "/login");
const { contacts } = await (await page.request.get(BASE + "/api/barberia/v1/clients?q=Cliente F4")).json();
for (const c of contacts) {
  await page.goto(BASE + "/contacts/" + c.id, { timeout: 90000 });
  if (await page.getByText(/^Cobrado Gs\./).count()) {
    await page.getByRole("heading", { name: c.name, exact: true }).waitFor();
    console.log("historial OK:", c.name, "|", (await page.getByText(/^Cobrado Gs\./).first().innerText()));
    await page.screenshot({ path: S + "/capturas/f6-historial-cliente-390.png", fullPage: true });
    break;
  }
}
await page.goto(BASE + "/");
await page.getByText("Cobrado", { exact: true }).first().waitFor();
console.log("Inicio OK; desborde:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), "errores:", errores);
await browser.close();
