# Etapa 2 — Instalación y validación local

Fecha: **24 de octubre de 2026**, America/Asuncion. Los logs de los contenedores usan UTC y algunos muestran 25 de octubre; corresponde a la misma sesión local.

## Resultado ejecutivo

**Vocero funciona localmente, Nea funciona y la comunicación autenticada está verificada.** Los tres servicios quedan encendidos y sanos. La agenda original permite consultar disponibilidad, reservar por la API del operador, reprogramar, cancelar y bloquear desde la web. Se conservan los datos tras reiniciar aplicaciones y PostgreSQL.

**URL de acceso:** http://127.0.0.1:3300/login

La cuenta inicial de propietario ya fue creada. Las credenciales ficticias están exclusivamente en `.local-etapa2/acceso-local.json`; este informe no reproduce la contraseña. La pantalla de Agente muestra Nea en línea, pero el interruptor queda apagado y no hay proveedor IA ni WhatsApp real configurados.

Resultados principales:

- Vocero: **build, tipos y lint aprobados; 1.389 tests aprobados en 122 archivos**.
- Nea: **559 tests aprobados**, con `TEST_DATABASE_URL` configurada para incluir las pruebas reales de PostgreSQL. No hubo tests omitidos en esa ejecución.
- Arnés funcional local: **29 comprobaciones aprobadas y 4 limitaciones confirmadas**. Las limitaciones no se corrigieron ni se contabilizaron como funcionalidades correctas.
- Reinicio: mismo usuario, 10 contactos, 10 entradas de agenda y 2 despachos de Nea antes/después. Posteriormente se creó otro bloqueo desde la web: estado final **11 entradas históricas, 2 citas activas y 1 bloqueo activo**.
- Originales: ambos repositorios conservan sus commits, rama `main` y árboles de trabajo limpios.

**No equivale a una aprobación para producción ni a una validación de atención autónoma con IA real.** Sí hay evidencia suficiente para pasar a la planificación del módulo multi-barbero, contemplando los defectos de integridad y reglas de negocio que se detallan abajo. No se comenzó esa planificación ni implementación.

## A. Entorno y código realmente ejecutados

### Herramientas y recursos

| Elemento | Resultado observado |
|---|---|
| Sistema | Windows con Docker Desktop y backend Linux/WSL2 |
| Docker Desktop | 4.88.1, build 237512 |
| Docker Engine / cliente | 29.7.2; contexto `desktop-linux`; `linux/amd64` en servidor |
| Docker Compose | 5.4.0 |
| Git | 2.54.0.windows.1 |
| Node en Windows | 24.15.0; no se sustituyó |
| pnpm en Windows | 11.25.0; no se sustituyó |
| Python en Windows | 3.14.4; no se utilizó para Nea ni se sustituyó |
| Node de imágenes y pruebas Vocero | **22.23.4**, procedente de `node:22-alpine` del Dockerfile original |
| pnpm de la construcción | **11.5.0**, declarado por el proyecto |
| Python de Nea | **3.11.17**, procedente de `python:3.11-slim` original |
| PostgreSQL nuevo | **16.14**, imagen `postgres:16-alpine` |
| Recursos Docker disponibles | 16 CPU lógicas y aproximadamente 7,43 GiB de RAM asignada |
| Memoria del equipo al inicio | Aproximadamente 15,35 GiB totales y 3,2 GiB libres; lectura puntual |
| Disco C al inicio | Aproximadamente 258 GB libres |
| Puertos elegidos | 3300 y 8300 libres al comprobarlos; publicados únicamente en `127.0.0.1` |

Docker ya estaba iniciado. Había otros proyectos en ejecución, incluidos servicios en 3100, 8000, 8080, 8100 y 55432. Se inspeccionaron para evitar colisiones; no se detuvieron ni modificaron sus contenedores, redes o volúmenes.

El acceso al socket Docker y parte del inventario de Windows requirió ejecutar comandos fuera del sandbox. No se cambió la configuración global de Docker Desktop ni la de los runtimes.

### Versiones verificadas

| Proyecto | Rama / tag | Commit completo | Imagen local |
|---|---|---|---|
| Vocero | `main` / `v2.5.0` | `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4` | `barberia-etapa2/vocero:2.5.0-380ce97` |
| Nea | `main` / `v2.0.2` | `249d05a78bc114fcef16e8ad8160abda362782ec` | `barberia-etapa2/nea:2.0.2-249d05a` |

Los dos códigos locales se construyeron mediante sus Dockerfiles originales. No se ejecutaron las imágenes publicadas de Vocero o Nea como sustituto de los repositorios. Sí se descargaron las imágenes base oficiales y las dependencias que dichos Dockerfiles indican.

Se pasaron los build args `SOURCE_COMMIT` a ambos y `NEA_VERSION=2.0.2` a Nea. Tras arrancar y tras reiniciar:

- Vocero: `version=2.5.0`, `commit=380ce97`, `commitVerified=true`.
- Nea: `version=2.0.2`, `commit=249d05a`, `commitVerified=true`, `mode=estándar`, `llm=crm`.

Evidencia: `.local-etapa2/logs/build-inicial.log`, `.local-etapa2/logs/persistencia-api.json`; fuentes: `vocero-crm/Dockerfile`, `nea-agent/Dockerfile`, `vocero-crm/src/lib/version.ts`, `nea-agent/app/version.py`.

## B. Instalación y configuración aplicada

### Preparación

Se revisaron el análisis inicial, las guías de ambos repositorios, la documentación oficial de instalación, los Dockerfiles, Compose y la configuración obligatoria. Los commits coincidían con los esperados. No existían archivos `.env` propios en los repositorios ni carpeta `.local-etapa2` o informe de esta etapa antes de comenzar.

Toda la configuración y los arneses auxiliares se crearon en:

`C:\Users\axele\OneDrive\Desktop\Barberia_crm\.local-etapa2`

No se creó ni modificó configuración versionada dentro de los originales. `ANALISIS_INICIAL.md` se conservó.

### Servicios y almacenamiento

Proyecto Compose: **`barberia-etapa2`**, definido en `.local-etapa2/compose.yml`.

| Servicio | Contenedor | Acceso | Persistencia |
|---|---|---|---|
| Vocero | `barberia-etapa2-app-1` | `127.0.0.1:3300` → 3000 | `barberia-etapa2_app_data` en `/data` |
| Nea | `barberia-etapa2-nea-1` | `127.0.0.1:8300` → 8000 | Tablas propias en el esquema `nea` |
| PostgreSQL | `barberia-etapa2-postgres-1` | Solo red Docker del proyecto, sin puerto publicado | `barberia-etapa2_pg_data` |

Base nueva: **`vocero_local`**. Se comprobó explícitamente antes del primer arranque de aplicaciones que tenía **cero tablas en `public`**. El volumen tenía la etiqueta Compose `com.docker.compose.project=barberia-etapa2` y no existía en el inventario inicial.

Las migraciones originales se aplicaron al arrancar las aplicaciones: las de Vocero mediante su migrador del contenedor y las ocho SQL de Nea desde su lifespan. La inspección final encontró 36 tablas en `public`, 7 en `nea` y la tabla de seguimiento de Drizzle en `drizzle`.

No se levantaron Caddy, MinIO, Zoom, Google ni canales adicionales. Para esta instalación local se publica HTTP en loopback directamente desde Vocero; no se necesita dominio, certificado ni publicación en Internet.

### Variables y secretos

Se generaron aleatoriamente contraseña PostgreSQL, secreto Better Auth, clave de cifrado de 32 bytes, token de verificación Meta, secreto Meta y clave compartida del bot. Viven en `.local-etapa2/.env`; sus valores no se imprimieron ni se incluyen aquí.

Configuración no secreta relevante:

| Variable / ajuste | Valor |
|---|---|
| `APP_BASE_URL` | `http://127.0.0.1:3300` |
| `DATABASE_URL` | Base `vocero_local`, host Docker `postgres`, puerto interno 5432; credencial local omitida |
| `BRAIN_DISPATCH_URL` | `http://nea:8000/vocero/dispatch` |
| `BRAIN_HEALTH_URL` | `http://nea:8000/health` |
| `CRM_BASE_URL` de Nea | `http://app:3000` |
| `BOT_API_KEY` / `CRM_BOT_API_KEY` | Misma clave aleatoria local; valor omitido |
| `DATABASE_SCHEMA` de Nea | `nea` |
| `AGENDA` | `on` |
| Zona de agenda en la base | **`America/Asuncion`** |
| `AGENT_TIMEZONE` de Nea | **`America/Asuncion`** |
| Reloj de sistema de contenedores | UTC; no sustituye la zona del negocio |
| Allowlist de Nea | Únicamente una identidad ficticia de pruebas |
| Proveedor IA / WhatsApp real | No configurados |
| Conector de agenda | `enlace-fijo`, sin enlace |

Se ejecuta el build standalone original con `NODE_ENV=production`, como establece su Dockerfile, **dentro de una instalación local de prueba**. Esto deshabilita los mocks de desarrollo del CRM. No se alteró esa lógica ni se presentaron las pruebas de mocks como una conversación con IA real.

### Redes y dificultades de preparación resueltas

Inicialmente se utilizó solo una red `internal: true`. Los healthchecks internos funcionaban, pero Docker no publicaba los puertos hacia Windows en esa configuración. Se añadió la red propia `barberia-etapa2_local_access`, de tipo bridge, a app y Nea. PostgreSQL y los tests mantienen la red interna `barberia-etapa2_default`.

El acceso publicado sigue limitado a `127.0.0.1`; no hay puertos sobre `0.0.0.0` ni un despliegue público. La red bridge permite salida de app/Nea: no se afirma un aislamiento absoluto de Internet. No se configuró ningún token real ni proveedor pago.

La validación de Compose detectó también un formato incorrecto en la primera generación del archivo auxiliar de variables. Se corrigió antes de construir o iniciar la base; no se tocó configuración previa del usuario.

Evidencia: `.local-etapa2/compose.yml`, `.local-etapa2/logs/build-inicial.log`, `.local-etapa2/logs/postgres-inicial.log`, `.local-etapa2/logs/arranque-aplicaciones.log`, `.local-etapa2/logs/arranque-puertos-locales.log`.

## C. Validación de Vocero desde navegador y API

| Comprobación | Resultado |
|---|---|
| Página local y formulario de acceso | Aprobada |
| Creación del primer propietario desde el navegador | Aprobada; organización inicial y cuenta creadas |
| Login y sesión | Aprobada; también mediante la API original |
| Sesión tras recargar y reiniciar servicios | Aprobada |
| Cerrar sesión y volver a entrar desde el navegador | Aprobada después del reinicio |
| Bandeja | Aprobada; conversaciones ficticias de la demo visibles |
| Contactos | Aprobada; 8 de demo y 2 contactos ficticios nuevos |
| Pipeline | Aprobada; tarjetas y etapas cargadas |
| Agente | Aprobada; Nea en línea v2.0.2 y herramientas de agenda visibles |
| Calendario | Aprobada; vistas mensual, día y lista; reservas del 26 de octubre visibles |
| Ajustes de agenda | Aprobada; configuración cargada y botón Guardar produjo “Guardado” |
| Equipo | Aprobada; propietario visible y formulario de alta disponible |
| Crear usuarios adicionales | No ejecutada; no era necesaria para comprobar el propietario y navegación |
| Alta/salida de mensajes reales | No ejecutada; sin WhatsApp real |

Se inspeccionó el mecanismo de demo antes de usarlo: el endpoint `/api/seed/demo` exige dominio vacío y el seed contiene contactos y conocimiento ficticios de “Ferretería El Martillo”. Se llamó una sola vez al inicio, antes de crear nuestros contactos. No se ejecutó una recarga forzada que pudiera reemplazar datos.

El conocimiento de la demo permanece de ferretería: **no se transformó el producto en barbería**. Los dos contactos añadidos se llaman “Prueba local agenda 1” y “Prueba local agenda 2”. No se enviaron mensajes a los teléfonos ficticios ni se configuró conexión a Meta.

La discrepancia Better Auth/Drizzle del análisis inicial **no bloqueó el build, el registro, la sesión, las consultas ni el nuevo login después de reiniciar**. Eso acredita los flujos probados; no elimina la discrepancia de peer dependencies ni valida todas las capacidades de Better Auth.

Evidencia: `.local-etapa2/logs/validacion-api.json`, `.local-etapa2/logs/persistencia-api.json`, captura final; fuentes: `vocero-crm/src/lib/auth/index.ts`, `vocero-crm/src/app/api/seed/demo/route.ts`, `vocero-crm/src/server/seed/demo.ts`, `vocero-crm/pnpm-lock.yaml`.

## D. Validación funcional de la agenda original

Las operaciones se ejercieron sobre las APIs originales autenticadas del operador y del bot. Se verificaron también la configuración y el calendario reales en el navegador, y se creó y quitó un bloqueo desde la interfaz. El arnés no modifica código del producto: `.local-etapa2/validar-api.mjs` es un cliente HTTP de pruebas.

### Configuración y flujo normal

Para disponer de un horario determinista de prueba se guardaron todos los días de 09:00 a 18:00, duración 30 minutos, respiro 0, aviso mínimo 0 y horizonte 7 días. Es configuración ficticia, no una recomendación para el negocio final.

| Prueba | Resultado observado | Clasificación |
|---|---|---|
| Guardar/leer jornada, duración y zona | HTTP 200; `America/Asuncion` persistida | Aprobada |
| Zona inexistente | HTTP 422 | Aprobada |
| Disponibilidad del 26/10 | 18 huecos de 30 minutos antes de reservar | Aprobada |
| Crear cita manual | HTTP 201, ID persistido | Aprobada |
| Reprogramar manualmente | HTTP 200; mismo ID y nuevo inicio | Aprobada |
| Cancelar y repetir cancelación | HTTP 200 en ambos intentos | Aprobada |
| Dos creaciones concurrentes con el mismo inicio | Una HTTP 201 y otra HTTP 409 | Aprobada |
| Crear bloqueo | HTTP 201 | Aprobada |
| Intentar reservar dentro de un bloqueo existente | HTTP 409 `slot_taken` | Aprobada |
| Reserva de 30 minutos dentro de una cita existente de 60 | HTTP 409 `slot_taken` | Aprobada |
| Cita fuera de la jornada, a las 07:00 | HTTP 409 | Aprobada |
| Cita en fecha pasada | HTTP 409 | Aprobada |
| Ver citas en calendario después de reiniciar | Dos citas activas visibles | Aprobada |
| Bloqueo desde web y quitarlo | Creación visible y estado “Quitado” tras cancelar | Aprobada |
| Otro bloqueo web con fecha/hora explícitas | 26/10, 17:00–17:30; SQL `20:00 UTC` | Aprobada |

Las creaciones de tipo `source=manual` se probaron por `/api/bookings`; no se afirma que exista un formulario de alta de cita de cliente en la rejilla equivalente a su botón “Bloquear horario”. El calendario sí permite consultar y actuar sobre citas existentes.

### Limitaciones reproducidas, sin corregir

1. **Bloqueo que se cruza con una cita: admitido.** Se creó una cita de 12:00–13:00 y, después, un bloqueo de 12:15–12:30. El servidor aceptó el bloqueo con HTTP 201. La unicidad del inicio no detecta ese solapamiento. Se cancelaron los datos conflictivos de esta prueba.

2. **Cambio de duración seguido de reprogramación: admite solapamiento.** Se creó una cita con duración histórica de 60 minutos. Se cambió la configuración global a 30 y se creó un obstáculo de 13:30–14:00 en otro día. Reprogramar la cita larga a las 13:00 fue aceptado con HTTP 200, aunque conserva 60 minutos y se cruza con el obstáculo. Ambos registros se cancelaron al terminar la prueba.

3. **Horizonte manual no aplicado centralmente.** Con agenda de 7 días, crear por la API manual una cita para el **13 de noviembre**, a 20 días de la fecha local de prueba, respondió HTTP 201. La consulta del bot para esa fecha, en cambio, devolvió `beyond_horizon` y no ofreció huecos. La cita lejana de prueba fue cancelada.

4. **Cancelación por bot no disponible en modo estándar.** La ruta de reservas del gateway devuelve HTTP 405 para DELETE; el código original publica POST/PATCH y deja cancelar al equipo. No se activaron capacidades Cloud ni se inventó un endpoint de cancelación.

Estas comprobaciones son exitosas como **reproducciones del comportamiento**, pero los casos 1–3 no cumplen la integridad deseada para la futura barbería. No se deben resumir como “la agenda no permite solapamientos”.

Fuentes relacionadas: `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/drizzle/0009_motor_agenda.sql`, `vocero-crm/src/app/api/bot/bookings/route.ts`. Resultados efectivos: `.local-etapa2/logs/validacion-api.json`.

### Zona horaria

Se contrastaron fechas reales en configuración, API, UI, Node y Python. Ejemplos:

- `2026-10-26T12:00:00Z` se muestra como **09:00** en America/Asuncion.
- La cita conservada de `2026-10-26T18:00:00Z` se muestra como **15:00–15:30**.
- Python/ZoneInfo devolvió `2026-10-26T15:00:00-03:00` para ese instante.
- El bloqueo web final de **17:00** quedó en PostgreSQL como `2026-10-26 20:00:00`, bajo el invariante UTC del CRM.

No se conservaron los defaults CDMX en la agenda ni en el respaldo de Nea. La tabla del CRM usa timestamps sin zona con sesión UTC; no se cambió ese esquema.

### Alcance pendiente

No se reprodujeron todos los escenarios posibles del análisis estático: bloqueo iniciado el día anterior que atraviesa el rango, horarios semanales superpuestos, carrera de intervalos con inicios diferentes, cambios de estado simultáneos y comportamiento de múltiples réplicas. El rechazo secuencial de intervalos ya ocupados y los solapamientos mediante bloqueos/reprogramación sí se verificaron como se describe arriba. No se ejecutaron pruebas de carga ni benchmarks.

## E. Validación de Nea y contratos

| Comprobación | Evidencia / resultado |
|---|---|
| Arranque y migraciones propias | Ocho migraciones aplicadas; esquema `nea` |
| Health | HTTP 200, `db=ok`, versión y commit verificados |
| Clave compartida | Nea obtuvo contexto y perfil del CRM con HTTP 200 |
| Sonda de agenda | `/api/bot/availability` sin conversación devolvió 422, que el cliente interpreta como agenda disponible |
| Herramientas del gateway | Disponibilidad, creación 201 y reprogramación 200 probadas sobre la app real |
| Oferta | Horario no ofrecido rechazado con `409 slot_not_offered` |
| Fecha fuera de horizonte | `beyond_horizon` en consulta del bot |
| Firma incorrecta | Nea devolvió 401 |
| Firma válida | Nea devolvió 200 y persistió el despacho |
| Despacho repetido | ACK 200 y una sola fila para su `dispatchId` |
| Función `entregar` del CRM original | Ejecutada desde el código local en contenedor de validación; Nea aceptó el evento con `{ok:true}` |
| Falta de proveedor IA | Proxy CRM devolvió 402 `sin_credencial`; Nea agotó tres intentos y registró handoff `error` por HTTP 200 |

Hubo dos despachos sintéticos:

- `validacion-local-etapa2-001`: firma preparada por el arnés HTTP local; ejecutó contexto, perfil, intento de proxy LLM y derivación a humano sin mensaje real.
- `validacion-funcion-original-002`: enviado usando **la función original `entregar` de Vocero**, compilada desde el checkout sin modificarlo; Nea confirmó recepción y su allowlist impidió procesar la identidad demo ajena a la lista.

La inspección de `nea.dispatch_inbox` mostró **una fila por cada ID**, ambas en `done`. La prueba de la función original no se presenta como un mensaje real que haya recorrido webhook de Meta → ingesta → outbox completo. Ese flujo con proveedor/canal real no se ejecutó.

El error 402 aquí es **esperado por ausencia deliberada de credencial**, no un cobro ni un rechazo de un servicio contratado. Los logs incluyen el error de proveedor agotado y el handoff correcto. No hubo una conversación autónoma con un LLM externo y no se afirma que health la demuestre.

Evidencia: `.local-etapa2/logs/validacion-api.json`, `.local-etapa2/logs/despacho-funcion-original-final.log`, `.local-etapa2/logs/servicios-runtime.log`; fuentes: `nea-agent/app/crm.py`, `nea-agent/app/dispatch.py`, `nea-agent/app/dispatch_worker.py`, `vocero-crm/src/server/brains/deliver.ts`.

## F. Pruebas automatizadas y comandos

### Construcción original

Desde la raíz del proyecto:

```powershell
docker compose --env-file .local-etapa2/.env -f .local-etapa2/compose.yml --progress plain build app nea
```

Resultado: **ambas imágenes construidas**, sin cambiar Dockerfiles, lockfiles, versiones declaradas o código. Vocero ejecutó `pnpm install --frozen-lockfile` y `pnpm build`, con compilación, tipos y lint aprobados. Nea instaló `requirements.txt` bajo Python 3.11. La resolución de dependencias transitivas de Python es la que permite su requirements original; el estado instalado está registrado en `.local-etapa2/logs/nea-runtime-dependencias.txt`.

### Vocero: tipos, lint y Vitest

Se exportó la etapa `deps` del Dockerfile original a `barberia-etapa2/vocero-deps:2.5.0`. Los tests recibieron el checkout como montaje de solo lectura, lo copiaron al filesystem efímero del contenedor y utilizaron los node_modules originales de esa etapa. No se instaló `node_modules` en Windows.

Comandos efectivos dentro del contenedor, equivalentes a los scripts originales:

```sh
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js .
node node_modules/vitest/vitest.mjs run --maxWorkers 2 --minWorkers 1
```

| Comprobación | Resultado |
|---|---|
| Typecheck | Exit 0 |
| ESLint | Exit 0 |
| Vitest | Exit 0; **122 archivos y 1.389 tests aprobados** |
| Tiempo de Vitest | 195,24 segundos en esa ejecución |

El límite de workers es una configuración del ejecutor para controlar recursos; no modifica tests ni comportamiento del producto. El contenedor de esta suite estaba sin red. Incluye las suites existentes de disponibilidad, ofertas, contratos, firma, errores, sandbox y traducción de carreras de reserva; la carrera real del mismo inicio se probó además por HTTP.

La primera invocación mediante `pnpm typecheck/lint/test` sobre el árbol copiado intentó reinstalar módulos automáticamente y abortó con `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`. **Esas primeras invocaciones no llegaron a ejecutar las comprobaciones**. Se conservaron sus logs y se repitieron los ejecutables ya instalados directamente, con los resultados anteriores. No se habilitó una reinstalación para hacer pasar las pruebas ni se cambiaron dependencias.

Evidencia final: `.local-etapa2/logs/vocero-direct-typecheck.log`, `vocero-direct-lint.log`, `vocero-direct-unit.log`, `vocero-direct-resumen.log`. Intento inicial conservado: `vocero-typecheck.log`, `vocero-lint.log`, `vocero-unit.log` y `vocero-checks-resumen.log`, en la misma carpeta de logs.

### Nea: suite completa e integración PostgreSQL

Se creó una imagen auxiliar a partir de la imagen local de Nea que añade **los requisitos de desarrollo originales** de `requirements-dev.txt`. El código se montó de solo lectura. La variable de tests apuntó exclusivamente al contenedor PostgreSQL nuevo del proyecto; estas pruebas crean/borran sus bases temporales, como indica su implementación. No se apuntó a otra instalación ni a datos de valor.

```powershell
docker compose --env-file .local-etapa2/.env -f .local-etapa2/compose.yml run --rm --no-deps nea-checks
```

Comando dentro del contenedor:

```sh
python -m pytest -q -p no:cacheprovider
```

Resultado: **559 passed in 63.38s**, exit 0. Incluye tests de herramientas, contratos con Vocero mediante mocks, despacho durable y PgStore con PostgreSQL real. Los tests de contrato con mocks no sustituyen la prueba entre los servicios, que se documentó por separado en E.

Evidencia: `.local-etapa2/logs/nea-pytest.log`, `.local-etapa2/Dockerfile.nea-checks`, `nea-agent/tests/test_pg_store.py`, `nea-agent/.github/workflows/tests.yml`.

### Otros arneses y pruebas omitidas

Ejecutados:

```powershell
node .local-etapa2/validar-api.mjs
node .local-etapa2/verificar-persistencia.mjs
docker compose --env-file .local-etapa2/.env -f .local-etapa2/compose.yml run --rm --no-deps signer-check
```

El primer intento del arnés auxiliar de firma llamó equivocadamente el binario ELF de esbuild a través de Node; se corrigió **solo el comando auxiliar** para invocar su ejecutable. La función original del producto no se modificó y el intento final aprobó. Ambos logs se conservaron.

No ejecutados:

- Los arneses E2E originales que exigen una app con mocks de desarrollo (`scripts/e2e-selftest.mjs`, calendario/resultados y similares). Se mantuvo el runtime del Dockerfile original, que desactiva esos mocks. Se verificaron manualmente por navegador y mediante el arnés HTTP las operaciones descritas, sin presentar estas pruebas como si fueran dichos arneses oficiales.
- Conversación completa con IA externa, laboratorio con juez LLM, multimedia con proveedor, WhatsApp real, canales opcionales y conectores Zoom/Google: no están configurados y no forman parte de esta etapa sin servicios externos.
- Carga, escalado horizontal y una auditoría exhaustiva de permisos: fuera de la validación realizada.

**Ninguna suite original ejecutada finalmente falló.** Hubo dos problemas de preparación del ejecutor, resueltos sin tocar el código, y las limitaciones funcionales de D que permanecen sin corregir.

## G. Persistencia y reinicio

Se guardó una fotografía SQL de los recuentos, se detuvieron únicamente app/Nea, se reinició únicamente el PostgreSQL de este proyecto, se esperó su healthcheck y se iniciaron nuevamente app/Nea. No se eliminaron contenedores ni volúmenes para esta prueba.

| Dato | Antes del reinicio | Después |
|---|---:|---:|
| Usuarios | 1 | 1 |
| Contactos | 10 | 10 |
| Entradas de agenda históricas | 10 | 10 |
| Entradas agendadas en ese momento | 2 | 2 |
| Despachos persistidos en Nea | 2 | 2 |

La reserva `bk_2d1g90v1w0c5oozjienf` siguió agendada para el **26 de octubre, 15:00–15:30**, con duración 30, origen manual y su contacto ficticio. Se confirmó por API, SQL y calendario. El nuevo login dio HTTP 200; también se cerró y abrió sesión en el navegador.

Las migraciones de ambos servicios volvieron a ejecutarse sin errores de esquema. La zona continuó siendo America/Asuncion. Los volúmenes quedan conservados. Después del reinicio se completó una prueba adicional de edición de fecha/hora del bloqueo web, que elevó el total final a 11 entradas, con dos citas y un bloqueo activos.

Evidencia: `.local-etapa2/logs/persistencia-antes.log`, `.local-etapa2/logs/persistencia-despues.log`, `.local-etapa2/logs/persistencia-api.json`, `.local-etapa2/logs/servicios-runtime.log`.

## H. Problemas, recomendaciones y límites

### Antes de construir el módulo multi-barbero

1. **Definir una garantía de no solapamiento por profesional e intervalo**, aplicable a crear, bloquear, mover y reactivar. La unicidad actual por negocio e inicio no es suficiente; dos de las reproducciones mostraron cruces reales.
2. **Validar la duración efectiva de la cita al moverla**, no solamente la duración global vigente.
3. **Centralizar jornada, aviso y horizonte** en las reglas comunes de escritura. La API manual pudo saltarse el horizonte.
4. Especificar identidad del profesional, servicio, precio/duración históricos y alcance de permisos antes de ampliar esquema y contratos.
5. Decidir expresamente si habrá cancelación por IA y selección entre varias reservas. El gateway estándar actual no ofrece esa cancelación.
6. Mantener la discrepancia de peer Better Auth/Drizzle como punto de mantenimiento. No bloqueó estos flujos; cualquier actualización requiere una etapa autorizada y pruebas propias.

No se aplicó ninguna de estas correcciones. Se puede avanzar a **planificar** con la base original validada; no se debe dar por resuelta la integridad requerida para varios barberos ni habilitar operación real con estos hallazgos pendientes.

### Observaciones operativas

- Las etiquetas base de Docker (`node:22-alpine`, `python:3.11-slim`, `postgres:16-alpine`) son las originales. Las versiones patch efectivas están registradas en A y en logs; reconstruir en otra fecha puede resolver otras patches/transitivas sin que cambie el checkout.
- No hay errores críticos inesperados que impidan uso manual. El error de LLM sin credencial y su handoff fueron inducidos deliberadamente. También aparece un aviso de permisos de caché al consultar pip como usuario no root; no impidió ejecutar Nea.
- En un primer llenado automatizado del diálogo de bloqueo, fecha/hora no se aplicaron y se creó el horario inicial del formulario. Se canceló ese bloqueo. Repitiendo con controles de teclado y comprobando valores antes de guardar se obtuvo correctamente 26/10 a las 17:00, corroborado en SQL. No se atribuye el primer intento a un defecto del motor ni se modificó la UI para resolverlo.
- La demo puede contener horas, textos y monedas de México en su conocimiento. Es contenido ficticio original; la agenda de esta validación se configuró explícitamente para Paraguay.
- Los tests auxiliares son herramientas de validación de esta etapa. `validar-api.mjs` crea datos y no está diseñado para repetirse indiscriminadamente sobre la base ya poblada; no forma parte del procedimiento de uso normal.

## I. Uso de la instalación

### Abrir e iniciar sesión

Abrir **http://127.0.0.1:3300/login**. El propietario inicial ya existe; consultar `.local-etapa2/acceso-local.json` localmente para acceder. No reenviar ese archivo ni el `.env`. El registro público se cierra tras el primer propietario según el comportamiento original.

Vocero queda abierto también en una pestaña del navegador del chat, mostrando la lista de reservas. La captura de evidencia es `.local-etapa2/logs/calendario-validado-final.png`.

### Iniciar, detener y consultar estado

En PowerShell, desde la raíz:

```powershell
Set-Location 'C:\Users\axele\OneDrive\Desktop\Barberia_crm'
$localCompose = @('--env-file', '.local-etapa2/.env', '-f', '.local-etapa2/compose.yml')
```

Iniciar las imágenes ya construidas y esperar su salud:

```powershell
docker compose @localCompose up -d --no-build --pull never --wait postgres app nea
```

Detener sin borrar datos:

```powershell
docker compose @localCompose stop app nea postgres
```

Ver estado y logs:

```powershell
docker compose @localCompose ps
docker compose @localCompose logs --tail 100 app nea postgres
```

Health local: `http://127.0.0.1:3300/api/health` y `http://127.0.0.1:8300/health`.

No ejecutar `down -v`, `volume rm` ni limpiezas globales. El `.env`, la clave de cifrado y los dos volúmenes forman parte de esta instalación. No hace falta reconstruir ni instalar dependencias para abrirla de nuevo.

### Qué se puede explorar

- Bandeja, contactos y pipeline con la demo ficticia.
- Agente y conocimiento original; Nea aparece conectado, sin respuestas automáticas por falta de IA/canal y con interruptor apagado.
- Ajustes de Agenda: horario, 30 minutos, aviso, horizonte y America/Asuncion.
- Citas: Día/Semana/Mes/Lista; el **26 de octubre** hay citas ficticias a las **10:00** y **15:00**, y bloqueo a las **17:00**.
- Panel de una cita para reprogramar/cancelar y bloqueo manual desde la web.
- Equipo y configuración del propietario.

Las operaciones sobre datos ficticios modifican únicamente esta base local. No enviar mensajes reales ni pegar credenciales de producción en esta instalación.

## Estado final de los repositorios

```text
vocero-crm: ## main...origin/main
HEAD: 380ce97eef2150e56ff2d0d3a92ef33883fdb9e4
nea-agent: ## main...origin/main
HEAD: 249d05a78bc114fcef16e8ad8160abda362782ec
```

`git diff` y `git diff --cached` sin cambios en ambos. No se crearon ramas, commits ni push; no se actualizaron repositorios o dependencias versionadas. No se modificaron esquemas, migraciones o funcionalidades. Solo se añadieron este informe y los archivos auxiliares locales fuera de los originales.

**Etapa detenida tras la validación. El entorno queda disponible; no se comenzó el módulo de barbería.**
