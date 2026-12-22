# Arquitectura de Barbería — conciliación con la implementación actual

Revisión documental posterior a Vocero `b648d1b` y Nea `e84e75a`. La [referencia vigente](ESTADO_ACTUAL.md) distingue implementación y validación. Esta actualización no desarrolla funciones ni certifica pruebas nuevas.

## Cambio incorporado: equipo y roles

La decisión original de postergar Recepción y las cuentas de Profesionales fue superada por la implementación de Parte3. Hoy existen `owner`, `admin`, `recepcion` y `profesional`. Ver [matriz y reglas](../roles-y-accesos.md). La restricción owner/admin del cuerpo histórico ya no describe todas las operaciones actuales.

- Dueño/Admin configuran; Dueño gestiona Admin/Recepción/Profesional y Admin solo Recepción/Profesional, sin administrar cuentas superiores.
- Recepción opera agenda, clientes y bandeja del negocio; registra atenciones/cobros individuales sin totales generales ni configuración.
- Profesional opera su perfil vinculado, clientes asociados e indicadores propios; sin bandeja, bloqueos ni configuración. La política opcional muestra ocupación ajena anonimizada, sin autorizar operaciones sobre esos turnos.
- El profesional del catálogo puede existir sin cuenta; crear una cuenta de ese rol exige vínculo. Contraseñas temporales, bloqueo, cierre de sesiones, SSE filtrado y auditoría están implementados.
- El bot sigue limitado a conversación/reservas propias, sin administración ni herramientas de cobro.

Fuentes de Vocero: `src/lib/auth/permisos.ts`, `src/server/equipo/`, `src/server/barberia/alcance-http.ts`, `gestion-http.ts`, `drizzle/0032_roles_equipo.sql`. Se inspeccionaron sin iniciar el sistema ni aplicar0032.

## Arquitectura y evolución comprobada

Una instalación/un negocio, Vocero modular, Nea separado y PostgreSQL como autoridad. No hay un segundo motor de reservas. Equipo añade membresías vigentes por petición, vínculo profesional, auditoría y visibilidad de eventos; no una plataforma SaaS.

El código también incorpora Piedra/vocabulario por rubro y ajustes de rendimiento: SSE compartido por pestaña, caché de sesión por render y endpoint de no leídos. No se hizo una medición nueva de rendimiento.

## Definición original de Etapa3.1 — archivo histórico íntegro

El cuerpo siguiente conserva el diseño anterior. «Sin implementación», «propuesto», owner/admin como único acceso y roles «posteriores» corresponden a aquella fecha; no al código actual. La conciliación anterior sustituye esas afirmaciones para la consulta vigente y conserva la trazabilidad de las decisiones.

---

# Arquitectura — barbería V1.0 dentro de Vocero

**Etapa 3.1 · 25 de octubre de 2026 · Definición V1.0 para revisión y aprobación. Diseño no implementado.** La secuencia de desarrollo es progresiva, pero WhatsApp + IA reales son obligatorios para el lanzamiento comercial.

Raíz: `C:\Users\axele\OneDrive\Desktop\Barberia_crm`. Las rutas citadas son relativas a esta raíz. Las carpetas y archivos marcados como **propuestos** no existen todavía y no se han creado. Reglas funcionales y decisiones comerciales: `ESPECIFICACION_FUNCIONAL.md`, especialmente R01–R16, indicadores 3.10, AC01–AC24 y D01–D15.

## 1. Arquitectura y fundamento

**Recomendación:** ampliar Vocero como monolito modular, mantener Nea como proceso separado y PostgreSQL como única autoridad de reservas. Una barbería por instalación. No añadir backend, Redis, broker, proveedor de calendario ni plataforma SaaS.

**V1.0 obligatoria:** agenda multibarbero, profesionales, servicios, clientes, automatización oficial de WhatsApp con Nea y gestión operativa con walk-ins, finalización, cobros básicos y estadísticas. Reservar/mover/cancelar debe validarse con WhatsApp y modelo reales. Panel manual sin IA es un incremento de desarrollo y un modo de contingencia; no es un lanzamiento comercial completo. Recordatorios son una mejora planificada condicionada, no sustituyen ese gate ni lo bloquean por plantillas pendientes.

| Base revisada | Versión / rama | Commit |
|---|---|---|
| Vocero CRM | v2.5.0 / main | `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4` |
| Nea Agent | v2.0.2 / main | `249d05a78bc114fcef16e8ad8160abda362782ec` |

Fuentes: ambos `AGENTS.md`, `ANALISIS_INICIAL.md`, `VALIDACION_LOCAL.md` y archivos citados abajo. Los hechos de ejecución pertenecen a la etapa 2; en esta etapa no se ejecutaron aplicaciones, tests, contenedores ni consultas de base de datos. Un comportamiento **verificado** no equivale a una función propuesta ya entregada.

Vocero ya resuelve autenticación, organización, contactos, mensajes, despacho firmado, persistencia y UI. Mantener la agenda dentro evita otra autenticación, sincronización de clientes, doble fuente de reservas y transacciones distribuidas. La separación útil ya existe entre CRM y agente. Los conectores de agenda actuales son adaptadores de entrega de reuniones, no motores intercambiables de disponibilidad: no son el lugar para introducir capacidad por barbero. Evidencia: `vocero-crm/src/server/agenda/connectors/types.ts`, `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/server/brains/contract.ts`, `nea-agent/app/dispatch.py`.

```mermaid
flowchart LR
    W[Web del dueño o equipo] --> A[APIs de sesión de Vocero]
    C[Cliente WhatsApp] --> M[Meta Cloud API]
    M --> I[Vocero: webhook e ingesta]
    I --> D[Outbox y despacho firmado]
    D --> N[Nea: conversación y herramientas]
    N --> B[APIs bot autenticadas de Vocero]
    A --> P[Permisos y validación]
    B --> P
    P --> S[Servicios de barbería dentro de Vocero]
    S --> Q[(PostgreSQL: catálogo, horarios, atenciones, cobros e historia)]
    Q --- G[Restricción de exclusión por profesional]
    S --> E[Eventos posteriores al commit]
    E --> W
    N --> T[Vocero: envío y handoff existentes]
    T --> M
    N --> L[Proxy LLM de Vocero, opcional]
    N --> R[(Persistencia conversacional propia)]
```

PostgreSQL puede alojar ambas persistencias, respetando el esquema propio de Nea. **Nea no lee/escribe tablas de reservas directamente**: utiliza APIs. El LLM y WhatsApp no intervienen en una transacción de agenda. Sin IA, el panel manual sigue funcionando.

Stack conservado: Next.js 15 / React 19 / TypeScript, Better Auth, Zod, Drizzle, postgres-js y PostgreSQL 16; Tailwind y componentes actuales; Python 3.11 / FastAPI / httpx / asyncpg en Nea. No actualizar versiones para comenzar el módulo. Versiones instaladas y resultados originales se documentan en `VALIDACION_LOCAL.md`; declaraciones y locks están en `vocero-crm/package.json`, `vocero-crm/pnpm-lock.yaml`, `nea-agent/requirements.txt` y `nea-agent/requirements-dev.txt`.

## 2. Clasificación de componentes originales

Clasificación del componente indicado, no promesa de que todo el directorio pueda permanecer intacto. **1:** reutilizar sin cambio de lógica; **2:** reutilizar con modificaciones; **3:** reemplazar parcialmente; **4:** desarrollo nuevo.

| Componente | Clase | Decisión y evidencia real |
|---|---|---|
| Autenticación y sesiones | 1 | Conservar Better Auth y sesión actual; no crear login de barbería. `vocero-crm/src/lib/auth/index.ts`, `vocero-crm/src/lib/auth/session.ts`. |
| Organización / pertenencia | 1 | Conservar negocio único, IDs y `organization_id`, sin SaaS. `vocero-crm/src/lib/db/tenant.ts`, `src/lib/db/schema.ts`. |
| Usuarios y permisos de agenda | 2 | Reutilizar equipo y permitir owner/admin en V1.0; negar miembros genéricos. Atribuciones/vínculo de profesional después de V1.0, sin tablas anticipadas. `vocero-crm/src/lib/auth/roles.ts`, `src/app/api/settings/team/route.ts`, `src/lib/api.ts`. |
| Clientes/contactos | 2 | Reutilizar identidad y alta; ajustar retención, FKs y eliminación para preservar reservas pasadas. `vocero-crm/src/server/inbox/identity.ts`, `eliminar.ts`, `src/lib/db/schema.ts`. |
| Conversaciones y bandeja | 2 | Conservar ingestión, envío e identidad; añadir contexto de reserva y controles de alcance para cuentas restringidas. `vocero-crm/src/server/inbox/ingest.ts`, `send.ts`, `src/app/api/bot/context/route.ts`. |
| Transporte WhatsApp y cifrado | 1 | No sustituir Meta ni exponer token a Nea. `vocero-crm/src/lib/meta/client.ts`, `src/server/whatsapp/credentials.ts`, `src/lib/crypto/`. |
| Calendario visual | 2 | Mantener navegación, grillas, lista y panel; añadir profesional, servicio, precio y estados. `vocero-crm/src/components/bookings/`. |
| Motor global de disponibilidad | 3 | Conservar helpers de fechas/solapamiento tras pruebas; reemplazar cálculo global por recurso/servicio y corregir consulta de ocupación. `vocero-crm/src/server/agenda/availability.ts`, `src/lib/time/slots.ts`. |
| Servicio de reservas y APIs actuales | 3 | Preservar IDs, conceptos y contratos legacy en modo legacy; introducir comandos transaccionales y adaptadores/gates en modo barbería. `vocero-crm/src/server/agenda/service.ts`, `src/app/api/bookings/`, `src/app/api/calendar/`. |
| Ofertas de horarios | 3 | Mantener principio «solo reservar lo ofrecido»; reemplazar representación insuficiente por opciones con recurso, condiciones, caducidad y consumo. `vocero-crm/src/server/agenda/offers.ts`, tabla `offered_slot`. |
| Eventos SSE | 2 | Reutilizar bus tras commit; filtrar datos según permiso y añadir invalidaciones de catálogo/horarios. `vocero-crm/src/server/events/bus.ts`, `src/app/api/events/route.ts`, `src/components/use-events.ts`. |
| Componentes y tema | 1 | Reutilizar controles, tokens, claro/oscuro y marca; las pantallas que los componen sí cambian. `vocero-crm/src/components/ui/`, `src/app/globals.css`, `tailwind.config.ts`. |
| PostgreSQL, Drizzle, IDs y migrador | 2 | Conservar tecnologías y migraciones históricas; ampliar esquema y restricciones mediante migraciones futuras. `vocero-crm/src/lib/db/`, `drizzle/`, `scripts/migrate.mjs`. |
| Despacho CRM–Nea, firma y cola durable | 1 | Mantener contrato del sobre, ACK/deduplicación y HMAC; no crear otro canal. `vocero-crm/src/server/brains/contract.ts`, `deliver.ts`, `src/server/dispatch/`; `nea-agent/app/dispatch.py`, `dispatch_store.py`, `dispatch_worker.py`. |
| Herramientas y cliente de agenda Nea | 3 | Reutilizar orquestación/handoff; ampliar cliente y DTOs de disponibilidad/reservas y añadir cancelación estándar. `nea-agent/app/crm.py`, `tools.py`, `turn.py`, `agenda.py`. |
| Perfil y conocimiento del negocio | 2 | Mantener tono/KB y cache; añadir capacidades, separar catálogo transaccional del texto libre. `nea-agent/app/profile.py`, `prompt.py`; `vocero-crm/src/server/bot/profile.ts`. |
| Reportes genéricos / pipeline | 3 | Conservar código, ocultar superficies no operativas y sustituir métricas de leads por consultas de atenciones/cobros en Inicio. Reutilizar períodos, helpers de agregación y tarjetas, sin convertir monto ganado en dinero cobrado. `vocero-crm/src/server/analytics/sales.ts`, `period.ts`, `shared.ts`, `src/components/results/`, `src/lib/analytics.ts`. |
| Inicio | 2 | Actualmente redirige a onboarding/inbox; crear resumen operativo reutilizando componentes, no otro dashboard paralelo. `vocero-crm/src/app/page.tsx`, `src/app/(app)/results/page.tsx`, `src/lib/nav.ts`. |
| Respuestas interactivas WhatsApp | 3 | Tipos entrantes ya reconocen botones/listas, pero normalización pierde ID y conserva texto. Preservar metadata autenticada y añadir envío de confirmaciones por adaptador existente. `vocero-crm/src/server/inbox/webhook.ts`, `ingest.ts`, `send.ts`. |
| Plantillas WhatsApp | 2 | Reutilizar sincronización, aprobación, envío y estados; nueva planificación de recordatorios es propia del módulo, no de Nea estándar. `vocero-crm/src/server/whatsapp/templates.ts`, `template-events.ts`, `src/server/inbox/window.ts`. |
| Conectores Zoom/Google/enlace | 1 | Conservar para registros originales; no usarlos para calcular capacidad ni requerirlos para citas presenciales. `vocero-crm/src/server/agenda/connectors/`. |
| Docker y Compose | 2 | Conservar tres servicios esenciales y volúmenes; preparar en una etapa posterior imágenes versionadas y procedimiento de migración/backup. `vocero-crm/Dockerfile`, `vocero-crm/docker-compose.yml`, `nea-agent/Dockerfile`, `.local-etapa2/compose.yml`. Ninguno se modifica ahora. |
| Profesionales, servicios, horarios por recurso, autorización verificable y auditoría | 4 | Nuevos conceptos persistentes descritos en secciones 3–4. La duración global actual y la KB no equivalen a un catálogo. |
| Atenciones sin turno, cobros y métricas operativas | 4 | Reutilizar booking como única atención/ocupación; cobro mínimo y sus revisiones nuevos. No hay un libro de cobros de prestaciones en el pipeline examinado. `vocero-crm/src/lib/db/schema.ts`, `src/server/analytics/sales.ts`. |

**Límite comprobado de eliminación:** `src/server/inbox/eliminar.ts` bloquea eliminar un contacto/conversación con cita futura pendiente; no cancela esas citas automáticamente. Aun así, `booking.contact_id ON DELETE CASCADE` permite perder historia pasada al eliminar el contacto: cambiar esa política es necesario.

## 3. Módulos nuevos y responsabilidades

Propuesta de archivos dentro de `vocero-crm/src/server/barberia/` (todos futuros):

| Módulo | Responsabilidad |
|---|---|
| `profesionales.ts`, `servicios.ts` | CRUD, activación, asignación muchos a muchos; no borrar historia. |
| `horarios.ts`, `bloqueos.ts` | Semana, excepciones, intersección local/profesional, ausencias y cambios de configuración protegidos. |
| `disponibilidad.ts` | Función de cálculo con reloj explícito y repositorio de ocupación; mismo cálculo para todos los canales. |
| `reservas.ts` | Comandos crear/mover/cancelar/asistencia/resultado; propietario de las transacciones. |
| `ofertas.ts`, `confirmaciones.ts` | Opciones vinculadas al solicitante e intenciones verificables por WhatsApp. |
| `permisos.ts`, `validacion.ts` | Alcance por actor, DTOs Zod, validación semántica y errores del dominio. |
| `operaciones.ts`, `historial.ts` | Idempotencia, versiones y eventos de auditoría atómicos. |
| `repositorio.ts` | Consultas tenant-scoped, locks ordenados y acceso Drizzle/SQL especializado. |
| `atenciones.ts`, `cobros.ts`, `estadisticas.ts` | Comandos de mostrador/finalización, cobro simple y consultas operativas exactas; mismo booking, sin contadores duplicados. |
| `recordatorios.ts`, si se habilita mejora | Trabajo persistente y envío permitido por canal, dentro del proceso Vocero. No LLM, campañas ni nuevo servicio. |

No crear una segunda tabla de citas que compita con `booking`. La nueva lógica usa esa tabla ampliada. Las funciones antiguas se adaptan o se bloquean según modo; ningún camino de escritura debe quedar apuntando al motor global cuando se active barbería.

### 3.1 Simplificación por necesidad y fase

| Grupo | Elementos y problema real | Momento de implementación |
|---|---|---|
| A — Función imprescindible | Profesionales, servicios, relación, horarios y motor; booking único con walk-ins/finalización; cobro simple, clasificación de corte e Inicio | Fases 1–4; incrementos internos, no lanzamiento manual |
| B — Seguridad e integridad | Tenant, permisos owner/admin/bot, exclusión GiST, checks/FKs, locks, idempotencia, versiones, snapshots, historia y revisiones de cobro | Con el primer comando afectado, no al final |
| C — Integración IA obligatoria | Contrato/capacidad, ofertas bot, intención con botón, metadata entrante, deduplicación, contexto propio y confirmación/handoff | Fases 5–6, obligatorias antes de V1.0 |
| D — Posterior o condicionado | Recepción/cuentas individuales/grants; migrador complejo de negocios reales; recordatorios condicionados a plantillas/consentimiento | Roles/migrador complejo después de V1.0 si se necesitan; recordatorios como mejora separada |
| E — Innecesario para alcance | Microservicio/base de agenda adicional, contadores persistidos, catálogo de categorías complejo, exclusión por número/cliente, caja/contabilidad, integración de pagos, campañas, Zoom | No construir ni introducir tablas preventivas |

`agenda_grant`, `professional.member_id` y sus controles por profesional quedan documentados solo como ampliación posterior; no se incluyen en migraciones V1.0. Intenciones y trabajos de recordatorio tampoco se crean en fase 1. Ofertas web se implementan al crear reservas y se amplían para conversación en fase IA. Conservar tecnología no exige conservar todos los módulos visibles.

## 4. Modelo de datos propuesto

### 4.1 Convenciones

- Conservar IDs de texto y fábrica `vocero-crm/src/lib/db/ids.ts`. Toda tabla de dominio incluye `organization_id NOT NULL` y FK a organización; política general: baja lógica, sin borrado en cascada del historial operativo.
- Para entidades con ID global, añadir `UNIQUE(organization_id,id)` y usar FKs compuestas `(organization_id,referencia_id)`, impidiendo referencias entre organizaciones en la propia BD. Cada FK consultable lleva índice con organización primero. Organización única no justifica quitar estas defensas.
- Precisión temporal de API: RFC 3339 con `Z` u offset, sin segundos fraccionarios para reservas del MVP; normalizar a UTC. Fechas de calendario: `YYYY-MM-DD` en America/Asuncion. No aceptar timestamp sin zona como instante.
- **Compatibilidad temporal elegida:** conservar `timestamp without time zone` con significado UTC, sesión PostgreSQL UTC y `tsrange`. El repositorio original lo exige expresamente en `vocero-crm/src/lib/db/index.ts`. No reinterpretar columnas antiguas como hora paraguaya. Migrar todo a `timestamptz` sería otra decisión, no un requisito para multi-barbero.
- Dinero V1.0: `numeric(14,0)`, moneda fija PYG con check, precio no negativo y cobro positivo; API devuelve entero exacto como string. Sin `float`, centavos PYG ni precio derivado de texto de IA. No reutilizar sin adaptación `amountCents` del pipeline. No se necesita multimoneda en V1.0.
- Catálogo, profesionales, política y reservas llevan versión entera positiva y fechas de creación/edición. Los nombres de tablas siguientes son un diseño lógico, no migraciones creadas.

### 4.2 Catálogo y configuración

| Tabla nueva | Columnas principales / claves / restricciones |
|---|---|
| `barber_agenda_policy` | PK/FK `organization_id`; timezone inicialmente `America/Asuncion`; `mode` legacy/transition/barber; paso, antelación en minutos, horizonte en días; `revision`. Paso/horizonte positivos acotados y antelación >=0 acotada. Fila real de configuración que también coordina cambios de horarios/catálogo. |
| `professional` | PK `id`; org; nombre visible no vacío; `active`; `hours_mode` inherit/custom; versión/orden. Sin cuenta obligatoria ni `member_id` en V1.0. Desactivar no borra. |
| `service` | PK `id`; org; nombre/descripcion; `price_amount`, `currency=PYG`, `duration_minutes`, `buffer_after_minutes`, `counts_as_haircut` booleano obligatorio configurable, active, versión. Checks: precio >=0, duración 5–600 propuesta, margen 0–120 propuesta. Sin valor automático de precio/clasificación desconocidos. |
| `professional_service` | PK `(org,professional_id,service_id)`; FKs compuestas; estado activo. Índice inverso `(org,service_id,professional_id)`. Un único precio/duración de servicio en MVP. |
| `schedule_weekly_interval` | PK id; org; `scope` shop/professional; profesional nullable; día 0–6; inicio/fin en minutos locales. Check propietario obligatorio solo en scope professional; `0 <= inicio < fin <= 1440`; no cruce de medianoche. Índices `(org,scope,professional_id,dia)`. Normalizar y rechazar duplicados/solapes bajo lock de política. |
| `schedule_day_override` | PK id; org; scope/propietario con mismo check; fecha local; modo closed/replace; `intervals` JSON con tramos ordenados, acotados, no cruzados. Closed exige arreglo vacío. Unicidad parcial `(org,fecha)` para shop y `(org,professional_id,fecha)` para professional. Validación completa Zod y de dominio; checks SQL de forma básica. |

Los horarios recurrentes no ocupan filas `booking`; delimitan ventanas permitidas. Un descanso semanal es una separación entre intervalos. Una ausencia excepcional sí es ocupación persistente por profesional. Que JSON permita representar intervalos no significa que la BD compruebe por sí sola todos sus solapes: la configuración se modifica exclusivamente mediante el servicio validado y el lock común.

### 4.3 Evolución de `booking`

Conservar columnas e identificadores existentes, referencias al contacto/conversación y conector histórico. Añadir:

| Campo | Uso |
|---|---|
| `agenda_version` | 1 legado / 2 por profesional; default inicial 1 durante expansión. La activación bloquea nuevas escrituras legacy. |
| `professional_id`, `service_id` | FKs compuestas; profesional obligatorio para toda ocupación v2; servicio obligatorio para sesión v2 nativa. Bloqueo sin servicio ni precio. |
| `professional_name_snapshot`, `service_name_snapshot` | Condiciones aceptadas; no depender del nombre actual. Reasignación actualiza snapshot de revisión y preserva anterior en historia. |
| `price_amount_snapshot`, `currency_snapshot` | Precio aceptado exacto. Nullable solo en bloqueo o importación identificada como desconocida, nunca cero inventado. |
| `duration_minutes` existente | Mantener duración histórica. Reprogramar usa este campo, no la configuración global ni duración actual de servicio. |
| `buffer_after_minutes` | Margen histórico usado para ocupación. |
| `ends_at_utc`, `occupied_until_utc` | Fin estimado/operativo y fin de ocupación. Checks condicionales según reserva/walk-in descritos en 4.6; extremos finitos, no nulos v2 y crecientes. No confundir duración nominal histórica con duración real de un walk-in retrospectivo. |
| `version` | Control optimista en toda mutación, empezando en 1. |
| `attendance_confirmed_at`, `attendance_actor` | Confirmación de asistencia separada de resultado. |
| `origin` | native/legacy_import; distinguir datos no conocidos y no exigir falsos snapshots a registros antiguos. |
| `entry_kind`, `creation_channel` | scheduled/walk_in y panel_manual/whatsapp_ai/whatsapp_human/walk_in/legacy_unknown, respectivamente; origen de creación inmutable e independiente de `source` manual/ai existente y de quién lo edita después. |
| `counts_as_haircut_snapshot` | Booleano histórico del servicio; obligatorio en atenciones nativas, nullable solo en legado desconocido. No contar unknown como cero conocido. |
| `actual_started_at`, `actual_ended_at`, `completed_recorded_at` | Tiempo real de atención y fecha de registro. `performedAt` del contrato corresponde a `actual_ended_at`; no derivar realización de updatedAt. |
| `time_basis` | estimated/actual, inmutable: reserva y mostrador iniciado usan fin estimado; solo walk-in cargado finalizado usa extremos reales como intervalo base. Permite checks inequívocos sin inferir modo a partir de fechas de carga. |
| `cancelled_at`, `no_show_marked_at` | Instantes efectivos de cancelación y de registro de ausencia; ausencia se agrupa por inicio programado, no por cuándo alguien pulsó el botón. |
| `block_group_id`, `legacy_source_id`, `migrated_block_group_id` | Agrupar bloqueos por recursos y trazar la expansión de bloqueos globales, sin borrar el original. FKs tenant-scoped; original convertido a referencia histórica no ocupante de la nueva proyección. |

Checks condicionales completos: v2 siempre tiene profesional/intervalo/margen válido; sesión nativa tiene servicio y snapshots completos, y exige contacto solo si es reserva anticipada (walk-in ocasional puede ser NULL); sesión legacy_import permite servicio/precio/clasificación explícitamente desconocidos; bloque no puede presentarse como prestación facturada. `kind`, `status`, `source`, `agenda_version`, `entry_kind`, `creation_channel` y `origin` se restringen en BD, además de enums TypeScript. `is_test` sigue NOT NULL y no permite convertir una reserva real en prueba. Realizada exige tiempos reales válidos; no_show no está permitido en walk-ins; bloque no admite campos de cobro ni finalización de servicio.

Índices de lectura: `(org,professional_id,scheduled_at,id)`, `(org,contact_id,scheduled_at,id)` y `(org,status,scheduled_at,id)` según filtros; preservar los útiles actuales. Índice GiST para ocupación descrito en sección 7. Claves de paginación estables `(scheduled_at,id)`; no truncar silenciosamente rangos en 200/3000 filas como si estuvieran completos.

Cambiar FK de contacto desde cascada a RESTRICT en la futura migración. La eliminación ordinaria niega borrar contactos referenciados; una futura anonimización aprobada conserva el ID y relación, anonimizando los datos personales del contacto con auditoría, sin eludir el check que exige contacto en reservas anticipadas. No desvincular esas reservas a NULL sin definir primero otra política/esquema. Eliminar conversación mantiene `SET NULL`. No copiar teléfonos a cada snapshot salvo necesidad aprobada: historia comercial no exige duplicar información personal.

### 4.4 Bloqueos, ofertas e historia

| Tabla nueva | Claves y contenido |
|---|---|
| `block_group` | PK id/org; intervalo, destino all/subset, motivo privado, estado active/removed, autor, versión. Cada profesional afectado tiene un `booking kind=block` v2; único `(org,block_group_id,professional_id)`. Crear/retirar grupo y sus hijos es atómico. |
| `slot_offer` | PK id/org; hash de token opaco aleatorio; usuario o conversación/contacto vinculados; propósito create/reschedule; booking/version si aplica; servicio y revisión; política/revisión; inicio/fin/duración/margen/precio; preferencia specific/any; vencimiento; booking consumidor. Token hash único; identidad de actor obligatoria según canal. |
| `offer_professional` | PK `(org,offer_id,professional_id)`; FKs compuestas. Conjunto autorizado para la opción «cualquiera»; no un profesional nulo al confirmar. |
| `booking_action_intent` — fase IA | PK id/org; propósito create/reschedule/cancel; conversación/contacto; oferta o booking/version; resumen canónico; hash de token del botón, acción, mensaje saliente; vencimiento; estado pending_delivery/awaiting/confirmed/consumed/expired; mensaje entrante confirmador único y booking resultante. Solo backend/ingesta cambian autorización. No códigos visibles como flujo habitual. |
| `agenda_operation` | PK id/org; principal estable, tipo de operación, clave idempotente, hash de petición y resultado/booking/versión. Único `(org,principal,operation_type,key)`. Resultado exitoso guardado en la misma transacción de negocio. No expirar recibos de creación mientras se conserve la reserva: un reintento tardío no debe recrearla. |
| `booking_event` | PK id/org; booking; versión; tipo, actor humano/bot/sistema, instante, motivo, antes/después mínimo. Único `(org,booking_id,version)`. Append-only por el repositorio, sin API de edición/borrado; permisos de BD y política de retención explícitos antes de producción. |

Índices adicionales: ofertas `(org,conversation_id,expires_at)` y `(org,actor_member_id,expires_at)`; intenciones `(org,conversation_id,status,expires_at)`; historial `(org,booking_id,version)`; grupos `(org,status,starts_at)`; todas las FKs de referencia sin índice previo. No indexar texto libre por defecto. Evitar guardar tokens, códigos y payloads completos en logs.

La opción no es un hold. Consumir oferta, intención y operación se vincula al commit de la reserva. Si otra clave intenta consumir la misma intención/oferta, devuelve el resultado ya asociado o un conflicto explícito; nunca una segunda reserva. Para el mismo intento, consultar primero el recibo de operación antes de rechazar una oferta ya consumida.

El legado con precio/servicio desconocido se muestra como «No informado · legado», sin inventar condiciones. Puede consultarse o cancelarse con autorización; antes de reprogramarlo, el dueño debe asociar un servicio verificable y revisar sus condiciones históricas, conservando los valores desconocidos como tales y auditando la clasificación. Nea deriva esos movimientos a humano hasta completar los datos necesarios para un resumen fiable. No se cambia automáticamente la duración antigua al asociar el catálogo.

### 4.5 Relaciones

```mermaid
erDiagram
    organization ||--o| barber_agenda_policy : configura
    organization ||--o{ professional : tiene
    organization ||--o{ service : ofrece
    professional ||--o{ professional_service : habilita
    service ||--o{ professional_service : pertenece
    organization ||--o{ schedule_weekly_interval : horario_general_o_propio
    professional o|--o{ schedule_weekly_interval : horario_propio
    organization ||--o{ schedule_day_override : excepciones
    professional o|--o{ schedule_day_override : excepcion_propia
    professional ||--o{ booking : ocupa
    service o|--o{ booking : servicio_o_legado
    contact o|--o{ booking : cliente_o_bloque
    conversation o|--o{ booking : origen_opcional
    block_group o|--o{ booking : bloque_por_profesional
    booking ||--o{ booking_event : historial
    booking ||--o| service_payment : cobro_simple
    service_payment ||--|{ payment_revision : revisiones
    slot_offer ||--o{ offer_professional : candidatos
    professional ||--o{ offer_professional : elegible
    conversation ||--o{ booking_action_intent : autoriza_cliente
    slot_offer o|--o{ booking_action_intent : opcion
    booking o|--o{ booking_action_intent : seleccion
    booking o|--o{ agenda_operation : resultado
```

El diagrama resume relaciones; las nulabilidades dependen de tipo/versión y los checks de esta sección. Por ejemplo, profesional es obligatorio en v2, pero no en el legado. Cada relación de dominio incluye organización aunque el diagrama no repita la columna.

### 4.6 Atenciones sin reserva y finalización: una sola ocupación

Extender `booking kind=session`; no crear una tabla de walk-ins ni otra entidad de servicio realizado que duplique el hecho. `entry_kind=scheduled` identifica reserva anticipada y `walk_in` una atención espontánea. La fecha de carga `created_at` siempre es real; nunca backdatearla para simular reserva previa. El origen operacional walk_in es distinto del actor manual que lo registró.

Comandos nuevos owner/admin:

1. **Iniciar mostrador ahora:** profesional/servicio y cliente nullable; inicio actual del servidor, snapshot de duración/precio/clasificación; `actual_started_at=scheduled_at`, `ends_at_utc=inicio+duración nominal`, estado agendada con presentación «En curso». `occupied_until_utc=ends_at_utc+margen`. Es un solo INSERT protegido. No aplica aviso/grilla de reservas futuras, sí jornada, habilitación, bloqueos y exclusión. No admite una fecha futura arbitraria.
2. **Cargar finalizada:** exige inicio y fin reales, `fin <= now`, `fin > inicio`, motivo si carga retrospectiva según límites aprobados. `scheduled_at=inicio real`, `ends_at_utc=fin real`, `actual_started_at=inicio`, `actual_ended_at=fin`, status realizada y `completed_recorded_at=now`, time_basis actual. Confirmar términos del hecho; sugerencias del catálogo actual no son evidencia histórica. Solo este comando owner/admin admite declarar precio histórico distinto con motivo y auditoría, sin alterar catálogo ni asignar automáticamente monto cobrado; el bot no puede enviar ese campo. `duration_minutes` conserva duración nominal declarada y clasificada al registrar, no impone falsear el tiempo real; ocupación es intervalo real más margen. Check condicional distingue este caso del fin estimado de reserva.
3. **Finalizar existente:** bloquear la misma fila, exigir estado compatible/versión y tiempos reales; establecer realizada y fecha de registro. No duplicar booking. Para reservas/mostrador iniciado, conservar fin estimado original y ocupar hasta `max(ends_at_utc,actual_ended_at)+margen`; una finalización temprana no elimina retrospectivamente capacidad reservada. El inicio real de cita reservada no puede adelantar su intervalo protegido: primero mover/ajustar ese mismo booking con la validación de ocupación; conservar plan anterior en historia.
4. **Ampliar en curso:** actualización segura del fin ocupado antes de exceder estimación, con motivo e historia. Si cruza otra cita/bloque, rechazar y mostrar conflicto; no desplazar al siguiente cliente. Si la estimación ya venció y sigue en curso, la consulta y el comando de confirmación consideran al profesional no ofertable hasta finalizar/ampliar, bajo su lock. No basta con que el intervalo SQL haya terminado para anunciarlo libre. Una cita futura previamente confirmada se conserva y se alerta al dueño.

Todos usan la misma exclusión, incluyendo registro retrospectivo contra citas activas/realizadas y bloques. Si la finalización reporta un intervalo incompatible, no inventar otra hora ni sobreescribir la siguiente cita: conservar atención abierta, dejar incidencia auditada y resolver el conflicto antes de confirmar ese cambio. Una atención no se autocompleta al pasar la hora. Pruebas deben cubrir demora y futura reserva ya existente.

Checks SQL v2: intervalo estimado de scheduled y walk-in iniciado concuerda con duración snapshot; walk-in cargado finalizado concuerda con extremos reales; ocupación nunca termina antes del fin operativo/real conocido y agrega margen; tiempos reales finitos/ordenados. Estado realizada exige extremos reales y completed_recorded_at; ausencia no es un walk-in. Transiciones y modificaciones de tiempos se realizan por comandos, no PATCH de columnas arbitrarias. Horas desconocidas de legado no se inventan ni entran en indicadores completos; mostrar alcance parcial si se importan posteriormente.

**Finalizar y cobrar:** opción de un solo formulario; el servicio de dominio ejecuta finalización + cobro + ambas auditorías + recibo en una transacción. Si cobro falla, se revierte la operación conjunta; el dueño puede elegir explícitamente finalizar sin cobrar. Finalización errónea: comando de corrección con expectedVersion y motivo; si existe cobro válido, primero corregir/anular cobro. Corregir estado no crea otra atención ni reactiva libremente una terminal, y recalcula métricas según hecho vigente.

### 4.7 Cobro persistente mínimo

Dos tablas nuevas en fase 4, justificadas por el cobro simple y la corrección trazable:

| Tabla propuesta | Diseño y garantías |
|---|---|
| `service_payment` | PK id; org; booking_id con FK compuesta RESTRICT y `UNIQUE(org,booking_id)` durante toda la vida del cobro; amount `numeric(14,0)` >0; currency PYG; method cash/transfer/card; `paid_at` efectivo UTC; status valid/voided; version; actor; created_at/updated_at reales; adjustment_reason si importe distinto del precio histórico, y correction_reason al editar/anular. |
| `payment_revision` | PK id; org; payment_id FK compuesta RESTRICT; version; acción create/correct/void/revalidate; actor; recorded_at real; motivo y antes/después de importe/fecha/medio/estado. `UNIQUE(org,payment_id,version)`. Append-only, sin ruta de edición o eliminación. |

Una atención tiene como máximo un cobro lógico, incluso si se anula: corregir/revalidar actualiza la misma fila y añade revisión, no inserta cobro alternativo. No hay anticipos, cuotas, partidas, devoluciones bancarias ni movimientos de caja. Precio acordado y monto cobrado son campos distintos; valor sugerido es snapshot, diferencia exige motivo. No aceptar cobro cero como ingreso: cortesía gratuita explícita se refleja en atención, no en pago ficticio.

La FK no demuestra por sí sola que booking sea sesión realizada. El comando bloquea booking y valida `kind=session`, status realizada, no test y pertenencia; un trigger de consistencia futuro impide cobro válido sobre bloque/cancelada/ausente/no realizada, y evita cambiar una atención con cobro válido a estado incompatible. Finalizar+crear cobro valida en la misma transacción. Mantener unicidad de cobro en BD, no solo SELECT previo. Índices `(org,paid_at,id) WHERE status='valid'`, `(org,booking_id)` y `(org,payment_id,version)` en revisión.

Orden para crear/corregir/anular: recibo idempotente → política → profesional(es) ordenados → booking → payment → revisiones → commit. Crear/anular/corregir usa expectedVersion y clave estable. Una carrera de cobros encuentra el único lógico existente y devuelve conflicto o mismo recibo; no crea dos ingresos. Reintentar un recibo antiguo identifica la operación original y su versión: consultar estado actual antes de mostrar «cobrado» si hubo una corrección posterior. Nea no tiene herramientas/endpoints de cobro.

`paid_at` es momento efectivo, `created_at` momento de carga y revisión momento de corrección. Se permite fecha histórica válida (no antes del fin real de atención, ni futura), con política de retrospectiva pendiente D11/D14. Si el administrador anotó mal una fecha/importe, corregir restata el período efectivo; el historial permite explicar el cambio. Anular corrige registro, no promete reembolso. No se editan hechos silenciosamente para cuadrar métricas.

### 4.8 Métricas operativas e índices

Contrato semántico único: tabla de indicadores 3.10 de `ESPECIFICACION_FUNCIONAL.md`. Reutilizar `vocero-crm/src/server/analytics/period.ts`, `shared.ts` y `src/components/results/{stat-card,range-picker,bar-chart}.tsx`; adaptar origen de zona a política de barbería. En `sales.ts`, `wonCents` usa monto actual del lead ganado y no historial de cobros: **no reutilizar esa suma como ingresos**. `bot.ts` mide conversaciones/respuestas, no cantidad de servicios ni reserva WhatsApp confirmada. Mantener módulos genéricos fuera de la navegación operativa sin borrarlos.

Nuevo `estadisticas.ts` agrega SQL a partir de filas operativas, sin tablas de contadores, caché distribuida ni vista materializada en V1.0:

- Servicios/cortes: booking `kind=session AND status=realizada AND is_test=false`, `actual_ended_at >= inicio AND < fin`; COUNT y COUNT FILTER por snapshot de corte; agrupar por IDs estables de profesional/servicio, con nombres históricos como presentación y renombres explícitos, sin partir el mismo ID en varios totales. Revisión de catálogo no modifica snapshots.
- Reservas recibidas y origen: `entry_kind=scheduled`, no test/bloque, filtro `created_at` del período; agrupar canal de creación inmutable. No filtrar por estado actual, porque una recibida puede haberse cancelado después.
- Canceladas: scheduled con status cancelada y `cancelled_at` en rango. Ausencias: no_show con inicio programado en rango; no se usa no_show_marked_at como fecha de ausencia.
- Turnos del día: scheduled con `scheduled_at` en rango, estados separados; no confundir con received count ni con walk-ins.
- Cobros: SUM exacta y COUNT de `service_payment status=valid` por paid_at, JOIN 1:1 booking de sesión realizada no test; atribuir al profesional de la atención. No sumar revisions ni precio snapshot. Impagas: realizadas del rango sin pago válido a la fecha de consulta, excluidas cortesías explícitas.
- Rendimiento: subagregar realizadas, ausencias y pagos **por separado** antes de combinar por profesional; nunca JOIN de varias relaciones 1:N que multiplique servicios o dinero. Reconciliar totales y declarar base temporal de cada columna. Popularidad de servicios por cantidad realizada, no cobros/ganados.

Índices parciales propuestos según consulta: booking `(org,actual_ended_at,professional_id)` para realizadas no test; `(org,created_at,creation_channel)` para scheduled no test; `(org,cancelled_at)` para canceladas; reutilizar `(org,professional_id,scheduled_at)` para agenda/ausencias; service_payment válido por paid_at; revision por pago/version. Medir EXPLAIN en ensayo con volumen representativo antes de añadir índices redundantes. Filtros de fechas usan límites UTC sobre columna, conversión de zona para agrupación; no aplicar función al timestamp en WHERE que impida aprovechar el índice.

Hoy = fecha local; semana propuesta lunes–domingo; mes calendario. Para período actual `effectiveEnd=min(finPeriodo,now)` en indicadores de hechos; agenda puede incluir próximos turnos con rótulo distinto. Una sola transacción de lectura REPEATABLE READ, corta y sin red, devuelve snapshot consistente de tarjetas/desgloses y `asOf`, límites/semántica; no dejar que una corrección entre consultas contradiga total y tabla. Datos reales/probados se excluyen por `is_test`, no por tener teléfono: ocasionales también cuentan. No inventar retrospectivamente performedAt a partir de updatedAt de reservas antiguas.

## 5. Motor de disponibilidad

### 5.1 Algoritmo compartido

1. Resolver organización, permisos y reloj de servidor. Validar servicio activo, fechas reales y rango acotado. Para reprogramar, cargar la reserva concreta y sus condiciones históricas.
2. Resolver candidatos: profesional elegido o todos los activos habilitados para el servicio, dentro del conjunto aceptable del cliente.
3. Obtener horario semanal del local; sustituir por excepción de fecha si existe. Hacer lo mismo en cada profesional, respetando `inherit/custom`.
4. Convertir cada ventana local a instantes UTC y calcular intersección local/profesional. Los descansos no generan candidatos.
5. Leer ocupación **por intersección**, no solo por inicio: `scheduled_at < queryEnd AND occupied_until_utc > queryStart`. Incluir bloque que empezó el día anterior y citas que atraviesen el rango. Excluir solo la propia reserva al mover y datos test del calendario real.
6. Generar inicios sobre la grilla aprobada, anclada a medianoche local; exigir que servicio + margen quepan enteros en una ventana y no crucen ninguna ocupación.
7. Para reservas futuras, aplicar `start >= now + minNotice`; horizonte según fecha local entre hoy y hoy + H, inclusivo. Limitar rangos y comprobar al confirmar; no anclar horizonte al día pedido. El comando mostrador inmediato/retrospectivo tiene reglas temporales explícitas 4.6, no una excepción libre desde la API bot.
8. Ordenar/deduplicar; para «cualquiera», reunir candidatos que soportan ese mismo inicio y condiciones. Respuesta incluye cobertura consultada, zona, `generatedAt`, revisiones y paginación; no afirmar inexistencia completa si falta cobertura.
9. Al seleccionar, persistir oferta con términos exactos y vencimiento. Al escribir repetir comprobación bajo transacción y restricciones.

Helper temporal reutilizable sujeto a pruebas: `vocero-crm/src/lib/time/slots.ts`; adaptación y reemplazo parcial: `src/server/agenda/availability.ts` y `settings.ts`. El código actual filtra ocupaciones por inicio dentro de rango y usa duración global: ambos deben cambiar.

### 5.2 Semántica temporal

America/Asuncion es la zona de negocio, no un offset fijo codificado. No sumar 24 horas para obtener siempre el siguiente día local. Una hora local inexistente se rechaza; una ambigua exige offset que haga round-trip a la misma fecha/hora/zona. Incluir fechas de transición históricas y la versión de tzdata de Node/Python en pruebas; no suponer que ambos tienen reglas idénticas por su configuración regional.

Usar `[inicio,finOcupacion)`. Una cita de 10:00–10:30 con margen 10 ocupa hasta 10:40; la UI distingue fin del servicio de margen interno. Reprogramar conserva duración y margen snapshots. No recalcular fin usando la duración actual del catálogo.

Configuración inicial recomendada, no aplicada: paso 15 min, horizonte 30 días, antelación 0 min configurable y margen 0 configurable. En curso con estimación vencida hace no ofertable al profesional hasta resolución en 4.6; la validación de confirmación lo relee bajo lock aunque el cliente conserve una oferta anterior.

Ausencias, vacaciones o cierres excepcionales pueden definirse fuera del horizonte de reservas; este limita crear/mover citas, no planificar cierres. Los bloques usan validación de período y conflictos, no la regla de «servicio habilitado» ni la necesidad de estar dentro de una jornada abierta. Cerrar un día no puede usarse para esconder citas ya creadas.

## 6. Resolución de limitaciones confirmadas

| Problema verificado | Causa / evidencia | Solución diseñada |
|---|---|---|
| Bloqueo cruza una reserva | `createBlock` inserta sin disponibilidad; índice solo por inicio. `vocero-crm/src/server/agenda/service.ts`, `src/lib/db/schema.ts`; `VALIDACION_LOCAL.md` D. | Todos los bloques por profesional comparten tabla, servicio transaccional y exclusión de intervalos con las citas. |
| Reprogramación de 60 min validada como 30 | `findSlot` usa settings actuales, UPDATE conserva duración anterior. Mismos archivos y prueba D. | Buscar/validar usando snapshots del booking, calcular fin y actualizar atómicamente el mismo registro. |
| Horizonte manual eludible | `findSlot` recalcula alrededor de la fecha solicitada; guardas más estrictas están en consulta bot. `src/server/agenda/availability.ts`, `src/app/api/bot/availability/route.ts`. | Una política central valida todos los comandos crear/mover y consultas, también panel. |
| Bot estándar sin cancelación | Contrato deliberado de `src/app/api/bot/bookings/route.ts`; `nea-agent/app/crm.py`. | Nueva API versionada y herramienta estándar, con selección de reserva, identidad y autorización verificable. No fingir que Cloud habilita esta función en raíz. |
| Capacidad única por negocio | `booking_org_active_slot_uq` sobre org/inicio, sin profesional. | Migrar a exclusión org/profesional/intervalo y retirar o limitar índice global legacy en el corte. |

Los nuevos tests deben reproducir exactamente los contraejemplos de la etapa 2. Los tests originales aprobados no eliminan esas limitaciones.

## 7. Prevención de reservas simultáneas

### 7.1 Garantía declarativa elegida

**Propuesta:** restricción de exclusión GiST por organización, profesional e intervalo de ocupación. Expresión conceptual de diseño, no migración ejecutable entregada:

```text
EXCLUDE USING gist (
  organization_id WITH =,
  professional_id WITH =,
  tsrange(scheduled_at, occupied_until_utc, '[)') WITH &&
)
WHERE agenda_version = 2
  AND is_test = false
  AND status IN ('agendada', 'realizada')
```

Requiere `btree_gist` para igualdad de IDs de texto. Antes de instalar el módulo habrá que verificar disponibilidad y permisos para esa extensión en PostgreSQL 16. Los checks anteriores evitan que NULL, rangos vacíos o versiones incorrectas eludan la garantía. PostgreSQL documenta exclusión de reservas por recurso e intervalo en [Range Types, 8.17.10](https://www.postgresql.org/docs/16/rangetypes.html#RANGETYPES-CONSTRAINT) y soporte de tipos escalares en [btree_gist](https://www.postgresql.org/docs/16/btree-gist.html).

La garantía protege INSERT y UPDATE concurrentes, incluso con inicios diferentes. Bloqueos y sesiones compiten por la misma capacidad. La activación impide escrituras v1 para que el predicado no sea una vía de evasión. No da permiso al administrador para saltarse la restricción.

**D04 revisada en etapa 3.1:** no añadir exclusión por contacto/teléfono. Una identidad puede reservar varias atenciones, por ejemplo por un número familiar compartido. Dos intenciones distintas con barberos distintos pueden coexistir; lo que no puede duplicarse es la misma operación o consumo de intención/oferta. No fusionar contactos por compartir número ni autorizar acceso a una cita ajena por conocer un nombre.

### 7.2 Comparación de alternativas

| Alternativa | Evaluación |
|---|---|
| SELECT disponible seguido de INSERT | Insuficiente: ventana de carrera; situación actual. |
| UNIQUE por inicio | Insuficiente para intervalos con diferentes comienzos y restringe injustamente a barberos distintos. |
| Solo locks de filas de profesional | Serializa escritores cooperantes, pero una ruta omitida vuelve a aceptar intervalos incompatibles. Útil como complemento. |
| Advisory transaction locks | Útiles si no existe fila real que bloquear; aquí existen profesionales/política. Exigen convención y claves correctas; no hacen cumplir intervalos por sí solos. |
| SERIALIZABLE sin exclusión | Puede detectar anomalías con lectura completa correcta, exige reintentos y disciplina en todos los escritores. Más difícil de auditar como garantía única. |
| **Exclusión + locks cortos** | Restricción final en BD y coordinación explícita de cambios de horario, versiones y elección de «cualquiera». Elección recomendada. |

Para una barbería pequeña es aceptable serializar brevemente operaciones de un mismo profesional. No usar locks de sesión ni retenerlos mientras el cliente elige. Orden estable y transacciones breves reducen deadlocks; referencia: [PostgreSQL 16, Explicit Locking](https://www.postgresql.org/docs/16/explicit-locking.html).

### 7.3 Protocolo de transacción

READ COMMITTED más restricción y locks; todos los mutadores siguen el mismo orden:

1. Reclamar/consultar recibo idempotente. Si existe con mismo hash devolver su resultado; otro hash con la misma clave da 409. Una colisión de unicidad espera/resuelve al resultado del primer commit, no ejecuta una segunda acción.
2. Leer/bloquear fila de política `FOR SHARE`. Escritores de catálogo, horarios, miembros y activación toman esa fila `FOR UPDATE` y aumentan revisión; así no cambia la configuración durante validación/escritura.
3. Bloquear `FOR UPDATE` las filas de profesionales afectadas, ordenadas por ID. Para «cualquiera», bloquear candidatos de la oferta, recalcular y elegir un profesional aún válido. No esperar llamadas de red en este tramo.
4. Para editar, bloquear booking, releer estado y exigir `expectedVersion`. Si su profesional/versión difiere de la lectura preliminar, abortar por conflicto; no adquirir locks fuera de orden. Mover entre barberos bloquea origen y destino ordenados.
5. Bloquear/validar oferta e intención cuando corresponda; verificar identidad, caducidad, condiciones, revisiones, consentimiento y no consumo. Recalcular jornada, antelación/horizonte y ocupación usando el reloj del comando.
6. Insertar o actualizar booking con intervalo y snapshots; aplicar exclusión. Añadir auditoría/versiones; consumir oferta/intención; completar recibo de operación. Todo en el mismo commit.
7. Después del commit: SSE, envío o actualización de contexto. Ningún mensaje al cliente ni proveedor participa en la transacción.

Cancelación, asistencia, inicio/finalización/corrección de atención, cobros y creación/retirada de bloques respetan el orden, aunque no necesiten oferta. Para cobros, payment se bloquea después de booking. Grupos de bloqueos son todo o nada. Cambios que cierran horarios adquieren política exclusiva y comprueban las citas afectadas antes de guardar. Activar un nuevo profesional y materializar cierres generales futuros es una sola transacción.

Reprogramar hace UPDATE del mismo registro; no cancelar primero para crear después. Una reversión conserva fecha, profesional, estado y versión anteriores. «Cualquiera» solo puede cambiar entre candidatos autorizados para el mismo instante y términos, nunca mover la hora sin consentimiento.

Tratamiento de errores: SQLSTATE `23P01` de la exclusión identificada → `409 slot_taken`; versión obsoleta → `409 version_conflict`; `40P01`/`40001` → reintento acotado de transacción completa con la misma clave; timeout/BD caída → 503. No convertir cualquier `23505` o cualquier error SQL en «horario ocupado»: distinguir nombre de restricción, idempotencia y fallos de infraestructura. Calcular alternativas frescas fuera de la transacción fallida.

## 8. APIs propuestas y validación

### 8.1 Versionado y compatibilidad

Namespaces nuevos: `/api/barberia/v1` para sesión web y `/api/bot/barberia/v1` para el adaptador estándar de Nea. Ambos llaman a los mismos servicios; no son dos motores. Mantener sobre de error `{error:{code,message}, ...}` y semántica 201 crear / 200 actualizar/cancelar, respaldada por el contrato original.

Conservar `/api/bot/*` y agenda legacy en modo legacy. En modo barbería, endpoints antiguos que carecen de servicio/profesional/oferta no pueden escribir en la agenda global: devolver error explícito `409 agenda_upgrade_required` y guiar a nueva versión, sin asignar un barbero arbitrariamente. Cambiar comportamiento público de esta manera requiere documentar migración y evaluar versión mayor; un namespace aditivo por sí solo no hace transparente el cambio de modo.

Lecturas antiguas se adaptan a una proyección compatible de sesiones con campos nuevos aditivos o se restringen a vistas legacy identificadas; ninguna debe sumar dos veces bloques convertidos. Actualizar contexto, onboarding y UI antes del corte. No alterar firmas del despacho ni activar modo Cloud para este proyecto. Evidencia de contratos existentes: `vocero-crm/docs/openapi.json`, `src/app/api/bot/openapi.json/route.ts`, `src/server/agenda/http.ts`, `nea-agent/app/crm.py`.

### 8.2 Superficie web

Rutas propuestas bajo `/api/barberia/v1`:

| Método / ruta | Entrada principal y efecto |
|---|---|
| GET/POST `/professionals` | Listar/crear profesional; filtros activos y paginación. |
| GET/PATCH `/professionals/{id}` | Detalle/editar estado, nombre, miembro y servicios; versión requerida al editar. |
| GET/POST `/services`; PATCH `/services/{id}` | Catálogo exacto, duración, moneda, profesionales habilitados. |
| GET/PUT `/policy` | Zona, paso, aviso, horizonte; owner/admin, versión y preflight de citas afectadas. |
| GET/PUT `/schedules/{scope}/{id}` | Leer/reemplazar semana normalizada; para shop usar identificador reservado `shop`, no org libre del cliente. |
| GET/POST `/day-overrides`; PATCH `/{id}` | Excepciones por fecha con revisión y validación de impacto. |
| POST `/availability` | Consulta sin efectos: servicio/profesional o any, rango local, propósito y booking/version para mover. |
| POST `/offers` | Recibir `candidateRef`, revalidar y persistir una opción elegida, ligada al usuario y propósito; devuelve `optionToken`, términos y vencimiento. No retiene capacidad. |
| GET `/bookings`; GET `/bookings/{id}` | Rango, profesional/estado/contacto, cursor; incluir condiciones históricas y versión. |
| POST `/bookings` | Contacto + token de oferta + notas limitadas; precio/duración/profesional se derivan del servidor. |
| POST `/bookings/{id}/reschedule` | Token de nueva opción, `expectedVersion`, motivo opcional; misma reserva. |
| POST `/bookings/{id}/cancel` | `expectedVersion`, motivo; no DELETE físico. |
| POST `/bookings/{id}/attendance` | Confirmación de asistencia. |
| POST `/bookings/{id}/outcome` | `realizada`/`no_show`, versión y validación temporal. |
| GET `/bookings/{id}/history` | Auditoría según alcance. |
| GET/POST `/blocks`; POST `/blocks/{id}/remove` | Crear/retirar grupo con profesionales o all y período; validar todos los conflictos. |
| POST `/walk-ins` | Owner/admin; modo now o completed, profesional/servicio, cliente nullable, extremos reales si completed; mismo booking y restricciones. |
| POST `/bookings/{id}/start` | Iniciar atención existente, sin crear otra; validar intervalo protegido. |
| POST `/bookings/{id}/extend` | Ampliar estimación/ocupación en curso; versión, motivo y exclusión. |
| POST `/bookings/{id}/complete` | Tiempos reales + versión; cobro opcional en la misma transacción. Centraliza realización del endpoint outcome, no segunda lógica. |
| POST `/bookings/{id}/correct-outcome` | Owner/admin, motivo, versión y auditoría; sin cobro válido incompatible. No reactivar libremente. |
| POST `/bookings/{id}/payment` | Crear el único cobro simple de una realizada; importe PYG string, medio, paidAt y motivo de ajuste. |
| PATCH `/payments/{id}`; POST `/payments/{id}/void` | Corrección/anulación con versión/motivo, manteniendo revisiones. Sin DELETE ni reembolso externo. |
| GET `/payments/{id}/history` | Historial de cobro autorizado; no exponer a Nea. |
| GET `/summary?period=today\|week\|month&date=...` | Inicio: indicadores definidos, límites locales, asOf, series y desgloses consistentes. No reutilizar monto ganado como cobro. |
| GET/PUT `/reminders/settings`, condicionado | Habilitación, antelación y plantilla aprobada; crear solo al implementar mejora. |

No exponer cambios arbitrarios de snapshots, `isTest`, `organizationId`, `agendaVersion`, conector o estado como campos editables. Única excepción acotada: comando owner/admin de walk-in retrospectivo admite declaración de términos históricos con motivo, como se define en 4.6; no es una facultad de reservar ni del bot. Todas las mutaciones llevan `Idempotency-Key`; las ediciones además `expectedVersion`. POST `/availability` es de lectura y no necesita recibo. Catálogo y consultas tienen límites de tamaño/paginación; creación de ofertas y mutaciones tienen rate limit. Validar origen/CSRF en sesión conforme a la protección de la aplicación, no solo cookies.

Ejemplo conceptual de confirmación manual:

```json
{
  "contactId": "contacto_resuelto_en_vocero",
  "optionToken": "token_opaco_emitido_por_vocero",
  "notes": "Nota opcional"
}
```

Respuesta canónica propuesta:

```json
{
  "booking": {
    "id": "booking_...", "version": 1, "status": "agendada",
    "service": {"id": "srv_...", "name": "Corte", "durationMinutes": 30},
    "professional": {"id": "pro_...", "name": "Profesional asignado"},
    "startUtc": "2026-10-26T13:00:00Z",
    "endUtc": "2026-10-26T13:30:00Z",
    "timezone": "America/Asuncion",
    "price": {"amount": "50000", "currency": "PYG"}
  }
}
```

Valores exclusivamente ilustrativos, no catálogo ni reservas creadas. La consulta `/availability` devuelve opciones con `candidateRef` autenticado por el servidor, ligado al actor/conversación, propósito, términos y revisiones, además de cobertura y candidatos si any. Es una referencia de selección sin escritura ni autorización de reserva. `/offers` la revalida y devuelve el `optionToken` persistente con vencimiento; solo este último sirve para confirmar. Ninguno permite al navegador/LLM modificar los términos. Una oferta vencida exige una nueva consulta/aceptación, no renovar silenciosamente el precio.

### 8.3 Superficie bot

Rutas propuestas bajo `/api/bot/barberia/v1`: GET `/catalog`, GET `/professionals?serviceId=...`, POST `/availability`, POST `/offers`, GET `/bookings?conversationId=...`, GET `/bookings/{id}?conversationId=...`, POST `/intents`, GET `/intents/{id}`, POST `/bookings`, POST `/bookings/{id}/reschedule`, POST `/bookings/{id}/cancel`, GET `/operations/{key}` limitado al principal/tipo/conversación. Confirmar asistencia podrá añadirse con la misma propiedad y prueba de cliente; registrar resultados/ausencias pertenece al equipo, no a Nea.

Toda petición de agenda bot identifica conversación, pero el servidor deriva organización de la clave de instancia y contacto de esa conversación. Nunca aceptar `contactId` libre. Un booking ID, token, intención u operación de otro contacto se trata como fuera de alcance. No listar nombres de clientes ni ocupaciones ajenas en disponibilidad.

`POST /intents` recibe propósito y token de oferta o booking/version, y prepara/resuelve envío del resumen canónico con botones. Crear/mover/cancelar exige `intentId` confirmado por ingesta, además de clave idempotente; Nea no dispone de una ruta que convierta `confirmation:true` o texto libre en autorización. El token opaco de botón no es una clave API ni se expone al LLM como instrucción para enviarlo de vuelta.

### 8.4 Esquemas y errores

Zod en límites de Vocero y validación tipada de DTOs en Nea; semántica de negocio siempre en Vocero. IDs no vacíos y acotados; enums cerrados; versiones enteras; notas/nombres con longitudes máximas; intervalos reales; fecha local válida; monto string decimal exacto; no aceptar propiedades reservadas. Validar horarios normalizados, relación de servicio, activos, propiedad, transiciones y revisiones.

| HTTP | Códigos propuestos |
|---|---|
| 401/403/404 | unauthorized / forbidden / not_found, sin filtrar existencia ajena |
| 409 | slot_taken, version_conflict, offer_expired, offer_consumed, terms_changed, idempotency_conflict, confirmation_required, agenda_upgrade_required |
| 422 | invalid_body, outside_hours, min_notice, beyond_horizon, ineligible_professional, invalid_transition |
| 429/503 | rate_limited / temporarily_unavailable |

Si la API devuelve alternativas con un conflicto, son propuestas nuevas, no confirmación automática. Timeout tras envío requiere consultar recibo o repetir misma clave; una reserva existente no se cancela por fallo de entrega de respuesta.

## 9. Integración con Nea y consentimiento

### 9.1 Capacidades y herramientas

Añadir capacidad **propuesta** `barberia_agenda_v1` al perfil estándar, junto con versión de contrato; Nea registra herramientas de barbería solo si la capacidad está disponible. No confundirla con `agenda_v2` del adaptador Cloud en `nea-agent/app/crm_brains.py`. El cache de perfil actual tiene TTL de 300 s (`app/profile.py`): antes de mutar, prevalecen capacidad y revisiones verificadas por la API. Una capacidad obsoleta nunca permite fallback a reservar globalmente.

Herramientas propuestas: consultar catálogo, profesionales habilitados, proponer opciones, listar reservas propias, preparar intención, consultar intención, crear, mover y cancelar. Reutilizar handoff existente y envío mediante Vocero. Los nombres concretos de nuevas funciones se definirán en el contrato antes de programarlas; extender `propose_slots`/`book_session`/`reschedule_session` solo cuando se negocie esa capacidad.

`app/crm.py` debe aceptar y validar DTOs canónicos y 2xx; conservar error anidado. `tools.py` y `state.py` guardan únicamente un espejo de ofertas/intenciones/resultado, nunca la autoridad de capacidad. `prompt.py` y `turn.py` refuerzan selección explícita de servicio y reserva; los nombres son presentación, los IDs vienen de APIs. No ejecutar dos mutaciones en paralelo dentro del mismo turno.

### 9.2 Autorización verificable con experiencia natural

El texto `dia_confirmado` actual solo se registra en log (`nea-agent/app/tools.py`, `_resolve_offered`); no demuestra autorización. La etapa 3.1 sustituye códigos numéricos como flujo principal por botones oficiales contextuales. Ya se reconocen tipos button/interactive en `vocero-crm/src/server/inbox/webhook.ts`; `contenidoEntrante` en `ingest.ts` los transforma a texto y descarta payload/id. Eso debe ampliarse: el rótulo «Confirmar» no basta. El nuevo flujo propuesto:

1. Backend crea intención con propósito, oferta o booking/version, contacto, conversación, vencimiento y resumen inmutable.
2. Después de guardar intención, Vocero envía resumen y botones «Confirmar turno»/«Confirmar cambio»/«Cancelar turno» y «Volver», con ID opaco ligado a acción y términos, dentro de ventana permitida. Persistir ID del mensaje saliente y token hash; fallo deja pending_delivery. Guardar estado antes de red, recuperar pendientes mediante worker en proceso y lease persistente; el outbox de despacho existente aporta patrón, no una cola genérica ya hecha. Ante timeout ambiguo de envío, no afirmar entrega; un botón duplicado sigue asociado a la misma intención y no permite duplicar la operación.
3. Antes de normalizar a texto, ingesta preserva tipo, ID/payload interactivo, identidad, message ID, timestamp y contexto/referencia al mensaje saliente cuando lo aporte Meta. Validar webhook firmado, identidad de negocio/contacto/conversación, token hash de esa acción e intención, entrega vinculada, vigencia y booking/version/términos. Contexto presente debe coincidir; si falta, solo aceptar la correlación criptográfica y metadata suficiente comprobada en el contrato real, de lo contrario fallar cerrado. Vincular message ID confirmador único y transición awaiting→confirmed de forma atómica. Un «sí» interpretado por el modelo solo genera nueva invitación al botón; no autoriza.
4. La herramienta consulta estado y ejecuta. La transacción comprueba intención, versión y condiciones; consume y guarda booking/evento/recibo conjuntamente.
5. Si otro usuario ocupó el lugar, la intención no sirve para una hora distinta. Nueva propuesta y consentimiento. Si venció, igual.

Una cancelación no usa oferta temporal de disponibilidad, pero sí intención sobre reserva concreta/versionada. Listado de próximas reservas debe permitir seleccionar entre varias; reemplazar la selección implícita de próxima cita en `vocero-crm/src/server/agenda/service.ts`, `rescheduleForConversation`, para el nuevo contrato.

El reconocimiento de botón, el consumo de intención y el comando comparten deduplicación; la ingesta no debe crear una segunda reserva además de la herramienta. Puede autorizar y despachar la ejecución, que consulta el recibo; no dos ejecutores con claves distintas. Si el cliente cambia la petición o el operador toma la conversación, expirar intención anterior; botón viejo/negativo no modifica nada. Lista explícita para varias reservas; no «la próxima» por defecto.

D07 requiere aprobación de UX y prueba en Meta real: botón como principal y handoff si no se puede verificar; no incorporar un parser de lenguaje natural como autoridad. Mantener fallback de texto solo para pedir aclaración o intervención. La documentación de Meta de mensajes/webhooks se intentó consultar en esta etapa, pero el sitio devolvió 429/no accesible; no se afirma verificado el detalle completo del payload saliente. El diseño se apoya en los tipos entrantes reales y exige contrastar el contrato vigente/payload real antes de implementarlo, sin omitir el gate obligatorio de WhatsApp. Referencias a verificar en fase de integración: [mensajes interactivos](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages#interactive-messages) y [componentes de webhook](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/components#interactive-messages).

### 9.3 Conocimiento y respuestas

Perfil/KB existente conserva tono, presentación y políticas aprobadas, con su fallback. Catálogo exacto, precio, duración y disponibilidad se consultan a la API; si no responde, el fallback de perfil no autoriza inventarlos. Nunca tomar un precio libre del brief como precio transaccional.

Crear/mover/cancelar devuelve un objeto canónico con ID, estado, versión, nombres snapshots, importes y fechas. Construir confirmación determinista desde él para las tres operaciones. Fallos/timeout no equivalen a éxito. Reintentar usando el recibo aunque la cola de Nea recupere un despacho, sin volver a ejecutar efectos con claves nuevas.

El seguimiento actual (`nea-agent/app/followup.py`) no es recordatorio de citas en estándar. WhatsApp, LLM y atención autónoma reales siguen sin validarse de extremo a extremo según `VALIDACION_LOCAL.md` E/H: validarlos es obligatorio en fase 6 antes del lanzamiento V1.0. Mantenerlo pendiente no equivale a lanzar sin IA.

### 9.4 Recordatorios condicionados, sin otro servicio

Mejora planificada para V1.0, apagada por defecto, independiente del gate de automatización de reserva/movimiento/cancelación. Política simple: uno a N horas, propuesta N=2, consentimiento/opt-out explícito, plantilla e idioma configurados y aprobados cuando se requieren. Añadir sus campos de configuración y `reminder_revision` de booking solo al implementar la mejora, no en fase 1.

Tabla nueva condicionada `booking_reminder_job`: id/org/booking FK compuesta; reminder_revision, due_at, expected_start_utc; status pending/leased/sent/cancelled/skipped/failed/unknown; attempt_count, lease_until, next_attempt_at, Meta message ID nullable, error saneado, timestamps. Único `(org,booking_id,reminder_revision,tipo)` e índice parcial por pending/next_attempt_at. No guardar campañas ni listas de marketing.

Worker en proceso Vocero reclama trabajos mediante lease transaccional y SKIP LOCKED, patrón de `src/server/dispatch/outbox.ts`/`worker.ts`. Tras crear/mover reserva, programar/reprogramar el job en la misma transacción; cambios de horario/profesional incrementan reminder_revision e invalidan anterior, asistencia no crea recordatorios nuevos. Antes de enviar, releer estado agendada, revisión/inicio, consentimiento y hora; cancelar/anular suprime pendientes; si due_at ya pasó y el envío no corresponde, omitir con motivo. Caída no borra trabajos; red siempre fuera de transacción.

Reutilizar `vocero-crm/src/server/whatsapp/templates.ts` (sendTemplate exige approved), `template-events.ts`, `src/server/inbox/window.ts` y `send.ts`. Dentro de ventana, mensaje permitido; fuera, plantilla oficial aprobada adecuada a utilidad, variables verificadas y política del canal. No garantizar categoría/aprobación antes de Meta ni enviar texto libre como fallback fuera de ventana. El seguimiento de Nea estándar no es este worker.

Deduplicación local no implica entrega externa exactamente una vez: si Meta aceptó pero se perdió respuesta/ID, marcar unknown para conciliación/visibilidad y no reenviar a ciegas. Comprobar que un job invalidado no llegue a envío mediante revalidación inmediata, cancelación de lease y control de revisión; si la cancelación llega después de iniciar solicitud remota no se puede retirar un mensaje entregado, dejar trazabilidad. Nunca modificar la reserva por fallo del recordatorio.

Requisitos externos: número/conexión/permisos, consentimiento, plantilla aprobada y sin restricciones de cuenta. Costos: mensajes según mercado/categoría/condiciones vigentes, consumo IA separado (el recordatorio determinista no usa LLM) e infraestructura. Sin tarifas inventadas ni promesa de gratuidad; fuente oficial consultada: [WhatsApp Business Platform Pricing](https://business.whatsapp.com/products/platform-pricing). No se conectó cuenta, configuró Meta ni contrató proveedor en esta etapa. Si las plantillas impiden la mejora, registrar impedimento y dejarla apagada, sin bloquear reservas IA ya validadas.

## 10. Permisos y eventos

Reutilizar sesión/organización y clave bot existentes (`vocero-crm/src/lib/auth/session.ts`, `src/server/bot/auth.ts`). V1.0 permite owner/admin en operaciones del negocio, atenciones, cobros y estadísticas; miembro genérico se deniega por defecto. Bot solo alcance propio y acciones conversacionales autorizadas. No añadir agenda_grant ni login profesional en V1.0. Matriz general preservada para ampliación posterior:

| Actor | Agenda | Configuración | Clientes / conversaciones |
|---|---|---|---|
| Owner/admin | Todas las reservas y resultados | Catálogo, horarios, usuarios | Alcance actual del CRM |
| Recepción, posterior a V1.0 | Futuras reservas/bloqueos con atribución | No secretos/usuarios | Solo acceso necesario, aislado y probado |
| Profesional, posterior a V1.0 | Futuras citas/asistencia/resultado propios | Lectura mínima | Sin bandeja general, cobros ajenos ni reportes del negocio |
| Bot | Citas del contacto de conversación, acciones habilitadas | Catálogo público estructurado | Solo contexto de esa conversación |

Antes de cuentas restringidas, auditar **todas** las páginas/API legacy y exports que una sesión puede abrir: bandeja, contactos, fichas, resultados, settings, búsquedas y SSE. Un rol nuevo limitado solo en `/api/barberia` seguiría teniendo acceso al CRM anterior. Denegar por defecto atribuciones desconocidas y retirar accesos al revocar vínculo/miembro.

Eventos: mantener `booking.updated`, añadir invalidaciones de horario/catálogo y `payment.updated` con IDs/versiones, no importes privados completos. Inicio invalida resumen tras cambios de booking/cobro; refetch con snapshot de lectura consistente. Publicar después del commit. En `GET /api/events`, controlar acceso también a eventos originales con contenido de mensaje; en V1.0 solo owner/admin, y filtrar por alcance cuando existan cuentas restringidas. Revalidar sesión/alcance y cerrar streams al revocar permisos.

El bus es in-process y no durable. Tras reconexión, foco o invalidación, la UI consulta BD y vuelve a validar antes de confirmar; no deduce disponibilidad por el evento. Un fallo de SSE no puede invalidar un commit. Empezar con una sola réplica Vocero; múltiples procesos requieren otro mecanismo de distribución, fuera del MVP. Evidencia: `vocero-crm/src/server/events/bus.ts`, `src/app/api/events/route.ts`.

## 11. Cambios necesarios en Vocero y UI

| Área existente | Cambio futuro probable |
|---|---|
| `src/lib/db/schema.ts`, `ids.ts`; `drizzle/` | Nuevas entidades, FKs/checks/índices, snapshots e historial; solo migraciones nuevas. |
| `src/server/agenda/service.ts`, `availability.ts`, `offers.ts`, `settings.ts`, `queries.ts`, `context.ts` | Adaptadores de modo y proyección; sustituir las reglas globales al activar barbería; conservar lectura histórica. |
| `src/app/api/bookings/`, `calendar/`, `bot/bookings/`, `bot/availability/` | Evitar escritores legacy; contexto/versionado y errores claros. |
| `src/server/inbox/ingest.ts`, `eliminar.ts`, `send.ts` | Confirmaciones verificables, preservación de historia, envío deduplicado de resúmenes. No reescribir transporte. |
| `src/server/bot/profile.ts`, `src/app/api/bot/context/route.ts`, `docs/openapi.json` | Capacidad nueva, contexto multirreserva y contratos versionados. |
| `src/lib/auth/roles.ts`, `src/lib/api.ts`, layouts/páginas protegidas y APIs CRM | Autorización integral antes de abrir acceso restringido. |
| `src/server/events/bus.ts`, `src/app/api/events/route.ts`, `src/components/use-events.ts` | Invalidación y filtrado por alcance, recuperación por consulta. |
| `src/components/bookings/*`, `src/components/settings/agenda-client.tsx`, `src/lib/nav.ts`, `src/app/(app)/bookings/page.tsx` | Servicio/profesional/precio, selección por recurso, flujos y horarios. Nuevas pantallas propuestas para profesionales y catálogo. |
| `src/server/seed/demo.ts`, `src/app/api/seed/demo/route.ts`, onboarding | Evitar que demo de ferretería o carga forzada destruya configuración/reservas de barbería; adaptar guía sin ejecutar seeds automáticamente. |
| `src/app/page.tsx`, `src/components/results/`, `src/server/analytics/period.ts`, `shared.ts`, `src/lib/nav.ts` | Inicio y selectores Hoy/Semana/Mes con métricas operativas; conservar utilidades pero no usar leads ganados como cobros. Ocultar pipeline/reportes genéricos/Laboratorio en navegación de barbería y mantener código. |
| Nuevos módulos propuestos atenciones/cobros/estadísticas | Walk-ins, tiempos reales, cobro/revisión y agregados; API de mostrador no disponible al bot. |
| Pruebas agenda/contrato y docs | Ampliar tests y publicar especificación de nuevas rutas; conservar regresiones originales. |

Diseño UI en modo operativo: conservar tema, tokens y controles. Agenda con una acción dominante «Reservar», alternativa «Bloquear», filtro de profesional y vistas que no compriman toda la barbería en móvil. Panel lateral con resumen explícito; errores de conflicto preservan lo completado; campos básicos primero, servicios y horarios en secciones breves. Estados loading/empty/error/closed/forbidden, foco y teclado verificables. Los detalles técnicos de UTC, revisiones y SQL no deben aparecer en el flujo del dueño.

Navegación V1.0: Inicio, Agenda, Clientes, WhatsApp, Configuración; barberos/servicios/horarios/negocio/IA/recordatorios agrupados en Configuración. Inicio usa un solo resumen y una tabla breve por profesional/servicios; gráficos solo cuando explican datos. Agenda añade «Atender sin turno», «Finalizar» y «Cobrar» de forma contextual, sin formularios contables. Ocultar no equivale a autorización ni a desactivar procesos: canales ajenos, conectores y superficies fuera de alcance se verifican mediante sus banderas/rutas, sin borrar dependencias.

La guía permite configurar horario general, profesionales, servicios/asignaciones y probar una reserva manual sin credenciales externas; después guía WhatsApp e IA hasta una prueba real satisfactoria. La fase manual no completa la preparación comercial de V1.0. No presentar el producto como terminado mientras la integración obligatoria no funcione.

## 12. Migración progresiva, sin pérdida de datos

**Diseño para una fase futura autorizada. No se creó ni ejecutó migración alguna.** No editar `drizzle/0009_motor_agenda.sql`, las otras migraciones históricas ni migraciones de Nea existentes.

### 12.1 Camino inicial V1.0: instalación nueva y datos ficticios

Usar proyecto Compose, puertos, red y volúmenes de desarrollo aislados, con BD nueva. No reutilizar ni vaciar los volúmenes de etapa 2. Aplicar migraciones originales más las aditivas de la fase, crear dueño y catálogo ficticio de ensayo explícitos. No copiar automáticamente demo de ferretería ni asignar precios reales. Activación fresh requiere cero ocupaciones legacy pendientes, esquema/checks/exclusión disponibles y rutas legacy bloqueadas; entonces modo barber sin mapeo complejo de negocios reales.

Las tablas se agregan cuando las requiere cada fase: catálogo F1; horarios/booking v2 y exclusión F2; ofertas web/recibos/historia F3; walk-ins y pagos/revisiones F4; intenciones/metadata bot F5; jobs recordatorio solo si se habilita mejora F6. Campos de tiempos reales/snapshots y checks necesarios para marcar realizada deben existir antes de ese primer comando en F3, dentro de expansión F2/F3; no esperar reportes para guardar el hecho real. F4 amplía captura retrospectiva/time_basis actual y operaciones mostrador, no inventa tiempos de resultados ya registrados. Ajustar dependencias de FK sin construir módulos futuros por comodidad. Restricciones llegan con sus campos/primer escritor, nunca después de habilitarlo.

### 12.2 Camino de negocio con datos reales: posterior, no bloqueante del MVP nuevo

El procedimiento siguiente se conserva por su valor de preservación. Implementar/ensayar este migrador completo solo si se decide adoptar datos existentes. No es dependencia de las fases iniciales ni excusa para tocar ahora la instalación de etapa 2. Si se pretende usar sus datos o cualquier negocio real, su preflight y resolución sí son obligatorios antes del corte:

1. **Ensayo aislado y backup.** Copia restaurable de BD/volúmenes y versiones; ensayo en clon descartable con datos ficticios o protegidos. La instalación `.local-etapa2` actual no se usa como banco destructivo. Verificar restauración, no solo generar un dump.
2. **Expandir en modo legacy.** Nueva migración con tablas/columnas v2 y constraints compatibles con filas antiguas; aplicación nueva capaz de leer ambos modelos, barbería desactivada. Backfill solo registra datos realmente conocidos. No activar nueva agenda porque la migración de esquema terminó.
3. **Configurar y clasificar.** Crear catálogo y profesionales reales en la futura fase; proponer correspondencias. Toda ocupación activa que alcance el instante de corte o el futuro debe tener profesional asignado explícitamente, incluso si empezó antes del corte y termina después. Duración e instante originales se conservan; servicio/precio desconocidos se marcan `legacy_import`, no se deducen de la duración ni se rellenan con cero.
4. **Resolver conflictos.** Reportar intervalos cruzados, citas fuera de jornada, referencias inválidas y horarios superpuestos. No cancelar, recortar o reasignar automáticamente. Importaciones activas se validan contra el mismo recurso; si hay conflicto sin resolver, bloquear activación. Pasado terminal puede seguir v1 visible como legado.
5. **Bloqueos globales.** Conservar el registro original y crear grupo con hijos por profesional, vinculados mediante `legacy_source_id`; señalar original mediante `migrated_block_group_id`. El original deja de contarse en la proyección de capacidad v2, sin borrar ni falsificar su estado histórico. Evitar duplicado en listados. Cierres all mantienen esa semántica para profesionales que se activen después.
6. **Ventana de corte.** Pausar escrituras de agenda mediante `mode=transition` y clientes de agenda nuevos, sin prometer disponibilidad mientras se corta. Reconciliar cambios desde el ensayo, verificar que no quedan citas activas sin mapear. Convertir sesiones manteniendo ID y condiciones históricas, completar índices/checks y exclusión. Cambiar índice único global para limitarlo a `agenda_version=1` o retirarlo cuando no sea necesario; si queda sin limitar, impediría reservas simultáneas de barberos diferentes.
7. **Cerrar vías antiguas.** App y Nea compatibles antes de `mode=barber`. Guardas de endpoints y trigger de protección futuro en `booking` rechazan escrituras v1 cuando el modo es barber, tomando el lock de política; un binario antiguo no puede insertar capacidad global fuera de la exclusión. En transition se bloquean escrituras ordinarias de agenda también en BD; el procedimiento de corte usa un permiso de mantenimiento específico, no una excepción activable por un body de API. No ejecutar dos versiones escritoras simultáneamente.
8. **Activar manual, observar y después IA.** Comprobar conteos, IDs, instantes UTC, referencias externas, snapshots/unknowns y resultados de pruebas; activar panel por recurso, mantener bot nuevo apagado hasta sus gates. No llamar conectores Zoom/Google durante backfill.

PostgreSQL 16 no permite añadir una exclusión como `NOT VALID`: planificar escaneo/lock y ventana de mantenimiento según tamaño; no prometer un cambio online sin ensayo. Referencia: [ALTER TABLE, ADD CONSTRAINT](https://www.postgresql.org/docs/16/sql-altertable.html), que limita `NOT VALID` a CHECK/FK. Las futuras migraciones deben contemplar que el Dockerfile actual ejecuta el migrador antes de arrancar (`vocero-crm/Dockerfile`, `scripts/migrate.mjs`); el corte de datos/política no debe suceder automáticamente y a ciegas en cada boot.

**Retroceso:** antes de escrituras v2 puede mantenerse modo legacy con expansión compatible. Después de aceptar citas simultáneas por barbero no es seguro volver al binario/índice global antiguos. Preferir arreglo hacia delante o agenda temporalmente de solo lectura; restaurar backup exige reconciliar operaciones posteriores y autorización expresa. No eliminar filas nuevas para hacer entrar un downgrade. Mantener backups, plan de recuperación y registro de corte.

## 13. Riesgos y complejidad de mantenimiento

| Riesgo | Impacto y mitigación |
|---|---|
| Writer legacy o importación que evita regla v2 | Reservas fuera de exclusión. Gate de modo en API y BD; inventario de rutas, seeds, tests e importadores. |
| Datos previos incompletos/conflictivos | Activación incorrecta. Asignación humana, unknowns explícitos, preflight bloqueante y ensayo de preservación. |
| Dependencia de extensión/DDL | Falla de despliegue o locks largos. Comprobar `btree_gist` y privilegios, migración ensayada y mantenimiento programado. |
| Locks amplios y «cualquiera» | Contención con muchos candidatos. Transacciones cortas, tiempos acotados, orden estable; medir antes de ampliar a cadenas grandes. |
| Historia vs eliminación y privacidad | Cascada borra citas o retención excesiva. FK restrictiva, anonimización explícita y política D11; no duplicar datos personales innecesarios. |
| Autorización incompleta de profesionales | Fuga de CRM por APIs/SSE antiguos. No habilitar cuentas restringidas hasta auditoría y pruebas integrales. |
| Precio/duración/horarios cambiados durante conversación | Consentimiento con términos obsoletos. Revisiones, ofertas caducables y reaceptación; condiciones históricas en movimientos. |
| Walk-in en curso excede estimación | Puede acercarse una cita ya confirmada. Ampliación transaccional anticipada, no ofertable si venció abierta, alerta y resolución sin pisar citas. |
| Cobro repetido o corrección silenciosa | Ingresos falsos. Único lógico por atención, locks/recibos/versiones, trigger de consistencia y revisiones append-only. |
| Fechas/reportes mal atribuidos | Mezclar creación, atención y cobro da cifras incorrectas. Semántica 3.10, snapshots de corte, consultas separadas y asOf coherente. |
| Gate real WhatsApp/IA o cuenta/plantilla restringidos | V1.0 no completa sin operaciones reales. Validar dependencias temprano; recordar que impedimento de recordatorio no bloquea artificialmente el núcleo IA. |
| LLM inventa o interpreta mal consentimiento | Citas no autorizadas. Backend valida tokens e intención confirmada por mensaje real; resumen determinista. |
| Firma/identidad o ventana de WhatsApp | Confirmación falsa o mensaje no entregado. Webhook verificado, identidad de Vocero, ventana controlada, fallo sin efecto y handoff. |
| Fallo después del commit / despacho repetido | Duplicados. Recibos e intención consumida en transacción; entrega deduplicada y recuperación por ID. |
| SSE de un solo proceso | UI pierde invalidación al escalar. Una réplica en MVP, consultas de recuperación; otra distribución solo si se justifica. |
| Divergencia del upstream | Merges costosos en schema/agenda/tools. Módulo acotado, adaptadores pequeños, contratos versionados y pruebas de ambos modos; no actualizar upstream como parte de esta etapa. |
| Dependencias y tzdata | Cambios de comportamiento. Mantener locks/versiones del ensayo; revisar actualizaciones separadamente y probar tiempos/adapter. |
| Uso demo en negocio real | Datos incoherentes/borrado. Separar fixtures y deshabilitar carga destructiva con datos reales; nunca seed automático. |

Una solución independiente integrada sería razonable si en el futuro hubiera agenda compartida entre productos, SaaS o despliegues autónomos con escala propia. Hoy agregaría sincronización de contactos, permisos y recuperación distribuida sin eliminar las modificaciones de UI/Nea; no hay un motivo técnico suficiente para elegirla. Ampliar el monolito reduce operación, pero exige mantener un fork ordenado y vigilar cambios upstream. Evidencia del historial de ese riesgo: `vocero-crm/docs/adr-002-conectores-de-agenda.md` y constitución `.specify/memory/constitution.md`.

## 14. Estrategia de pruebas

No se ejecutan en esta etapa. Ejecutarlas después en entorno aislado autorizado, nunca contra volúmenes de la instalación existente por accidente.

### P1 — Cálculo puro

Reloj inyectado; casos de shop/profesional/intersección, herencia explícita, jornada dividida, cierre y reemplazo de fecha, servicios no habilitados/inactivos, margen, duración variable, frontera exacta de aviso/horizonte, grilla distinta de duración, medianoche y rangos carry-in, offsets equivalentes y horas ambiguas/inexistentes. Probar propiedades: todo slot cabe en jornada, no cruza ocupación y dura lo esperado.

### P2 — PostgreSQL real, indispensable

Dos o más conexiones con barrera para forzar carreras: mismo inicio, inicios diferentes cruzados, contención web/bot, dos profesionales independientes, reserva/bloque en ambos órdenes, grupos all/subset, reprogramación simultánea, edición de horarios frente a reserva, desactivación/activación y asignación any. Consultar el estado persistido, no solo status HTTP.

Probar constraint directamente: INSERT/UPDATE no cooperante v2 tampoco solapa; NULL/infinito/rango vacío/versión incorrecta no eluden checks y FK compuesta rechaza cruce de organización. D04 revisada: distintas citas del mismo contacto/número con otros barberos son válidas; repetición de la misma intención/oferta no. Probar grupos sin filas parciales y movimiento fallido que conserva original.

`vocero-crm/tests/unit/booking-race.test.ts` simula `23505` del índice actual: no demuestra exclusión de intervalos de PostgreSQL. Crear suite de integración específica, no ampliar solo mocks. Nea tiene precedentes de fixtures PG en `nea-agent/tests/test_pg_store.py`; su URL de tests debe apuntar a una base descartable, porque las pruebas pueden crear/eliminar bases.

### P3 — Dominio, API y seguridad

Idempotencia secuencial/concurrente, pérdida de respuesta, misma clave distinto payload, misma intención distinta clave, oferta consumida/vencida, cambio de precio/revisión, cancelación repetida, terminales, asistencia separada, expectedVersion y errores. Regresiones exactas de cuatro limitaciones de etapa 2. RBAC owner/admin/bot en endpoints/páginas/SSE/exports, miembros genéricos rechazados, tokens ajenos y permisos revocados; pruebas de aislamiento profesional se implementan con esa función posterior.

Walk-ins inmediatos con aviso positivo no deben bloquearse por aviso/grilla, pero sí por cita/bloque/jornada. Carga retrospectiva usa extremos reales, queda realizada una vez y no aumenta reservas recibidas; curso vencido no se oferta. Finalizar+payment falla todo o nada. Dos conexiones cobran la misma atención: un único pago lógico y una revisión inicial. Cobrar no realizada/test/bloque se rechaza también en DB; corregir/anular requiere versión y motivo y no pierde historia.

### P4 — UI y contratos de Nea

Reserva, movimiento, cancelación y bloqueo en escritorio/móvil/teclado; error sin pérdida de formulario, agenda general/individual, filtros y carga incompleta. Tests gemelos Vocero–Nea para payloads reales 201/200, error anidado, capacidad ausente/obsoleta, DTO incorrecto, oferta cambiada y selección entre varias reservas.

Simular LLM que propone precio/horario ajeno, autoriza cancelación sin mensaje real o reintenta tras timeout: backend impide efectos. Botones con ID/payload falsificado, rótulo válido pero token ajeno, contexto discordante, botón viejo, repetido, negativo o conversación en handoff deben fallar sin mutación. Ensayar firma, metadata preservada antes de normalizar texto, caída antes/después del commit y entrega incierta. Prueba real controlada con WhatsApp/LLM requiere habilitación posterior del dueño y es obligatoria antes de V1.0; no sustituirla por mocks.

### P5 — Migración y operación

Clon con datos de etapas previas, citas de 60 min y catálogo de 30, bloques globales, precio desconocido, filas terminales/test, contactos borrables y conflictos intencionados. Comparar IDs, tiempos, conteos e historia antes/después; activación bloqueante si falta mapeo; ensayo de backup/restore y límites de rollback. Reinicio conserva todo, migración no se repite destructivamente y modo legacy no cambia por arranque.

### P6 — Reportes y cobros verificables

Fixture de días distintos para creación/servicio/cobro; walk-in retrospectivo, ocasional sin contacto, corte+barba marcado sí (un corte/un servicio), barba marcado no, impaga, cortesía, descuento, cancelación, ausencia, pago corregido y anulado, mezcla de orígenes y test/bloques. Afirmar conteos y sumas exactos en Hoy/Semana/Mes y por profesional/servicio. Revisiones de cobro no multiplican importes; corregir paid_at mueve período, cambiar catálogo no altera cortes históricos. Cruces de medianoche/semana/mes paraguayos y snapshot durante corrección concurrente.

Fixture numérico de diseño, no ejecutado ni cargado, con reloj de ensayo fijado al 03/11/2026: en hora local, tres reservas recibidas el lunes 26/10/2026 (una whatsapp_ai, una panel_manual, una whatsapp_human). La primera se realiza viernes 30 como corte y se cobra sábado 31 por G. 45.000; la segunda se cancela martes 27; la tercera es no_show viernes 30. Walk-in corte realizado jueves 29, cargado/cobrado viernes 30 por G. 30.000; walk-in barba realizada viernes impaga; walk-in corte gratuito realizado viernes sin pago ficticio.

| Consulta, antes de correcciones | Servicios / cortes | Reservas recibidas / canceladas / ausencias | Cobros válidos |
|---|---|---|---|
| Viernes 30 | 3 / 2 | 0 / 0 / 1 | G. 30.000, una atención cobrada que se realizó el jueves |
| Semana 26/10–01/11 | 4 / 3 | 3 / 1 / 1 | G. 75.000, dos cobros |
| Octubre completo | 4 / 3 | 3 / 1 / 1 | G. 75.000, dos cobros |

WhatsApp recibidas de esa semana =2, manuales=1; walk-ins=3, aparte. Corregir la fecha del cobro de G. 45.000 a 02/11 conserva dos revisiones pero baja ingreso semanal/octubre a G. 30.000 y suma G. 45.000 en noviembre. Anular el cobro de G. 30.000 deja ingreso octubre=0 sin quitar los cuatro servicios históricos. Esos números exigen tratar revisiones como historia, no sumar ambas versiones. El fixture debe ejecutarse posteriormente en PG real y contrastarse con UI.

Regresión: typecheck/lint/test/build Vocero y suite Nea, modos/banderas pertinentes. **Cada fase** construye y arranca su imagen con Compose en un entorno aislado, hace smoke HTTP/migración/persistencia y registra evidencia, sin esperar fase 7 ni usar Docker existente. Los 1.389 tests Vocero y 559 Nea reportados en `VALIDACION_LOCAL.md` son línea base histórica, no resultados de este diseño.

## 15. Estrategia de despliegue y requisitos

Mantener Compose con Vocero, Nea y PostgreSQL; volúmenes persistentes y red interna para BD. Una réplica por aplicación. Fases manuales operan sin credenciales externas para pruebas internas; **V1.0 comercial exige WhatsApp/IA reales validados**. Sin servidor de calendarios externo ni reuniones virtuales; preservar referencias antiguas sin activar Zoom. Recordatorios pueden quedar desactivados si una dependencia externa impide la mejora y se documenta.

En la fase de ejecución futura verificar: imágenes/versiones compatibles, recursos, puertos, PostgreSQL 16 con extensión permitida, sesión UTC, timezone reconocida, migraciones ensayadas, backup restaurable y política de modo. Crear/gestionar secretos con el mecanismo existente sin incluirlos en docs/repositorio. Para prueba IA, comprobar BOT_API_KEY/firma, identidad/allowlist, endpoint de salud, modelo y ventana de canal; no vaciar `ALLOWED_WA_IDS` ni encender agente implícitamente.

Producción: dominio/TLS, webhook oficial y firma, acceso a panel, protección de puertos internos, backup programado con restauración comprobada y revisión de política de datos. No añadir proveedores como dependencia del núcleo. Las tareas de copia periódica y observabilidad se diseñarán al desplegar, no se programan ahora.

Construir artefactos fijados a commits del futuro desarrollo, publicar matriz de compatibilidad Vocero/Nea/contrato y procedimiento de actualización. Validar health/readiness y migración antes de abrir escrituras. Si Nea está caído, panel sigue operativo; si PG está caído, no confirmar ninguna reserva. No recrear volúmenes para «arreglar» una migración.

La instalación de etapa 2 sirve de referencia, no se reinicia ni reconstruye aquí. No se leen credenciales ni se modifican `.env`, Compose, Dockerfiles o volúmenes.

## 16. Plan definitivo de desarrollo: siete fases internas hasta V1.0

Todas son futuras y requieren autorización de implementación. No comenzar una fase con errores críticos abiertos en su dependencia. Aprobación documental previa de reglas/contratos que afecten a la fase; D01–D15 no son todas decisiones comerciales ya aprobadas. Los archivos nuevos son candidatos, no archivos creados.

**Gate transversal de cada fase:** tests pertinentes + typecheck/lint/build Vocero y suite Nea afectada; construir imagen y arrancar Compose de desarrollo aislado con puertos/volúmenes propios, smoke HTTP y persistencia de lo agregado, registrar evidencia. No esperar la última fase para descubrir problemas Docker, ni tocar la instalación de etapa 2. No exigir WhatsApp real para aprobar catálogo, pero tampoco considerar ese hito una V1.0 comercial.

### Fase 1 — Profesionales y servicios

- **Objetivo/problema:** configurar quién atiende y qué ofrece sin cuentas obligatorias ni catálogo en texto libre.
- **Módulos:** profesionales, servicios, relación, clasificación mínima de corte y administración owner/admin.
- **Dependencias:** aprobar PYG, límites/datos de catálogo D01, acceso D06 y clasificación D12; base aislada nueva con migraciones originales disponibles.
- **Archivos probables:** `vocero-crm/src/lib/db/schema.ts`, `ids.ts`; nuevas migraciones en `drizzle/`; nuevos `src/server/barberia/{profesionales,servicios,validacion,permisos}.ts`, APIs y pantallas bajo Configuración; `src/lib/nav.ts`.
- **Entregables:** CRUD/activación, PYG exacto, duración y counts_as_haircut, asignación muchos a muchos, UI breve responsive. Sin agenda_grant, vínculo de cuentas ni intenciones.
- **Pruebas concretas:** persistencia y reinicio; FKs tenant, checks/versión, acceso owner/admin y rechazo de member; desactivar no borra historia; build/smoke Docker aislado del gate transversal.
- **Terminada cuando:** dueño configura dos barberos con varios servicios, habilitaciones correctas y catálogo persistente sin necesitar IA ni usuarios por profesional; regresión de auth intacta.

### Fase 2 — Horarios, disponibilidad y protección de intervalos

- **Objetivo/problema:** determinar capacidad real por profesional y cerrar garantía estructural antes de habilitar escrituras.
- **Módulos:** política, horarios, excepciones, motor, esquema booking v2 y exclusión.
- **Dependencias:** fase 1; D02/D05/D10; disponibilidad/privilegios de btree_gist en PG 16 aislado.
- **Archivos probables:** nuevas migraciones de horarios/booking/exclusión; nuevos `horarios.ts`, `disponibilidad.ts`, `repositorio.ts`; UI horarios y APIs; helpers `src/lib/time/slots.ts` solo si prueba demuestra necesidad.
- **Entregables:** local/profesional, herencia explícita, jornadas divididas, excepciones, descanso y cálculo service/specific/any con cobertura. Exclusión/checks antes del primer writer público; en fresh con preflight vacío, limitar índice único global a filas v1 al instalar protección v2 para poder probar dos profesionales a la misma hora. APIs escritoras v2 siguen deshabilitadas hasta fase 3. Guardar fin y duración según reglas definidas.
- **Pruebas concretas:** P1 completo; carry-in y frontera de aviso/horizonte; INSERT/UPDATE incompatibles por dos conexiones PG reales; distintos profesionales válidos; fresh sin ocupaciones legacy permite preflight; gate Docker.
- **Terminada cuando:** matriz de opciones y tests declarativos de intervalos pasan; no ofrecer fuera de horario ni inventar capacidad global. Crear/mover desde UI todavía no habilitado hasta fase 3.

### Fase 3 — Reservas manuales y calendario multibarbero

- **Objetivo/problema:** operar agenda segura desde panel como incremento interno.
- **Módulos:** comandos de reserva/bloque/asistencia/resultado, ofertas web, recibos/historia, versiones, SSE y calendario.
- **Dependencias:** fase 2; estados/política D03/D08 aprobados; activar modo barber en fresh mediante preflight sin mapear negocio real.
- **Archivos probables:** nuevos `reservas.ts`, `ofertas.ts`, `operaciones.ts`, `historial.ts`, `bloqueos.ts`; APIs `/api/barberia/v1`; adaptación/gates en `src/server/agenda/` y rutas legacy; `src/components/bookings/*`, `src/server/events/bus.ts`, `src/app/api/events/route.ts` y migraciones nuevas necesarias.
- **Entregables:** crear/consultar/mover/cancelar, bloques/ausencias todo o nada, asistencia y resultado con tiempos reales confirmados, calendario general/individual y snapshots. `outcome=realizada` delega al mismo comando de finalización sin cobro; fase 4 amplía ese comando, no crea otro resultado paralelo. Verificar unicidad global ya limitada a v1 en fase 2 y cerrar writers legacy antes de habilitar v2. No anunciar lanzamiento comercial.
- **Pruebas concretas:** P2/P3, cuatro regresiones de etapa 2, reintentos/HTTP perdido, race con diferentes inicios, duración histórica, grupo atómico y rollback del movimiento; desktop/móvil/teclado y SSE reconectado; gate Docker.
- **Terminada cuando:** dos barberos atienden simultáneamente y ningún camino deja solapes; cambios de catálogo no alteran términos; UI recupera conflictos sin pérdida de formulario e historia persiste.

### Fase 4 — Gestión del negocio

- **Objetivo/problema:** registrar mostrador, trabajo real y cobros efectivos, con un Inicio sencillo.
- **Módulos:** walk-ins, comienzo/finalización/ampliación, cobro/revisión, estadísticas y cliente/historial.
- **Dependencias:** fase 3; D11–D14 sobre retrospectiva, corte de períodos y correcciones.
- **Archivos probables:** campos operativos nuevos en `schema.ts`, migraciones de pagos/revisiones; nuevos `atenciones.ts`, `cobros.ts`, `estadisticas.ts`; API de mostrador/cobros/summary; `src/app/page.tsx`, navegación, componentes de agenda/cliente y reutilización de `src/components/results/*`/`src/server/analytics/{period,shared}.ts`.
- **Entregables:** inmediato/retrospectivo/ocasional, una atención por hecho, finalización simple con cobro opcional atómico; pago efectivo/transferencia/tarjeta, ajuste y corrección trazables; Hoy/Semana/Mes, cortes/servicios/cobros y desglose por profesional/origen/servicio.
- **Pruebas concretas:** mostrador admite ahora con antelación positiva sin pisar cita; atención vencida en curso no ofertable; finalización/pago conjunto revierte completo; carrera de cobro único, versiones/revisiones y anulación; P6 fixture exacto; prueba de Inicio/Agenda móvil y gate Docker.
- **Terminada cuando:** estadísticas coinciden con hechos por sus fechas, cero ingresos por impagas/reservas, cero duplicados por revisiones y correcciones explicables. Todavía no V1.0 terminada sin IA real.

### Fase 5 — APIs y automatización con Nea

- **Objetivo/problema:** atender conversación mediante catálogo/agenda reales y consentimiento comprobable, primero en integración controlada.
- **Módulos:** capacidad nueva, APIs bot, opciones/intenciones/botones, metadata de ingesta, identidad, tools/state/prompt y handoff.
- **Dependencias:** fase 4; D07; revisar contrato vigente de Meta y guardar IDs/payloads antes de normalización, sin cambiar el sobre firmado de despacho.
- **Archivos probables:** nuevas rutas `/api/bot/barberia/v1`, `confirmaciones.ts`, migración nueva de intenciones/metadata y campos de oferta bot; `src/server/bot/profile.ts`, `src/server/inbox/{ingest,webhook,send}.ts`, contratos OpenAPI; `nea-agent/app/{crm,tools,state,profile,agenda,prompt,turn}.py`, tests; migración Nea solo si su espejo la necesita.
- **Entregables:** catálogo/precios/ubicación-horarios aprobados, profesionales, disponibilidad, selección/intención, creación/movimiento/cancelación propia y confirmación canónica; manejo de fallos, reintentos y humano. Nea sin acceso directo a booking ni cobros.
- **Pruebas concretas:** contrato gemelo 201/200/error anidado/capacidad; botones simulados auténticos/falsos/vencidos/repetidos/contexto ajeno; LLM inventa precio/hora/consentimiento sin efecto; varias reservas/número compartido; timeout y replay; gate Docker conjunto Vocero/Nea.
- **Terminada cuando:** flujos deterministas y conversación de ensayo pasan con backend real y pruebas de fallo; esta evidencia con mocks no reemplaza WhatsApp real de fase 6.

### Fase 6 — Integración real WhatsApp + IA, obligatoria

- **Objetivo/problema:** demostrar en el canal del cliente las tres operaciones automatizadas exigidas para V1.0.
- **Módulos:** canal oficial, webhook firmado, proveedor IA mediante proxy existente, herramientas, entrega, handoff y mejora recordatorio si viable.
- **Dependencias:** fase 5; autorización posterior para configuración/uso de credenciales, número de prueba autorizado, cuenta/permisos disponibles, modelo real y allowlist explícita. No se configuran en etapa 3.1.
- **Archivos probables:** adaptadores/test/documentación de integración en ambos proyectos; configuración de desarrollo aislada gestionada fuera de Git cuando se autorice. Solo si recordatorios viables: `recordatorios.ts`, configuración y tabla job, worker Vocero y pruebas de plantillas.
- **Entregables:** cliente reserva, reprograma, cancela con botón real verificable; confirmaciones exactas, aparición en calendario, identidad propia y toma humana. Recordatorio opcional documentado con dependencia/estado separado.
- **Pruebas concretas:** varios turnos reales («mañana después de las 4»), selección de servicio y profesional/any, dos citas del cliente y selección correcta, webhook/reintento/botón duplicado, cambios de términos, indisponibilidad y handoff; no salir de allowlist ni exponer credenciales. Build/smoke Docker aislado y correlación mensaje→intención→operación→booking.
- **Terminada cuando:** reserva/movimiento/cancelación completas con Meta y modelo reales dejan un solo efecto correcto en PG y respuesta correcta al cliente. Si faltan cuenta/modelo/credenciales, fase sigue pendiente y V1.0 no termina. Si solo faltan plantillas de recordatorio, dejar mejora apagada con impedimento documentado y avanzar núcleo.

### Fase 7 — Validación integral V1.0, piloto y despliegue

- **Objetivo/problema:** entregar un sistema usable, íntegro y reproducible, no solo una demostración local.
- **Módulos:** todos los obligatorios; operación/instalación/backup/restauración y documentación.
- **Dependencias:** fases 1–6 sin errores críticos, AC01–AC24 y decisiones de producción cerradas. No depende de roles profesionales ni migración compleja si el destino es nuevo.
- **Archivos probables:** pruebas de ambos repositorios, futura guía de instalación/uso, Compose e imágenes del desarrollo autorizado; Dockerfiles solo ante necesidad comprobada, sin alterar despliegues ajenos.
- **Entregables:** instalación limpia y actualización ensayadas, versiones fijadas/compatibles, persistencia, restauración, UI responsive, piloto controlado con barbería, guía sencilla para dueño y soporte.
- **Pruebas concretas:** AC01–AC24; P1–P6 según alcance, snapshots antes/después de reinicio/restore, cifras del negocio reconciliadas, fallos PG/Nea/Meta, roles/secretos, móvil/desktop/teclado, Docker build/run final y evidencia real de fase 6.
- **Terminada cuando:** propietario completa tareas cotidianas y otra persona instala/restaura con la guía; piloto sin errores críticos y evidencia de WhatsApp+IA reales adjunta. No declarar V1.0 por tener solo CRUD y reservas manuales.

## 17. Criterio de lanzamiento y verificación documental

Fuente normativa de aceptación: AC01–AC24 en `ESPECIFICACION_FUNCIONAL.md`. La entrega exige seis módulos: agenda/reservas, profesionales, servicios, WhatsApp+IA, clientes y gestión del negocio. Atenciones sin turno, finalización y cobros son parte de ese núcleo, no extensiones futuras. Recordatorios se evalúan aparte con estado habilitado/probado o apagado por impedimento externo documentado.

Se conservan exclusión de intervalos, transacciones, locks, idempotencia, versiones, permisos, validación temporal, snapshots e historia. Se simplifica por no construir roles futuros, migración empresarial completa, ERP ni tecnologías adicionales. Los períodos siguen hechos operativos, sin contadores duplicados. Datos originales y despliegue de etapa 2 quedan fuera de esta actividad.

La etapa 3.1 solo revisa documentos; no cumple gates de ejecución. Pruebas/build/Docker/Meta de fases futuras son propuestas, no resultados actuales. Se revisan consistencia entre ambos documentos, rutas reales, Markdown, whitespace y git status. La raíz documental no es repositorio Git: git diff --check de originales no puede evaluar el diff de estos documentos; complementar con comprobación directa de espacios/fences y contenido normativo.

## 18. Decisiones todavía pendientes

D01–D15 del documento funcional identifica lo definido por el usuario y lo recomendado por aprobar: catálogo/importes y límites, aviso/margen inicial, política de cancelación/ausencia, desempate any, UX del botón y caducidad, retrospectiva/corrección/retención, convención temporal de reportes y recordatorio condicionado. No reabrir como opcionales los requisitos ya fijados: IA real, walk-ins, cobros y estadísticas pertenecen a V1.0; acceso restringido profesional queda después.

Aprobar esta especificación no equivale a autorización implícita para configurar proveedores, usar credenciales o tocar una instalación con datos reales. La implementación comenzará solo tras instrucciones posteriores. Esta etapa modifica exclusivamente `ESPECIFICACION_FUNCIONAL.md` y `ARQUITECTURA_BARBERIA.md`, sin código, migraciones, Docker ni base de datos.
