// Rutas de los ayudantes de QA, configurables por variables de entorno.
//   QA_VOCERO_DIR  carpeta del panel (por defecto ../../crm de este repo)
//   QA_DATOS       credenciales y datos generados (qa-cuenta.json, fixtures, capturas).
//                  Por defecto %LOCALAPPDATA%\barberia-qa: FUERA del proyecto, nunca acá.
//   QA_BASE        URL del servidor de prueba (por defecto http://localhost:3600)
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
const aqui = path.dirname(fileURLToPath(import.meta.url));
export const VOCERO_DIR = process.env.QA_VOCERO_DIR ?? path.resolve(aqui, "../../crm");
export const VOCERO_PKG = path.join(VOCERO_DIR, "package.json");
export const DATOS = (process.env.QA_DATOS ?? path.join(process.env.LOCALAPPDATA ?? homedir(), "barberia-qa")).replace(/\\/g, "/");
export const BASE = process.env.QA_BASE ?? "http://localhost:3600";
mkdirSync(DATOS + "/e2e", { recursive: true });
mkdirSync(DATOS + "/capturas", { recursive: true });
