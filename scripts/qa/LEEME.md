# Ayudantes de QA (servidor de prueba local)

Scripts que se usaron en las Partes 1–3 para sembrar datos, medir, capturar pantallas y correr pruebas de punta a punta contra un servidor de prueba **descartable** (base `piedra-qa-pg`). Nunca apuntarlos a una base con datos reales.

## Configuración (variables de entorno)

| Variable | Para qué | Por defecto |
|---|---|---|
| `QA_VOCERO_DIR` | Carpeta del panel (de ahí se toma Playwright) | `../../crm` |
| `QA_DATOS` | Credenciales y datos generados: `qa-cuenta.json`, `qa-roles-cuentas.json`, `qa.env`, `e2e/*.json`, `capturas/` | `%LOCALAPPDATA%\barberia-qa` |
| `QA_BASE` | URL del servidor de prueba | `http://localhost:3600` |

**Las credenciales nunca van en esta carpeta.** Viven en `QA_DATOS`, fuera del proyecto. Las rutas están en [rutas.mjs](rutas.mjs).

## Scripts

| Script | Qué hace |
|---|---|
| `sembrar.mjs` | Crea la cuenta de dueño de QA y datos de ejemplo; escribe `qa-cuenta.json` en `QA_DATOS` |
| `cuentas-roles.mjs` | Crea cuentas fijas de Recepción y Profesional (vinculada a «Carlos») y turnos de hoy |
| `capturar.mjs <prefijo> <ruta…>` | Capturas a 1440 y 390 px. `CUENTA=recepcion\|profesional`, `ANCHOS`, `TEMA`, `FULL=1`, `ESPERA` |
| `rubro.mjs`, `marca.mjs` | Cambian / restauran el rubro y la marca del local de prueba |
| `atencion-hoy.mjs` | Repone una atención realizada hoy (condición previa del e2e de gestión) |
| `medir.mjs`, `ttfb.mjs`, `sonda.mjs`, `sonda-directa.mjs`, `fuentes.mjs` | Mediciones de rendimiento (Parte 2) |
| `apis.mjs`, `una.mjs` | Consultas sueltas a la API con la sesión del dueño |
| `volumen.sql` | Carga de volumen (1500 chats, etc.) para medir rendimiento |
| `e2e/fixtures.mjs` | Prepara datos para los e2e. `abrir` abre el local 24 h; `restaurar` devuelve el horario |
| `e2e/e2e-barberia-reservas-ui.mjs` | E2E de reservas en Chromium real (12 checks) |
| `e2e/e2e-barberia-gestion-ui.mjs` | E2E de atenciones, cobros e Inicio (10 checks) |
| `e2e/historial.mjs` | Revisa el historial del cliente |

El e2e de roles está en `crm/scripts/e2e-barberia-roles.mjs`; el de la página pública de reservas, en `crm/scripts/e2e-barberia-reservas-web.mjs` (`BASE_URL`, `NEGOCIO`, 10 checks).

## Uso típico

```sh
# servidor de prueba en 3600 con las variables de QA_DATOS/qa.env
node scripts/qa/e2e/fixtures.mjs          # datos nuevos + local 24 h
node scripts/qa/e2e/e2e-barberia-reservas-ui.mjs
node scripts/qa/e2e/e2e-barberia-gestion-ui.mjs
node scripts/qa/e2e/fixtures.mjs restaurar
```

Los e2e necesitan `OWNER_EMAIL` y `OWNER_PASSWORD` (los de `qa-cuenta.json`).

En Git Bash, para pasar rutas como `/` o `/bookings`, usar `MSYS_NO_PATHCONV=1`. Cada inicio de sesión debería mandar un `x-forwarded-for` distinto: el límite es de 10 intentos por IP cada 10 minutos.
