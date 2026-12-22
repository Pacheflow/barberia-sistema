import { VOCERO_PKG, DATOS, BASE } from "./rutas.mjs";
// Cuentas fijas de Recepción y Profesional (vinculada a «Carlos») para las capturas de la Parte 3.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const { request } = createRequire(VOCERO_PKG)("playwright");
const S = DATOS;
const base = BASE, api = "/api/barberia/v1";
const ip = () => `10.55.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const entrar = async (email, password) => {
  const ctx = await request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base, "x-forwarded-for": ip() } });
  const r = await ctx.post("/api/auth/sign-in/email", { data: { email, password } });
  if (!r.ok()) throw Error(`login ${email} ${r.status()} ${await r.text()}`);
  return ctx;
};
const pedir = async (ctx, path, method = "GET", data) => {
  const r = await ctx.fetch(path, { method, ...(data !== undefined ? { data } : {}) });
  const t = await r.text();
  if (!r.ok()) throw Error(`${method} ${path} ${r.status()} ${t}`);
  return JSON.parse(t);
};
const dueno = JSON.parse(readFileSync(S + "/qa-cuenta.json", "utf8"));
const O = await entrar(dueno.email, dueno.password);
const archivo = S + "/qa-roles-cuentas.json";
let cuentas = existsSync(archivo) ? JSON.parse(readFileSync(archivo, "utf8")) : null;
if (!cuentas) {
  const suf = randomUUID().slice(0, 4);
  const cat = await pedir(O, `${api}/professionals`);
  const carlos = cat.professionals.find((p) => p.name === "Carlos");
  cuentas = {
    recepcion: { name: "Lucía Benítez", email: `lucia.${suf}@example.com`, password: `Recep-${randomUUID().slice(0, 8)}` },
    profesional: { name: "Carlos Duarte", email: `carlos.${suf}@example.com`, password: `Prof-${randomUUID().slice(0, 8)}`, professionalId: carlos.id },
  };
  for (const [rol, c] of Object.entries(cuentas)) {
    const temporal = `temp-${randomUUID().slice(0, 8)}`;
    await pedir(O, "/api/settings/team", "POST", { name: c.name, email: c.email, password: temporal, role: rol, ...(c.professionalId ? { professionalId: c.professionalId } : {}) });
    const ctx = await entrar(c.email, temporal);
    await pedir(ctx, "/api/account/password", "POST", { currentPassword: temporal, newPassword: c.password });
  }
  writeFileSync(archivo, JSON.stringify(cuentas, null, 2));
}
// Turnos de hoy para Carlos y Diego, si todavía no tienen.
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
const cat = await pedir(O, `${api}/professionals`);
const servicio = cat.services.find((s) => s.active && Number(s.priceAmount) > 0 && cat.assignments.some((a) => a.serviceId === s.id && a.professionalId === cuentas.profesional.professionalId));
const clientes = (await pedir(O, `${api}/clients?q=`)).contacts.filter((c) => c.name && !/QA|F4|Roles|navegador/.test(c.name));
const lista = await pedir(O, `${api}/bookings?from=${hoy}&to=${hoy}`);
let n = 0;
for (const nombre of ["Carlos", "Carlos", "Diego", "Ana"]) {
  const pro = cat.professionals.find((p) => p.name === nombre && p.active);
  if (!pro) continue;
  const ya = lista.bookings.filter((b) => b.professionalId === pro.id && b.kind === "session" && b.status === "agendada").length;
  if (ya >= (nombre === "Carlos" ? 2 : 1)) continue;
  const disp = await pedir(O, `${api}/availability`, "POST", { serviceId: servicio.id, professionalId: pro.id, from: hoy, to: hoy });
  const op = disp.options[n % Math.max(disp.options.length, 1)] ?? disp.options[0];
  if (!op) { console.log("sin horario para", nombre); continue; }
  const oferta = await pedir(O, `${api}/offers`, "POST", { serviceId: servicio.id, professionalId: pro.id, startUtc: op.startUtc });
  await pedir(O, `${api}/bookings`, "POST", { contactId: clientes[n % clientes.length].id, offerToken: oferta.offerToken, operationKey: randomUUID() });
  console.log("turno", nombre, op.startTime);
  lista.bookings.push({ professionalId: pro.id, kind: "session", status: "agendada" });
  n += 2;
}
console.log("cuentas listas:", Object.keys(cuentas).join(", "), "hoy", hoy);
