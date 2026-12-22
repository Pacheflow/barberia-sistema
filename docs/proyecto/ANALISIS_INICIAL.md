# Análisis inicial: sistema de agendamientos para barberías

Fecha: 24 de octubre de 2026, America/Asuncion. Etapa: preparación y análisis estático. No se inició implementación.

## Alcance, método y estado de los originales

Se verificó la carpeta `C:\Users\axele\OneDrive\Desktop\Barberia_crm` antes de descargar: estaba vacía, sin repositorios ni informe previo. También se buscaron instrucciones `AGENTS.md` en los directorios superiores; no se encontraron. Se clonaron los dos remotos oficiales mediante Git, sin profundidad limitada, filtros ni selección de una sola rama. Se conservaron sus archivos, historial, referencias remotas y etiquetas. No hay submódulos declarados ni entradas Git de modo 160000 en los commits examinados.

| Dato | Vocero CRM | Nea Agent |
|---|---|---|
| Remoto origin | https://github.com/kevinrivm/vocero-crm.git | https://github.com/kevinrivm/nea-agent.git |
| Carpeta absoluta | `C:\Users\axele\OneDrive\Desktop\Barberia_crm\vocero-crm` | `C:\Users\axele\OneDrive\Desktop\Barberia_crm\nea-agent` |
| Rama descargada y activa | `main`, siguiendo `origin/main` | `main`, siguiendo `origin/main` |
| HEAD | `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4` | `249d05a78bc114fcef16e8ad8160abda362782ec` |
| Tag exacto en HEAD | `v2.5.0` | `v2.0.2` |
| Versión en manifiesto/runtime | `package.json`: `2.5.0` | La etiqueta es `v2.0.2`; el runtime lee `NEA_VERSION` y, sin ella, informa `dev` |
| `git describe --tags --always --dirty` | `v2.5.0` | `v2.0.2` |
| `git status --short --branch` | `## main...origin/main` | `## main...origin/main` |
| Estado del árbol y staging | Limpios; porcelain sin salida y ambos diff sin cambios | Limpios; porcelain sin salida y ambos diff sin cambios |
| Clon superficial | No (`false`) | No (`false`) |
| Archivos versionados en HEAD | 1.032 | 99 |
| Commits alcanzables desde HEAD | 396 | 135 |

`git fsck --full --no-reflogs` terminó sin diagnósticos en ambos repositorios. Estos datos proceden de la inspección Git local, no de la versión que anuncie una página web. La comprobación auxiliar `git submodule status` tropezó con una restricción del shell de Git en Windows; la ausencia de submódulos se comprobó después directamente con `git ls-files --stage` y la ausencia de `.gitmodules`.

Se leyeron las guías `AGENTS.md` de ambos proyectos y la constitución de Vocero. Se inspeccionaron README, manifiestos, lockfile, esquema, migraciones, controladores API, lógica de agenda, componentes administrativos, contrato del despacho, cliente de Nea, herramientas, perfil, workers y pruebas representativas. Es una revisión focalizada, no una auditoría exhaustiva de seguridad ni una certificación de ejecución.

Convenciones del informe:

- **Código verificado**: comportamiento localizado en los archivos de estos commits; no significa que se haya ejecutado.
- **Documentación**: declaración de README, especificaciones o guías; se identifica cuando no constituye evidencia de funcionamiento actual.
- **Inferencia/recomendación**: conclusión derivada del diseño observado o propuesta para una etapa futura.
- Las rutas de evidencia comienzan por `vocero-crm/` o `nea-agent/` y se resuelven desde la carpeta raíz indicada arriba. Las menciones de carpetas resumen sus archivos; los hallazgos principales citan archivos concretos.

No se instalaron dependencias, ejecutaron pruebas o scripts del repositorio, iniciaron servidores o contenedores, aplicaron migraciones ni accedieron a bases de datos. No se crearon archivos de credenciales, ramas, commits ni push. Los únicos contenidos nuevos fuera de los clones son este informe.

## A. Estructura de los proyectos

### Vocero CRM

```text
vocero-crm/
  src/app/                  Next.js App Router: páginas y route handlers
    (auth)/                 Login y registro
    (app)/                  Bandeja, contactos, pipeline, agente, laboratorio,
                            resultados, citas y configuración
    api/                    API interna, bot, webhooks, eventos, health y mocks
  src/components/           Interfaz React organizada por pantalla
  src/lib/                  Auth, DB/Drizzle, crypto, tiempo, Meta, IA y utilidades
  src/server/               Dominio: agenda, inbox, bots, despacho, webhooks, etc.
  drizzle/                  26 migraciones SQL: 0000 a 0025, journal y snapshots
  specs/                    Especificaciones y contratos por funcionalidad
  docs/                     OpenAPI, ADR, migración a 2.0 y documentación histórica
  tests/unit/               Vitest: lógica pura, mocks, contratos y guardas estáticas
  tests/e2e/                Guiones de aceptación
  scripts/                  Migrador, diagnóstico y arneses E2E, entre otros
  public/                   Archivos públicos y service worker
  .github/workflows/        CI y publicación de imagen
  Dockerfile                Build multietapa y servidor standalone
  docker-compose.yml        App, Nea, Postgres, Caddy; bucket opcional
  docker-compose.dev.yml    Solamente Postgres para desarrollo
```

El reparto entre `src/lib/`, `src/server/` y rutas permite aprovechar infraestructura sin mezclarla necesariamente con el nuevo dominio. El mapa de `AGENTS.md` es útil, pero algunas notas conservan referencias a versiones anteriores; para este informe prevalece el código. Evidencia: `vocero-crm/AGENTS.md`, `vocero-crm/src/app/(app)/layout.tsx`, `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/drizzle/meta/_journal.json`.

### Nea Agent

```text
nea-agent/
  app/main.py               FastAPI, lifespan, selección de clientes y health
  app/config.py             Configuración tipada
  app/dispatch.py           Entrada firmada y normalización del evento
  app/dispatch_store.py     Cola persistente del despacho
  app/dispatch_worker.py    Consumo, recuperación y handoff
  app/turn.py               Orquestación del turno y llamadas de herramientas
  app/tools.py              Catálogo y ejecución de acciones
  app/crm.py                Cliente de Vocero raíz: /api/bot/*
  app/crm_brains.py          Adaptador alternativo de Vocero Cloud: /api/brains/*
  app/multiorg.py            Contexto por organización para modo Cloud
  app/agenda.py             Sonda de capacidad de agenda con TTL
  app/profile.py            Perfil del negocio y fallback
  app/prompt.py              Instrucciones y composición del contexto
  app/llm.py                 Proveedor de IA y proxy del CRM
  app/db.py, state.py        Persistencia y modelos del estado conversacional
  app/sender.py, followup.py Envíos pendientes y seguimiento
  migrations/               8 migraciones SQL: 001 a 008
  tests/                    Pytest y mocks; integración con Postgres separada
  scripts/, selftest/        Arneses y pruebas de comportamiento
  examples/                 Brief de negocio de ejemplo
  docs/                     Documento de endurecimiento
  Dockerfile                Python 3.11, usuario sin privilegios y healthcheck
```

Nea no contiene una interfaz administrativa ni un motor propio de disponibilidad real. Conserva estado conversacional y un espejo de lo ofrecido; las reservas pertenecen al CRM. Evidencia: `nea-agent/app/crm.py`, `nea-agent/app/tools.py`, `nea-agent/app/state.py`, `nea-agent/migrations/001_init.sql`, `nea-agent/README.md`.

## B. Tecnologías y dependencias

### Vocero

| Capa | Declaración y resolución observadas |
|---|---|
| Runtime | `package.json` declara Node `>=20`; Docker y CI usan Node 22 |
| Gestor | `pnpm@11.5.0` en `packageManager`; verificar sus requisitos de runtime al instalar |
| Framework | Next.js `^15.1.3`, resuelto a **15.5.27** en lockfile |
| UI | React/React DOM **19.2.7**, Tailwind **3.4.19**, Lucide y dnd-kit |
| Lenguaje | TypeScript **5.9.3** resuelto; configuración estricta |
| Autenticación | Better Auth `^1.1.14`, resuelto a **1.6.23**, plugin organization |
| Datos | PostgreSQL 16 en Compose; Drizzle ORM **0.38.4**, drizzle-kit **0.30.6**, postgres-js **3.4.9** |
| Validación | Zod **3.25.76** resuelto |
| Pruebas | Vitest **2.1.9**, Playwright **1.61.1**, guiones E2E propios |
| Despliegue | Docker standalone, GHCR, Caddy; manifiestos para otras plataformas |

Evidencia: `vocero-crm/package.json`, `vocero-crm/pnpm-lock.yaml` (sección `importers`), `vocero-crm/tsconfig.json`, `vocero-crm/Dockerfile`, `vocero-crm/docker-compose.yml`, `vocero-crm/.github/workflows/ci.yml`.

El lockfile es la evidencia de versiones resueltas, no los mínimos de los rangos del manifiesto. Se detecta un punto a comprobar: `@better-auth/drizzle-adapter@1.6.23` declara peer `drizzle-orm: ^0.45.2`, mientras la dependencia directa resuelve `0.38.4`. Esto es una discrepancia estática de compatibilidad declarada; no se afirma que impida arrancar. Debe validarse con instalación congelada y pruebas de autenticación en la siguiente etapa, sin actualizar nada por iniciativa automática. Evidencia: `vocero-crm/pnpm-lock.yaml`.

### Nea

Python 3.11 en Docker y CI; README indica 3.11+. Dependencias de runtime fijadas en `requirements.txt`: FastAPI **0.141.1**, uvicorn **0.53.0**, httpx **0.28.1**, asyncpg **0.30.0**, openai **2.54.0**, pydantic-settings **2.15.0**, tzdata **2026.4**, pypdf **6.21.2**. Desarrollo: pytest **9.1.1**, pytest-asyncio **1.4.0**, respx **0.23.1** y pillow **12.3.0**. `pyproject.toml` configura pytest; no es un manifiesto de paquete con versión del producto.

Evidencia: `nea-agent/requirements.txt`, `nea-agent/requirements-dev.txt`, `nea-agent/pyproject.toml`, `nea-agent/Dockerfile`, `nea-agent/.github/workflows/tests.yml`, `nea-agent/app/version.py`.

Ambos originales incluyen licencia MIT. La reutilización deberá conservar los avisos de licencia correspondientes. Evidencia: `vocero-crm/LICENSE`, `nea-agent/LICENSE`.

## C. Módulos existentes que podemos aprovechar

### C1. Autenticación, organizaciones y usuarios

**Código verificado.** Vocero usa email/contraseña con Better Auth y su adaptador Drizzle. Crea un propietario inicial y cierra el registro público después de existir una organización, salvo `ALLOW_SIGNUP=true`. La sesión se contrasta con la membresía en base de datos; el propietario puede crear cuentas de equipo con rol `member`. Existe el concepto de `admin` en las utilidades de configuración, pero no un flujo propio completo para asignarlo en el endpoint de alta de equipo examinado.

Reutilizable: login, sesiones, alta inicial, pertenencia al negocio y cuentas de operadores. **Una cuenta de equipo no es un barbero reservable**: carece de agenda y servicios asociados.

Evidencia: `vocero-crm/src/lib/auth/index.ts`, `vocero-crm/src/lib/auth/session.ts`, `vocero-crm/src/lib/auth/roles.ts`, `vocero-crm/src/server/auth/on-signup.ts`, `vocero-crm/src/server/auth/registration.ts`, `vocero-crm/src/app/api/settings/team/route.ts`, `vocero-crm/src/lib/db/schema.ts`.

### C2. Contactos, conversaciones y gestión comercial

**Código verificado.** Hay contactos identificados por canal, conversaciones, mensajes, adjuntos, pipeline, leads, historial de etapas, notas internas y pausa de IA. La importación de contactos en lote evita crear conversaciones o leads artificiales y contempla reimportación sin duplicar contactos. Los eventos SSE actualizan la interfaz.

Reutilizable: ficha del cliente, historial, intervención humana, bandeja, búsqueda, importación y seguimiento comercial. El pipeline y sus importes no sustituyen un catálogo de servicios ni un historial económico de cada reserva.

Evidencia: `vocero-crm/src/lib/db/schema.ts` (`contact`, `conversation`, `message`, `lead`, `leadStageEvent`, `conversationNote`), `vocero-crm/src/server/inbox/ingest.ts`, `vocero-crm/src/server/contacts-import.ts`, `vocero-crm/src/server/leads/stage-history.ts`, `vocero-crm/src/server/events/bus.ts`, `vocero-crm/src/app/api/contacts/route.ts`, `vocero-crm/src/app/api/conversations/route.ts`.

### C3. WhatsApp

**Código verificado.** Usa WhatsApp Cloud API oficial y un cliente Graph centralizado. El webhook realiza handshake, comprueba el segmento secreto y valida la firma de Meta cuando `META_APP_SECRET` está definido. Guarda eventos de organizaciones reconocidas antes de acusar recibo y dispone de procesamiento/reintento persistente. La ingesta deduplica mensajes; los envíos aplican ventana del canal y guardas de prueba. Las credenciales del canal permanecen en Vocero, cifradas, y Nea envía por el gateway.

Reutilizable: recepción, identidad, mensajería, multimedia, plantillas, estados y toma humana. Debe configurarse la firma de Meta para una prueba real expuesta; el código permite omitirla y eso desactiva esa capa de comprobación.

Evidencia: `vocero-crm/src/app/api/webhooks/wa/[webhookToken]/route.ts`, `vocero-crm/src/server/inbox/webhook.ts`, `vocero-crm/src/server/webhooks/recibir.ts`, `vocero-crm/src/server/webhooks/eventos.ts`, `vocero-crm/src/server/webhooks/worker.ts`, `vocero-crm/src/server/inbox/ingest.ts`, `vocero-crm/src/server/inbox/send.ts`, `vocero-crm/src/server/whatsapp/credentials.ts`, `vocero-crm/src/lib/meta/client.ts`, `vocero-crm/src/lib/crypto/index.ts`.

### C4. Calendario, disponibilidad, horarios y bloqueos

**Código verificado.** La bandera `AGENDA=on` habilita Citas, Ajustes de Agenda y APIs. Apagada, las superficies de agenda devuelven 404. La disponibilidad se obtiene expandiendo los intervalos semanales del negocio en huecos UTC y restando citas activas y bloqueos. Soporta duración global, respiro entre candidatos, aviso mínimo, horizonte y zona IANA. Valores iniciales: 30 minutos, respiro 0, aviso 2 horas, horizonte 7 días, lunes a viernes 09:00–18:00 y `America/Mexico_City`.

Las reservas guardan duración histórica y estados `agendada`, `realizada`, `no_show`, `cancelada`. El operador crea reservas o bloqueos, reprograma, cancela, registra asistencia o reintenta enlaces. La UI tiene Día, Semana, Mes y Lista; consulta el rango visible y se actualiza con SSE.

Para IA, la consulta de disponibilidad **registra una oferta por conversación**. La creación exige un inicio ofrecido, revalida disponibilidad y traduce el conflicto de unicidad en `slot_taken`. Una oferta no constituye un bloqueo temporal de capacidad. La consulta admite reparto entre días y una fecha concreta con metadatos de cobertura.

Evidencia: `vocero-crm/src/server/agenda/flag.ts`, `vocero-crm/src/server/agenda/settings.ts`, `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/src/lib/time/slots.ts`, `vocero-crm/src/server/agenda/offers.ts`, `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/agenda/spread.ts`, `vocero-crm/src/app/api/bot/availability/route.ts`, `vocero-crm/src/components/bookings/bookings-client.tsx`, `vocero-crm/src/components/bookings/booking-drawer.tsx`, `vocero-crm/src/components/settings/agenda-client.tsx`.

### C5. PostgreSQL y Drizzle

**Código verificado.** El esquema central incluye tablas de auth, contactos, conversaciones, mensajes, leads, conocimiento, credenciales, agenda, despachos y webhooks. El dominio utiliza `organization_id` y el helper `scoped()` para filtrar por negocio. Esto es aislamiento aplicado en consultas, no una garantía universal de RLS demostrada por esta revisión.

En agenda hay una fila `calendar_settings` por organización; `booking` identifica negocio, contacto, conversación, inicio, duración, estado y conector; `offered_slot` relaciona conversación e inicio ofrecido. No hay columnas de profesional, servicio o precio de la cita en ese modelo. Los timestamps del CRM son sin zona y la conexión fija `TimeZone=UTC`; es un invariante que cualquier nuevo acceso SQL deberá respetar.

Las 26 migraciones de Vocero están versionadas con Drizzle. Nea usa asyncpg y SQL idempotente: conserva su conversación, historial, ofertas espejo, mensajes procesados, envíos pendientes y cola de despachos. Puede compartir la misma base mediante `DATABASE_SCHEMA=nea`; crea el esquema y ajusta su `search_path`. Las tablas heredadas del relay siguen presentes, aunque el flujo actual ya no las utiliza.

Evidencia: `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/lib/db/tenant.ts`, `vocero-crm/src/lib/db/index.ts`, `vocero-crm/drizzle.config.ts`, `vocero-crm/drizzle/0009_motor_agenda.sql`, `vocero-crm/drizzle/meta/_journal.json`, `nea-agent/app/db.py`, `nea-agent/migrations/001_init.sql`, `nea-agent/migrations/002_pending_send.sql`, `nea-agent/migrations/004_multiorg.sql`, `nea-agent/migrations/008_dispatch_inbox.sql`.

### C6. Contratos y endpoints relevantes

| Superficie | Autenticación y función actual | Evidencia |
|---|---|---|
| `/api/auth/[...all]` | Better Auth; sesiones de usuarios | `vocero-crm/src/app/api/auth/[...all]/route.ts` |
| `/api/contacts`, `/api/conversations` | Sesión y organización; clientes e hilos | `vocero-crm/src/app/api/contacts/route.ts`, `vocero-crm/src/app/api/conversations/route.ts` |
| `/api/calendar/settings` GET/PUT | Sesión; configuración global de agenda | `vocero-crm/src/app/api/calendar/settings/route.ts` |
| `/api/calendar/availability` GET | Sesión; huecos del operador, sin registrar oferta | `vocero-crm/src/app/api/calendar/availability/route.ts` |
| `/api/bookings` GET/POST | Sesión; listado y creación de cita/bloqueo; creación 201 | `vocero-crm/src/app/api/bookings/route.ts` |
| `/api/bookings/[id]` PATCH | Sesión; mover, cancelar, resultado y reintento de enlace | `vocero-crm/src/app/api/bookings/[id]/route.ts` |
| `/api/bot/profile` GET | API key; perfil, KB y configuración del proxy LLM | `vocero-crm/src/app/api/bot/profile/route.ts` |
| `/api/bot/context` GET | API key; contacto, lead, control humano, ventana y contexto de citas | `vocero-crm/src/app/api/bot/context/route.ts` |
| `/api/bot/availability` GET | API key + agenda; exige conversación, registra oferta y devuelve huecos | `vocero-crm/src/app/api/bot/availability/route.ts` |
| `/api/bot/bookings` POST/PATCH | API key + agenda; crear 201 y mover próxima cita 200; no cancelar | `vocero-crm/src/app/api/bot/bookings/route.ts` |
| `/api/bot/messages`, `/ficha`, `/handoff`, `/stage`, `/typing` | API key; envío y acciones conversacionales | Archivos `route.ts` correspondientes en `vocero-crm/src/app/api/bot/` |
| `/api/bot/llm/[...ruta]` POST | API key/Bearer; proxy con credencial IA del negocio | `vocero-crm/src/app/api/bot/llm/[...ruta]/route.ts`, `vocero-crm/src/server/bot/llm-proxy.ts` |
| `/api/bot/openapi.json` GET | Publicación del contrato del cerebro | `vocero-crm/src/app/api/bot/openapi.json/route.ts`, `vocero-crm/docs/openapi.json` |
| `/api/events` GET | Sesión; SSE | `vocero-crm/src/app/api/events/route.ts` |
| `/api/webhooks/wa/[webhookToken]` GET/POST | Segmento secreto y firma Meta condicional | `vocero-crm/src/app/api/webhooks/wa/[webhookToken]/route.ts` |
| `/api/health` GET | Salud del CRM | `vocero-crm/src/app/api/health/route.ts`, `vocero-crm/src/server/health.ts` |
| Nea `/vocero/dispatch` POST | HMAC del cuerpo crudo; persiste y confirma antes de procesar | `nea-agent/app/dispatch.py` |
| Nea `/health` GET | Base, versión y modo; no prueba toda la cadena IA/WhatsApp | `nea-agent/app/main.py` |

El gateway de Vocero acepta `X-API-Key` o `Authorization: Bearer` contra `BOT_API_KEY`, de al menos 16 caracteres; limita peticiones autenticadas por separado de intentos fallidos. Resuelve una organización de instancia mediante la primera fila de `organization`. No es un gateway multiempresa seleccionable por cada request. Evidencia: `vocero-crm/src/server/bot/auth.ts`.

### C7. Interfaz administrativa y permisos

**Código verificado.** Hay shell autenticado, bandeja, clientes, pipeline, perfil/KB del agente, laboratorio, resultados, citas y configuración de equipo, canales, IA y marca. Se pueden reutilizar navegación, componentes, estilos y calendario.

La protección de roles necesita revisión específica antes de ofrecer cuentas de barberos. `canConfigure()` distingue `owner`/`admin` de `member`, y el alta de equipo exige propietario. Sin embargo, `withAuth()` solamente comprueba sesión/membresía; el PUT de `/api/calendar/settings` y las acciones de `/api/bookings` examinadas no aplican un control de rol adicional. El layout de ajustes tampoco añade esa restricción. Por tanto, **no está implementada una separación fina entre dueño, recepcionista y barbero ni el acceso solo a su agenda**. Esto es una observación del código, no una prueba de explotación ejecutada.

Evidencia: `vocero-crm/src/lib/api.ts`, `vocero-crm/src/lib/auth/roles.ts`, `vocero-crm/src/lib/auth/session.ts`, `vocero-crm/src/app/api/settings/team/route.ts`, `vocero-crm/src/app/api/calendar/settings/route.ts`, `vocero-crm/src/app/api/bookings/[id]/route.ts`, `vocero-crm/src/app/(app)/settings/layout.tsx`, `vocero-crm/src/lib/nav.ts`.

### C8. Comunicación Vocero–Nea

**Código verificado.** Flujo actual:

```text
WhatsApp → webhook de Vocero → mensaje persistido → despacho/outbox de Vocero
        → POST firmado a Nea → cola durable de Nea → turno + herramientas
        → /api/bot/* de Vocero → reserva real o envío al canal
```

Vocero agrupa la ráfaga y envía un evento normalizado con organización, conversación, identidad y mensajes. Firma el JSON serializado con HMAC-SHA256 en `X-Vocero-Signature`; Nea valida el cuerpo crudo con la misma llave. En modo estándar se corresponden `BOT_API_KEY` y `CRM_BOT_API_KEY`. Nea persiste el despacho antes de confirmar, deduplica por organización y `dispatchId`, y procesa fuera de la petición. En recuperación de un turno iniciado utiliza handoff en lugar de repetir ciegamente efectos externos.

Hay pruebas gemelas del cuerpo y la firma; los errores de agenda y sus respuestas 201/200 están contemplados en el cliente. Esto aporta evidencia estática fuerte de compatibilidad, aunque todavía no se ha probado la pareja en ejecución.

Evidencia: `vocero-crm/src/server/brains/contract.ts`, `vocero-crm/src/server/brains/deliver.ts`, `vocero-crm/src/server/dispatch/outbox.ts`, `vocero-crm/src/server/dispatch/worker.ts`, `vocero-crm/tests/unit/despacho-contrato.test.ts`, `nea-agent/app/dispatch.py`, `nea-agent/app/dispatch_worker.py`, `nea-agent/app/dispatch_store.py`, `nea-agent/tests/test_despacho_raiz.py`, `nea-agent/tests/test_dispatch_durable.py`, `nea-agent/app/crm.py`.

### C9. Docker e instalación

**Código verificado.** Vocero dispone de build multietapa Node 22, salida standalone, healthcheck y migración al arrancar mediante `node migrate.mjs && node server.js`. Su entrypoint prepara permisos de medios y baja al usuario `vocero`. Compose configura app, Postgres 16, Nea **2.0.2**, Caddy y volúmenes persistentes; MinIO es opcional. El desarrollo tiene un Compose separado que solo levanta Postgres.

Nea usa Python 3.11-slim, uid/gid 10001, uvicorn y healthcheck. Su lifespan conecta y aplica las ocho migraciones antes de arrancar workers. En Compose comparten base, con Nea en esquema `nea` y conexión al CRM por `http://app:3000`.

**Precisión importante:** el Compose de Vocero referencia la imagen publicada de Nea; no construye automáticamente la carpeta hermana `../nea-agent`. También tiene `image` y `build` para Vocero: una prueba futura deberá decidir expresamente si valida imágenes publicadas o los códigos descargados. No son la misma evidencia.

Evidencia: `vocero-crm/Dockerfile`, `vocero-crm/vocero-entrypoint.sh`, `vocero-crm/docker-compose.yml`, `vocero-crm/docker-compose.dev.yml`, `vocero-crm/Caddyfile`, `vocero-crm/scripts/migrate.mjs`, `nea-agent/Dockerfile`, `nea-agent/app/main.py`, `nea-agent/app/db.py`.

### C10. Herramientas y conocimiento de Nea

| Necesidad | Implementación estándar contra estos originales | Evidencia |
|---|---|---|
| Consultar disponibilidad | `propose_slots` llama al CRM con `conversationId`; admite fecha concreta y mantiene espejo local | `nea-agent/app/tools.py`, `nea-agent/app/crm.py` |
| Reservar | `book_session`: el inicio debe pertenecer al espejo; CRM vuelve a validar oferta y capacidad | Los anteriores; `vocero-crm/src/server/agenda/service.ts` |
| Reprogramar | `reschedule_session`: valida oferta y llama PATCH; Vocero selecciona la próxima cita activa del contacto | Los anteriores; `vocero-crm/src/server/agenda/service.ts` (`rescheduleForConversation`) |
| Cancelar | No disponible en el modo estándar: requiere handoff. `cancel_session` existe para agenda v2 Cloud | `nea-agent/app/tools.py`, `nea-agent/app/crm_brains.py`, `vocero-crm/src/app/api/bot/bookings/route.ts` |
| Escalar | `handoff` y normalización de motivos; pausa IA en Vocero | `nea-agent/app/tools.py`, `nea-agent/app/crm.py` |
| Perfil del negocio | Primero perfil/KB del CRM; último perfil conocido si falla; luego brief y perfil mínimo | `nea-agent/app/profile.py` |
| Modelo | Llave propia opcional; sin ella, proxy `/api/bot/llm` del CRM | `nea-agent/app/main.py`, `nea-agent/app/llm.py`, `nea-agent/app/config.py` |

El perfil trae nombre, tono, saludo, instrucciones, reglas de escalado, rol y herramientas permitidas, más KB. Se refresca con TTL estándar de 300 segundos. En Vocero el rol de agente catalogado es `calificador`; no debe confundirse con roles de acceso de usuarios. No hay un catálogo estructurado de servicios/barberos en `BusinessProfile`. Los textos de KB podrían describir servicios, pero no garantizan que precio y duración coincidan con una reserva.

Evidencia: `nea-agent/app/profile.py`, `vocero-crm/src/server/bot/profile.ts`, `vocero-crm/src/lib/agent-roles.ts`, `vocero-crm/src/lib/db/schema.ts` (`agentProfile`, `kbEntry`).

El agente oculta herramientas de agenda si detecta que el CRM no la ofrece y distingue el 404 vacío de la bandera de un 404 JSON de conversación/cita inexistente. La sonda caduca a los 60 segundos por defecto. Sin soporte Cloud v2 no ofrece recordatorios de citas; el seguimiento conversacional existente no equivale a esos recordatorios. Evidencia: `nea-agent/app/agenda.py`, `nea-agent/app/crm.py`, `nea-agent/app/tools.py`, `nea-agent/app/followup.py`, `nea-agent/tests/test_promesas_sin_herramienta.py`.

## D. Limitaciones reales identificadas

### D1. Falta el dominio de barbería

**Código verificado.** Una única configuración y una única capacidad de agenda por negocio; no hay entidad de barbero, asignación profesional–servicio, catálogo de servicios con precio/duración ni vínculo de estos a `booking`. Dos barberos libres a la misma hora no pueden recibir sendas reservas reales porque el índice actual es por negocio e inicio. Los miembros de auth no solucionan esto.

Evidencia: `vocero-crm/src/lib/db/schema.ts` (`calendarSettings`, `booking`, `member`), `vocero-crm/drizzle/0009_motor_agenda.sql`, `vocero-crm/src/server/agenda/settings.ts`.

### D2. Unicidad de inicio no equivale a exclusión de intervalos

**Código verificado + inferencia del diseño.** `booking_org_active_slot_uq` impide el mismo `organization_id + scheduled_at` en reservas/bloqueos activos no test. No hay una exclusión de rangos en las migraciones examinadas. El cálculo previo sí elimina solapamientos conocidos, pero SELECT y escritura no están protegidos como una operación única de exclusión de intervalos.

Con una rejilla fija, homogénea y sin cambios simultáneos, el índice ayuda mucho. Con duraciones variables, intervalos semanales superpuestos, cambios de configuración o bloqueos arbitrarios, inicios distintos pueden solaparse. Ejemplo analítico: una cita 10:00–11:00 y un bloqueo 10:15–10:45 no chocan en ese índice. `createBlock()` inserta sin llamar a `findSlot()` ni verificar otros intervalos. No se reprodujo el caso contra una base.

**Consecuencia:** no se puede prometer todavía ausencia general de reservas solapadas, y menos con múltiples barberos. Se necesitará una garantía transaccional por profesional e intervalo que también cubra bloqueos, reprogramaciones y cambios de estado.

Evidencia: `vocero-crm/drizzle/0009_motor_agenda.sql`, `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/server/agenda/service.ts` (`createSessionBooking`, `createBlock`, `rescheduleBooking`), `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/tests/unit/booking-race.test.ts`.

### D3. Casos de disponibilidad que requieren endurecimiento

- `findSlot()` recalcula alrededor del día pedido y aplica aviso mínimo, pero no comprueba por sí mismo el límite absoluto de `maxDaysAhead` desde hoy. La consulta del bot sí aplica el horizonte; no es una regla central común a todos los caminos manuales. Evidencia: `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/src/app/api/bot/availability/route.ts`, `vocero-crm/src/app/api/calendar/availability/route.ts`.
- `getBusyIntervals()` filtra por inicio dentro del rango; no carga necesariamente un bloqueo iniciado antes del rango que siga ocupándolo. La consulta visual de citas sí tiene una búsqueda hacia atrás, pero no es el mismo camino del motor. Evidencia: `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/src/server/agenda/queries.ts`.
- Al mover una cita, `findSlot()` usa la duración global actual y la escritura conserva la duración histórica de la cita. Si la duración cambió, podría validar un intervalo más corto que el realmente trasladado. Evidencia: `vocero-crm/src/server/agenda/service.ts` (`rescheduleBooking`), `vocero-crm/src/server/agenda/settings.ts`.
- El respiro se utiliza para avanzar la generación de candidatos; no es una restricción de rango persistida alrededor de cada cita histórica. Los intervalos semanales se ordenan y limpian, pero no se fusionan ni rechazan sus superposiciones. Evidencia: `vocero-crm/src/lib/time/slots.ts` (`expandWorkingDayToUtc`), `vocero-crm/src/server/agenda/settings.ts` (`normalizeWeeklyHours`), `vocero-crm/src/server/agenda/availability.ts`.

Son hallazgos estáticos para diseñar pruebas futuras, no resultados de pruebas fallidas ejecutadas.

### D4. Ofertas reales y límites de la garantía frente a alucinaciones

**Código verificado.** El servidor rechaza reservas fuera de la oferta persistida y revalida al confirmar. Nea además comprueba su espejo y resincroniza los errores `slot_not_offered`/`slot_taken`. No existe garantía matemática de que el LLM nunca escriba una hora incorrecta en texto libre. La validación protege la operación de reserva; la honestidad de todas las respuestas exige pruebas de comportamiento adicionales.

`dia_confirmado` solicita la frase de confirmación, pero `_resolve_offered()` la registra; no es una comprobación determinista de que el mensaje del cliente autorice ese día. La confirmación de creación tiene texto final construido desde el resultado de la herramienta; la reprogramación devuelve instrucciones al modelo sin ese mismo objeto de confirmación. También las ofertas guardadas representan el catálogo devuelto por la API, que puede ser mayor que las tres opciones mostradas al cliente: “ofrecido” no demuestra por sí solo que se haya verbalizado cada opción.

Evidencia: `nea-agent/app/tools.py` (`_resolve_offered`, `_book_session`, `finalize_reply`, `_reschedule_session`), `nea-agent/app/turn.py`, `nea-agent/app/prompt.py`, `vocero-crm/src/server/agenda/offers.ts`, `vocero-crm/src/app/api/bot/availability/route.ts`, `vocero-crm/src/server/agenda/service.ts`.

### D5. Ciclo de cita y capacidades Cloud

El bot estándar mueve la próxima cita activa del contacto, no una cita elegida explícitamente por ID entre varias. Las ofertas solo distinguen instante/conversación; deberán distinguir también profesional, servicio y duración. No se observó una clave de idempotencia de creación de reservas que identifique una intención de negocio independientemente del inicio; el índice actual protege la colisión del horario, que es otro problema.

Nea tiene listado/selección/cancelación y recordatorios por capacidades del cliente **Cloud**. Eso no acredita que estos endpoints estén en `vocero-crm`: el CRM clonado publica `/api/bot/*`; su ruta de reservas prohíbe explícitamente cancelar por bot. No basta con activar `VOCERO_MODE=cloud` ni una variable para obtener esas funciones en los originales.

Evidencia: `vocero-crm/src/app/api/bot/bookings/route.ts`, `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/agenda/offers.ts`, `nea-agent/app/tools.py`, `nea-agent/app/crm.py`, `nea-agent/app/crm_brains.py`.

### D6. Disponibilidad externa y orientación a reuniones

Los conectores crean/mueven/borran reuniones y prueban conexión; no consultan free/busy. Google no sincroniza hacia el motor los compromisos externos. Para atención presencial puede utilizarse `enlace-fijo` sin enlace, sin pedir Zoom o Google. La dirección del local, profesional y servicio necesitarían contexto estructurado y presentación adecuada, en vez de depender del lenguaje de videollamada existente.

Evidencia: `vocero-crm/src/server/agenda/connectors/types.ts`, `vocero-crm/src/server/agenda/connectors/enlace-fijo.ts`, `vocero-crm/src/server/agenda/availability.ts`, `vocero-crm/docs/adr-002-conectores-de-agenda.md`, `nea-agent/app/tools.py` (`finalize_reply`).

### D7. Operación y escalabilidad

Vocero asume una instancia por negocio y un proceso para el bus SSE. El gateway del bot toma una organización de instancia. La presencia de `organization_id` y del modo multiorg de Nea no convierte esta pareja en un SaaS multiempresa listo. El consumidor de despachos de Nea es acotado y procesa uno por vez en cada proceso, un posible límite de latencia bajo carga que deberá medirse. La persistencia evita perder despachos aceptados, pero una recuperación puede derivar a humano y no completar automáticamente la acción solicitada.

Evidencia: `vocero-crm/src/server/events/bus.ts`, `vocero-crm/src/server/bot/auth.ts`, `vocero-crm/.specify/memory/constitution.md`, `nea-agent/app/dispatch_worker.py`, `nea-agent/app/dispatch_store.py`, `nea-agent/app/multiorg.py`.

### D8. Documentación, pruebas y estado de verificación

La documentación conserva capas históricas: partes del README de Nea muestran imagen y health `2.0.0`, aunque HEAD es `v2.0.2`; el README de Vocero menciona una transición con perfil Compose `nea`, mientras el Compose actual define el servicio sin ese perfil. `docs/openapi.json` declara versión de contrato `2.0.0`, distinta de la versión del producto `2.5.0`: no debe interpretarse como versión instalada. Specs antiguas y planes describen estados anteriores o futuros; su existencia no demuestra ejecución actual.

Evidencia: `nea-agent/README.md`, `nea-agent/CHANGELOG.md`, `vocero-crm/README.md`, `vocero-crm/docker-compose.yml`, `vocero-crm/docs/openapi.json`, `vocero-crm/docs/plan-1.5-y-2.0.md`, `vocero-crm/specs/README.md`.

Las pruebas inspeccionadas cubren disponibilidad pura, códigos de respuesta, ofertas, carreras de inicio mediante mocks, agenda por fecha, firmas gemelas, deduplicación, perfil y degradación. Nea tiene además tests de PgStore con un Postgres real, que se omiten sin `TEST_DATABASE_URL`; crean y eliminan bases desechables. El CI de Vocero corre tipos/lint/test/build con banderas apagadas y encendidas; el de Nea separa pytest general e integración PostgreSQL. Esto describe **pruebas presentes**, no resultados verdes comprobados en esta sesión ni el estado actual de CI remoto.

Evidencia: `vocero-crm/tests/unit/availability.test.ts`, `vocero-crm/tests/unit/booking-race.test.ts`, `vocero-crm/tests/unit/agenda-contract.test.ts`, `vocero-crm/tests/unit/agenda-huecos-por-fecha.test.ts`, `vocero-crm/.github/workflows/ci.yml`, `nea-agent/tests/test_agenda_vocero.py`, `nea-agent/tests/test_despacho_raiz.py`, `nea-agent/tests/test_pg_store.py`, `nea-agent/.github/workflows/tests.yml`.

## E. Componentes que necesitarían modificaciones posteriores

Estas son superficies probables de cambio, no cambios realizados ni un diseño aprobado.

| Componente | Extensión necesaria | Archivos base |
|---|---|---|
| Modelo de datos | Vincular profesional/servicio a reservas; guardar duración, precio y moneda históricos; nuevas restricciones e índices | `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/drizzle/0009_motor_agenda.sql`, `vocero-crm/drizzle.config.ts` |
| Disponibilidad | Calcular por profesional y servicio, excepciones, capacidad y duración efectiva | `vocero-crm/src/server/agenda/availability.ts`, `settings.ts`, `vocero-crm/src/lib/time/slots.ts` |
| Escrituras de agenda | Exclusión atómica de intervalos, idempotencia, selección explícita de cita, bloqueos y reprogramación coherentes | `vocero-crm/src/server/agenda/service.ts` |
| Oferta al cliente | Oferta ligada a profesional/servicio/duración; invalidación y versión de condiciones | `vocero-crm/src/server/agenda/offers.ts`, `spread.ts` |
| APIs web y bot | Propagar identificadores y capacidades, validar catálogo y publicar contratos compatibles | `vocero-crm/src/app/api/bookings/route.ts`, `vocero-crm/src/app/api/bot/bookings/route.ts`, `vocero-crm/src/app/api/bot/availability/route.ts`, `vocero-crm/docs/openapi.json` |
| Contexto del agente | Citas seleccionables, profesional, servicio, dirección y precios vigentes del catálogo | `vocero-crm/src/server/agenda/context.ts`, `vocero-crm/src/server/bot/profile.ts`, `vocero-crm/src/app/api/bot/context/route.ts` |
| UI administrativa | Vista por profesional, gestión de servicios/horarios y nuevas acciones de reserva | `vocero-crm/src/components/bookings/bookings-client.tsx`, `booking-drawer.tsx`, `vocero-crm/src/components/settings/agenda-client.tsx`, `vocero-crm/src/lib/nav.ts` |
| Autorización | Dueño/operador/barbero, control de operaciones y ámbito de agenda desde el servidor | `vocero-crm/src/lib/auth/roles.ts`, `vocero-crm/src/lib/api.ts`, `vocero-crm/src/app/api/settings/team/route.ts` |
| Cliente y herramientas Nea | Seleccionar servicio y barbero, pasar IDs y conservarlos en el espejo, elegir cita al mover/cancelar | `nea-agent/app/crm.py`, `nea-agent/app/tools.py`, `nea-agent/app/state.py`, `nea-agent/app/db.py` |
| Conducta y perfil Nea | Atención presencial, precios desde datos, preferencias de profesional y confirmación inequívoca | `nea-agent/app/prompt.py`, `nea-agent/app/profile.py`, `nea-agent/app/turn.py` |
| Verificación y operación | Contratos gemelos ampliados, pruebas de concurrencia y respaldo/restauración | `vocero-crm/tests/unit/booking-race.test.ts`, `vocero-crm/tests/e2e/us-agenda.md`, `nea-agent/tests/test_agenda_vocero.py`, `vocero-crm/docker-compose.yml` |

## F. Módulos nuevos probablemente necesarios

**Propuesta derivada de las ausencias del modelo actual**, especialmente `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/server/agenda/settings.ts`, `vocero-crm/src/server/agenda/service.ts` y `nea-agent/app/tools.py`:

1. **Profesionales:** ficha, estado activo, posible vínculo opcional con usuario; un barbero no tiene por qué tener acceso web.
2. **Servicios:** nombre, descripción, precio, moneda y duración; relación con profesionales habilitados y posibles variaciones si se requieren.
3. **Horarios por profesional y excepciones:** turnos semanales, descansos, ausencias, feriados y bloqueos; reglas explícitas de herencia del horario del local.
4. **Asignación y disponibilidad por recurso:** profesional elegido o “cualquiera disponible”, duración del servicio y respiro; una sola autoridad para web e IA.
5. **Integridad de reservas:** garantía de no solapamiento por profesional e intervalo, idempotencia, transiciones válidas y trazabilidad de cambios. Su mecanismo concreto requiere especificación y pruebas; no basta con añadir una columna al índice actual.
6. **Administración de barbería:** pantallas de profesionales/servicios/horarios, filtros y calendario por profesional, permisos de operación.
7. **Contrato conversacional de barbería:** consulta estructurada de catálogo, elección de servicio/profesional, confirmación de resumen y selección segura de una reserva existente.
8. **Verificación del dominio:** simultaneidad, duraciones mixtas, cambios de precio/horario, permisos y conducta de IA frente a errores o disponibilidad vacía.

No se presume que pagos, comisiones, inventario, sucursales, recordatorios o un SaaS multiempresa sean requisitos de esta primera versión. Los recordatorios, si se solicitan, necesitarían un módulo real de programación/envío y no únicamente instrucciones para el LLM.

## G. Ampliar Vocero frente a un módulo independiente integrado

| Criterio | Ampliar agenda dentro de Vocero con dominio separado | Servicio independiente de barbería integrado por API |
|---|---|---|
| Reutilización | Máxima de auth, contactos, UI, agenda y transacciones | CRM/canales reutilizados; catálogo, agenda y administración necesitan integración propia |
| Fuente de verdad | Reservas, bloqueos y clientes en un mismo dominio/base | Debe definirse cuál servicio manda; duplicar reservas genera desincronización |
| Instalación | Conserva app + Nea + PostgreSQL; menor cantidad de piezas | Añade servicio, contratos, health, despliegue y posiblemente frontend/auth adicional |
| Cambio necesario hoy | Esquema, motor, APIs, UI y herramientas | Esos cambios en el módulo más adaptación del CRM, contexto, UI y Nea |
| Integridad | Una transacción local puede proteger capacidad y escritura | La integridad vive en el servicio; sincronización al CRM exige idempotencia y recuperación |
| Seguimiento del original | Conflictos potenciales en agenda y migraciones; mitigables con límites claros | Menor cambio de dominio en el CRM, pero persiste el mantenimiento de adaptadores |
| Independencia futura | Menor; dominio extraíble si se diseña bien | Mayor; útil si se integrarán varios CRM o aplicaciones |
| Complejidad inicial estimada | Media-alta por corrección transaccional y contratos | Alta por dominio más coordinación entre servicios |

**Inferencia fundamentada:** para una barbería por instalación, extender Vocero con límites internos claros es el camino más corto y mantenible. El servicio separado empieza a justificarse si existe un requisito real de usar la agenda desde varios productos, escalarla independientemente o convertirla en plataforma multiempresa. Los requisitos actuales no lo exigen.

**No hay un punto de extensión de agenda externa listo:** el adaptador `AgendaConnector` actual resuelve la entrega de una reunión después de guardar la reserva. No reemplaza el cálculo de disponibilidad ni el almacenamiento de reservas. Por tanto, conectar un servicio independiente no consiste en añadir otro conector Zoom/Google: necesitaría un contrato y una capa de integración nuevos.

Evidencia de las dependencias que sostienen la comparación: `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/agenda/connectors/types.ts`, `vocero-crm/src/server/agenda/context.ts`, `vocero-crm/src/app/api/bookings/route.ts`, `vocero-crm/src/app/api/bot/bookings/route.ts`, `vocero-crm/docker-compose.yml`, `nea-agent/app/crm.py`, `vocero-crm/docs/adr-002-conectores-de-agenda.md`.

## H. Riesgos, dependencias y mantenimiento

| Riesgo | Evaluación y tratamiento propuesto | Evidencia |
|---|---|---|
| Capacidad incorrecta | Alto: el modelo global no sirve para varios barberos; especificar integridad por profesional/intervalo antes de ampliar | `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/server/agenda/service.ts` |
| IA que afirma más de lo verificado | Alto para confianza: reservar solo desde herramientas, confirmar resultado real y probar fechas, servicios y fallos | `nea-agent/app/tools.py`, `nea-agent/app/prompt.py`, `nea-agent/app/turn.py` |
| Confundir Cloud con raíz | Medio-alto: no reutilizar cancelación/recordatorios como si existiera su backend en este CRM | `nea-agent/app/crm_brains.py`, `vocero-crm/src/app/api/bot/bookings/route.ts` |
| Permisos insuficientes | Alto al introducir cuentas por profesional; controlar cada operación en servidor | `vocero-crm/src/lib/api.ts`, `vocero-crm/src/app/api/calendar/settings/route.ts` |
| Migraciones y actualización del original | Medio-alto: el dominio nuevo tocará tablas y contratos compartidos; mantener especificaciones y una secuencia de migraciones sin colisiones | `vocero-crm/drizzle/meta/_journal.json`, `vocero-crm/.specify/memory/constitution.md`, `vocero-crm/docs/adr-002-conectores-de-agenda.md` |
| Divergencia de contratos/mocks | Medio-alto: mantener errores, HTTP 201/200, cuerpo HMAC y compatibilidad aditiva | `vocero-crm/docs/openapi.json`, `nea-agent/app/crm.py`, `nea-agent/tests/test_agenda_vocero.py` |
| Versiones y runtime | Medio: lockfile y requisitos fijados no sustituyen instalación real; revisar peer Drizzle/Better Auth y Python elegido | `vocero-crm/pnpm-lock.yaml`, `nea-agent/requirements.txt`, ambos Dockerfile |
| Fecha y zona horaria | Alto si se configura mal: UTC en persistencia, zona del negocio explícita y verificación de America/Asuncion en ambos runtimes | `vocero-crm/src/lib/db/index.ts`, `vocero-crm/src/lib/time/slots.ts`, `nea-agent/app/tools.py`, `nea-agent/app/prompt.py` |
| Dependencias externas | WhatsApp requiere configuración Meta; IA requiere proveedor operativo. Sin IA hay bandeja manual, no reservas autónomas | `vocero-crm/src/lib/env.ts`, `vocero-crm/src/server/bot/llm-proxy.ts`, `nea-agent/app/llm.py` |
| Respaldo y recuperación | Alto para datos: respaldar Postgres, medios y clave de cifrado; compartir servidor no sustituye restauración comprobada | `vocero-crm/docker-compose.yml`, `vocero-crm/src/lib/crypto/index.ts`, `nea-agent/app/db.py` |
| Escalado horizontal | Medio en un local: SSE y estado en proceso de Vocero requieren diseño adicional para varias réplicas; medir cola de Nea | `vocero-crm/src/server/events/bus.ts`, `nea-agent/app/dispatch_worker.py` |
| Arranque con efectos | Alto si se apunta a base existente: contenedores y lifespan ejecutan migraciones automáticamente; usar entorno desechable | `vocero-crm/Dockerfile`, `nea-agent/app/main.py` |

La dificultad principal no está en dibujar un calendario: está en preservar capacidad, precio/duración históricos, permisos y coherencia entre respuesta conversacional y transacción real. No hay base para dar una estimación fiable en días sin cerrar las reglas del negocio y ejecutar primero la pareja original.

## I. Requisitos para una primera prueba local futura

### I1. Situación del equipo observada sin instalar ni ejecutar aplicaciones

Se localizaron comandos en PATH para Git, Node, pnpm, Python y Docker. Git informó `2.54.0.windows.1`. El Python encontrado está en `C:\Python314\python.exe`; el runtime probado por el CI y usado por la imagen de Nea es 3.11. **No se ha validado Python 3.14 con asyncpg y el resto de estos requisitos.** La presencia de `docker.exe` no confirma que Docker Desktop, el motor Linux o WSL estén disponibles o activos. Tampoco se comprobó la versión efectiva de Node/pnpm ni disponibilidad de puertos; el lanzador de pnpm encontrado pertenece al entorno de Codex.

### I2. Entorno mínimo y configuración que habrá que comprobar

1. Elegir una prueba reproducible: imágenes etiquetadas oficiales o ambos códigos descargados. Para código, preferir Node 22 y Python 3.11 como Docker/CI; verificar que pnpm 11.5.0 sea utilizable. Comprobar Docker Linux/WSL si se elige esa vía. Evidencia: ambos Dockerfile, `vocero-crm/package.json`, `nea-agent/.github/workflows/tests.yml`.
2. Base PostgreSQL 16 **desechable**, permisos de conexión y migración; esquema `nea` para compartir sin mezclar tablas. Las migraciones de Vocero y Nea tienen mecanismos diferentes. No usar una base con datos previos. Evidencia: `vocero-crm/docker-compose.dev.yml`, `vocero-crm/scripts/migrate.mjs`, `nea-agent/app/main.py`, `nea-agent/app/db.py`.
3. Definir, en una etapa autorizada, las variables obligatorias del CRM: `APP_BASE_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY` (32 bytes en base64) y `META_WEBHOOK_VERIFY_TOKEN`. Para Compose, también contraseña PostgreSQL y dominio. Para Meta real, `META_APP_SECRET`. Los tokens del canal y del proveedor pueden configurarse desde la UI. Evidencia: `vocero-crm/src/lib/env.ts`, `vocero-crm/.env.example`, `vocero-crm/docker-compose.yml`.
4. Habilitar agenda y conectar cerebro: `AGENDA=on`, `BOT_API_KEY`, `BRAIN_DISPATCH_URL` y `BRAIN_HEALTH_URL`; en Nea, `CRM_BASE_URL`, `CRM_BOT_API_KEY`, `DATABASE_URL`, `DATABASE_SCHEMA=nea`. Usar el modo estándar, sin `VOCERO_MODE=cloud`. Evidencia: `vocero-crm/src/server/bot/auth.ts`, `vocero-crm/src/server/brains/config.ts`, `nea-agent/app/config.py`.
5. Resolver direcciones según ejecución: procesos en host usan localhost; dentro de Docker los nombres de servicio (`app`, `nea`, `postgres`). El Compose de producción no publica directamente 3000/8000; entra por Caddy en 80/443. La guía local de Caddy usa `DOMAIN=localhost`, con certificado interno que requiere una decisión de confianza local. Evidencia: `vocero-crm/docker-compose.yml`, `vocero-crm/docker-compose.dev.yml`, `vocero-crm/Caddyfile`.
6. Configurar perfil y conocimiento del negocio, el proveedor IA y un modelo con herramientas. Sin `LLM_API_KEY`, Nea usa la credencial del CRM mediante el proxy; si hay llave propia, usa su proveedor configurado. Verificar saldo/conectividad y compatibilidad de herramientas del modelo. Evidencia: `nea-agent/app/main.py`, `nea-agent/app/llm.py`, `nea-agent/app/profile.py`, `vocero-crm/src/server/bot/llm-proxy.ts`.
7. Configurar zona **America/Asuncion** explícitamente en la agenda; comprobar conversión y etiquetas en Node y Python. Si se necesita respaldo de zona de Nea, revisar `AGENT_TIMEZONE`; Compose no lo expone actualmente como variable propia del servicio. No conservar por accidente el default CDMX. Evidencia: `vocero-crm/src/server/agenda/settings.ts`, `nea-agent/app/config.py`, `nea-agent/app/prompt.py`, `vocero-crm/docker-compose.yml`.
8. Persistencia de medios escribible y volúmenes definidos; evitar puertos o nombres de proyectos que colisionen con servicios del equipo. Evidencia: `vocero-crm/vocero-entrypoint.sh`, `vocero-crm/docker-compose.yml`, `vocero-crm/docker-compose.dev.yml`.

Ninguna de esas variables o credenciales se creó en esta etapa.

### I3. Prueba inicial que convendría autorizar después

Primero comprobar el comportamiento original sin adaptar barbería: auth y organización inicial, agenda única, oferta, reserva, reprogramación y cancelación manual. Empezar con mocks en **desarrollo**, porque están inhabilitados en producción. Los arneses existentes pueden escribir datos y no se ejecutaron aquí.

Para WhatsApp real se necesitarán número/cuenta y app de Meta configurados, permisos/tokens adecuados y URL HTTPS de webhook alcanzable por Meta; localhost por sí solo no basta. Mantener `ALLOWED_WA_IDS` con destinatarios de prueba. No hace falta Zoom, Google ni Zernio para probar WhatsApp y agenda local: usar `enlace-fijo` sin enlace para simular una cita presencial.

Evidencia: `vocero-crm/src/lib/env.ts` (`isMockEnabled`), `vocero-crm/src/lib/dev-guard.ts`, `vocero-crm/specs/001-vocero-core/quickstart.md`, `vocero-crm/tests/e2e/us-agenda.md`, `nea-agent/README.md` (prueba contra raíz), `nea-agent/scripts/e2e_contra_raiz.py`, `nea-agent/app/config.py`, `vocero-crm/src/server/agenda/connectors/enlace-fijo.ts`.

Criterios de verificación propuestos para esa etapa:

- Health de ambos y versión/commit del artefacto realmente ejecutado; login y rol correctos.
- Disponibilidad en la zona elegida; horario no ofrecido rechazado; horario ocupado rechazado sin falsa confirmación.
- Dos reservas simultáneas del **mismo inicio**: una sola ganadora en el diseño actual. Probar aparte solapamientos con inicios distintos y bloqueos para documentar sus límites.
- Cambio de duración y posterior reprogramación, bloqueos que cruzan medianoche y horizonte máximo.
- Firma inválida, despacho repetido, caída de CRM/LLM y toma humana.
- Cambio de agenda o cancelación desde la web reflejado en el contexto de Nea; no prometer cancelación ni recordatorios inexistentes en modo estándar.
- Tests de instalación/tipos/lint/build y suites existentes según sus propios procedimientos, siempre en entorno desechable; `test_pg_store.py` no debe apuntar a una base valiosa.

Estos criterios se apoyan en `vocero-crm/tests/unit/booking-race.test.ts`, `vocero-crm/tests/unit/agenda-contract.test.ts`, `vocero-crm/tests/unit/agenda-context.test.ts`, `nea-agent/tests/test_agenda_vocero.py`, `nea-agent/tests/test_dispatch_durable.py`, `nea-agent/tests/test_pg_store.py` y los hallazgos D2–D5. No se afirma que ya hayan pasado.

## J. Recomendación técnica fundamentada

**Recomendación:** conservar Vocero como autoridad de contactos, conversaciones y reservas; mantener Nea como servicio conversacional; ampliar posteriormente el dominio de agenda dentro de Vocero con módulos internos de profesionales, servicios y horarios, una API compatible y garantías transaccionales por intervalo/profesional. Evitar crear un segundo motor de reservas en Nea.

La razón es concreta: ya existen la bandeja, auth, administración, calendario, ofertas persistidas, gateway, despliegue conjunto y pruebas de contratos. Un servicio independiente obligaría a mantener la sincronización de esos mismos datos y no encaja directamente en los conectores actuales. Para una instalación por barbería, ese coste no aporta una ventaja exigida por el objetivo. Evidencia: `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/agenda/offers.ts`, `vocero-crm/src/server/agenda/connectors/types.ts`, `vocero-crm/docker-compose.yml`, `nea-agent/app/crm.py`.

**Compatibilidad de los originales:** sí, parecen diseñados y alineados para trabajar juntos en modo estándar. El Compose de Vocero 2.5.0 referencia precisamente Nea 2.0.2; coinciden firma, autenticación, rutas, ofertas y códigos de creación/reprogramación. La compatibilidad observada es estática; la compatibilidad operativa de estos commits queda pendiente de la prueba local autorizada. Evidencia: `vocero-crm/docker-compose.yml`, `vocero-crm/src/server/brains/contract.ts`, `vocero-crm/src/app/api/bot/bookings/route.ts`, `nea-agent/app/dispatch.py`, `nea-agent/app/crm.py`, las pruebas gemelas citadas en C8.

Antes de cualquier implementación conviene acordar las reglas de negocio: elección obligatoria u opcional de barbero, servicios combinables o uno por reserva, precio/duración por profesional, antelación y cancelación, permisos y política frente a reservas simultáneas del mismo cliente. Después, especificar modelo y contrato antes de tocar código, como requiere además la constitución del original para cambios de datos o APIs publicadas. Evidencia de esa exigencia del proyecto: `vocero-crm/.specify/memory/constitution.md`, principio VI.

**Estado final de esta etapa:** repositorios originales preservados y análisis documentado. No se inició instalación, ejecución ni desarrollo. Se detiene el trabajo a la espera de próximas instrucciones.
