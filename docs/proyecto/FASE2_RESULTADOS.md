# Fase 2 — Barberos, horarios y disponibilidad: resultados

**25 de octubre de 2026 · America/Asuncion. Fase 2 implementada y validada localmente, lista para revisión.** No se inició Fase 3. No hay creación de reservas V2 desde web/bot, IA, WhatsApp real, pagos o estadísticas nuevos.

Raíz: `C:\Proyectos\Barberia_crm_dev`. Código: `vocero-barberia`. Evidencias: `evidencias-fase2`. Las referencias de código siguientes son relativas a ese repositorio.

## 1. Verificación inicial y Git

Se leyeron AGENTS.md, constitución, ESPECIFICACION_FUNCIONAL.md, ARQUITECTURA_BARBERIA.md, FASE1_RESULTADOS.md y PREPARACION_REPOSITORIOS.md. Se contrastaron los 26 archivos de Fase 1 con Git y el código, el estado de Docker y la base real. Typecheck, lint y los 21 tests del catálogo volvieron a aprobar antes del commit. Escaneo contra valores secretos locales: sin coincidencias; no se agregó .env, acceso local, logs ni datos del entorno.

Commit **LOCAL de Fase 1**, expresamente autorizado por Fase 2:

`d5606a71b3291b2fd9a4540c302206be18c4cd97` — `feat(barberia): implementar profesionales y servicios`.

Se agregaron explícitamente los 26 archivos revisados, sin git add indiscriminado. Después se creó `feature/barberia-horarios`, única rama nueva de esta fase. Rama activa: **feature/barberia-horarios**. HEAD sigue en ese commit de Fase 1. **Fase 2 queda sin staging ni commit**, para revisión. main conserva `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`. No hubo push, fetch remoto, repositorios GitHub nuevos ni cambios de upstream; su push URL sigue `disabled://upstream-push-prohibido`.

El estado real inicial del catálogo era **4 profesionales, 3 servicios y 11 relaciones**, distinto de 3/2/5 al cierre documentado de Fase 1. Se preservó el estado encontrado, incluidos los registros incorporados posteriormente; no se restauraron cifras antiguas ni se sobrescribió ese trabajo.

## 2. Mejoras de Barberos y Servicios

- Activar/desactivar desde cada fila; texto de estado y acción explícita. Desactivar pide confirmación y explica que no admitirá nuevas reservas, conservando citas existentes.
- Bloqueo de doble acción, controles deshabilitados durante guardado, éxito/error y protección de versiones. Reutiliza exactamente el PATCH de profesionales de Fase 1 y su transacción; no hay segundo mecanismo de estado ni cancelación automática.
- Cantidad de servicios activos habilitados y listado de relaciones en la fila.
- Seleccionar/deseleccionar todos los servicios **activos existentes** en el editor. Conserva relaciones de inactivos y permite selección individual. No habilita automáticamente servicios futuros ni duplica relaciones.
- Campo de margen posterior por servicio, reutilizando buffer_after_minutes existente y su validación 0–120. No duplica duración o precio por barbero.

Evidencia: `src/components/settings/catalogo-client.tsx`, `src/lib/barberia-horarios.ts`, `src/server/barberia/catalogo.ts` (reutilizado sin modificación), `tests/unit/barberia-horarios.test.ts` y arneses HTTP/navegador.

## 3. Modelo de horarios y persistencia

Nueva política `barber_agenda_policy`: organización, modo legacy/transition/barber, zona America/Asuncion, paso, antelación, horizonte y revisión positiva. Valores iniciales persistidos: **15 min, 0 min, 30 días**. Precio/duración/margen provienen del servicio, no de políticas globales; margen de servicios nuevos parte de 0.

`professional.hours_mode`: inherit/custom. Heredar usa el horario del local. Custom vacío significa cerrado; no herencia implícita. Una semana admite hasta ocho tramos por día, ordenados, no superpuestos y dentro de 0–1440 minutos. No admite un tramo que cruce medianoche; 24:00 es solo extremo final. Descansos son huecos entre tramos. Tramos contiguos se unen en el cálculo para no inventar descansos.

`schedule_weekly_interval`: org, ámbito shop/professional, profesional cuando corresponde, día 0=domingo a 6=sábado, inicio y fin locales. FKs compuestas y check de ámbito/propietario/extremos; índice de lectura por organización/ámbito/profesional/día.

`schedule_day_override`: ámbito, fecha ISO local, modo closed/replace, tramos JSON validados, motivo interno opcional hasta 300 caracteres. Unicidad por local/fecha o profesional/fecha, FKs tenant-scoped y checks SQL básicos de forma. Una excepción reemplaza solo ese día; closed exige vacío y replace al menos un tramo. Puede editarse o retirarse. La validación completa de tramos se realiza en servidor; no se atribuye al CHECK JSON una validación que no realiza.

Todas las mutaciones toman lock de organization y exigen expectedRevision. Antes de confirmar config se comprueba que las citas V2 futuras agendadas continúen dentro de las jornadas resultantes; si no, 409 con rollback. No se cancela ni borra una cita para hacer caber un horario. Catálogo ya usa el mismo lock. El futuro comando de reserva debe mantenerlo.

Las organizaciones nuevas reciben política persistente al abrir configuración, bajo ese lock: transition únicamente si no hay filas booking; de lo contrario legacy. Sin horario guardado no se inventan horas de apertura.

Evidencia: `src/lib/db/schema.ts`, `src/lib/barberia-horarios.ts`, `src/server/barberia/horarios.ts` y `drizzle/0027_barberia_horarios.sql`.

## 4. Motor de disponibilidad

`src/server/barberia/disponibilidad.ts` es el cálculo compartido con reloj explícito. `src/server/barberia/horarios.ts` lee PostgreSQL en una transacción repeatable read de solo lectura: política, catálogo, relaciones, jornadas, excepciones y ocupaciones del mismo snapshot.

Para cada día: excepción local o semana local; excepción individual o semana propia/herencia; intersección de ambos; grilla local de paso configurable independiente de duración; filtro por antelación y horizonte; resta de citas/bloques reales ocupantes. El servicio completo **más margen** debe caber. La consulta SQL usa solapamiento real: inicio < fin del rango y occupied_until > inicio del rango, incluyendo ocupaciones que comenzaron antes.

Solo servicios activos, profesionales activos y relaciones habilitadas. Cualquiera disponible agrupa el mismo comienzo y devuelve todos los profesionales elegibles ordenados por ID; profesional específico limita el resultado a ese recurso. No asigna definitivamente, retiene capacidad ni confirma reservas. El desempate y la revalidación al confirmar corresponden a Fase 3.

Cada opción contiene fecha, inicio/fin UTC, ocupado hasta, horas locales, servicio/nombre, duración, margen, precio entero exacto, PYG, candidatos y zona. Se conserva timestamp PostgreSQL sin zona **con significado UTC** y tsrange, siguiendo el invariante original; la zona local se usa solo al expandir/mostrar jornadas.

Consultas de **uno a siete días completos inclusivos**, dentro del horizonte. Se devuelve from/to, límites UTC semiabiertos, complete=true, truncated=false y maxDays=7; no hay paginación ni truncamiento silencioso dentro del rango aceptado. Rango inválido, parcial o fuera del horizonte: 422. Fallo: error, nunca options=[] presentado como éxito. Organización legacy: 409 hasta transición revisada. Para períodos mayores el consumidor debe solicitar rangos sucesivos y conservar el alcance de cada respuesta.

Evidencia: esos módulos, `tests/unit/barberia-horarios.test.ts`, `tests/unit/barberia-horarios-api.test.ts`, arneses PG/HTTP.

## 5. Migración nueva y protección PostgreSQL

**Única migración nueva: 0027_barberia_horarios.sql**, con snapshot 0027 y entrada nueva de journal. Generada desde Drizzle con las dependencias existentes, revisada y completada con SQL especializado para extensión, exclusión y trigger. No se modificaron SQL/snapshots previos ni se eliminó/recreó el catálogo.

Booking sigue siendo la única tabla de ocupaciones. Se prepararon agenda_version, profesional/servicio, snapshots comerciales y de nombres, margen, fin, ocupado hasta, versión y origen. FKs compuestas a profesional y servicio; checks condicionales V2 para versiones, tipos/estados, extremos finitos, duración/margen y snapshots de sesión nativa/bloque. No representa todavía el modelo completo de finalización, historia, ofertas o cobros de V1.0.

PostgreSQL 16 ofrecía btree_gist 1.7 y la extensión se instaló correctamente. Exclusión `booking_v2_no_overlap`:

`(organization_id =, professional_id =, tsrange(scheduled_at, occupied_until_utc, '[)') &&)`

Aplica a V2 reales en estados agendada/realizada, tanto sesiones como bloqueos. Rechaza solapes aunque los inicios difieran o lleguen concurrentemente; permite profesionales distintos simultáneos y extremos contiguos con margen cero. No depende de un SELECT previo. PK/FKs/CHECKs impiden usar profesional nulo, inexistente o de otra organización para eludirla.

Antes de alterar el índice antiguo se comprobó definición exacta, **0 filas booking y 0 filas calendar_settings**. Vocero no tenía columna mode en calendar_settings; el modo nuevo reside en la política de barbería. El índice global solo protegía comienzos idénticos para todo el negocio. Se conservó su nombre y garantía para **agenda_version=1**, mediante reconstrucción dentro de la transacción de migración; V2 utiliza GiST. No se borraron registros.

Migración: organizaciones sin ninguna fila booking pasan a **transition**, con escritores V2 web/bot todavía ausentes. Organizaciones con cualquier fila histórica quedan **legacy**, sin activación automática. Trigger serializado por organización impide nuevas escrituras legacy en transition/barber, V2 en legacy y cambiar ordinariamente versión/org/is_test de una fila existente. No se ofrece una operación de conversión legacy en esta fase.

Se protegieron también todos los comandos de escritura antiguos y las dos superficies de disponibilidad global: conservan comportamiento legacy donde corresponde y rechazan la capacidad multibarbero en preparación. No generan ofertas globales que puedan confundirse con capacidad V2. No se habilitó POST público de reservas V2.

Evidencia: `drizzle/0027_barberia_horarios.sql`, `src/lib/db/schema.ts`, `src/server/agenda/service.ts`, `src/server/barberia/legacy.ts`, rutas antiguas de availability y `scripts/test-barberia-horarios-db.ts`.

## 6. Dónde se ejecutó

1. **barberia_fase2_test**, nueva base descartable dentro de `barberia-dev-postgres-1`: cadena completa de 28 migraciones y tests de restricciones, inserts inválidos, concurrencia y conflictos. No contiene datos del propietario.
2. **barberia_fase2_legacy_test**, otra base nueva descartable: primeras 27 migraciones, ocupación legacy ficticia, después 0027. Conservó ID/inicio/duración/notas y agenda_version=1, modo legacy y 28 migraciones. Evidencia `migracion-legacy.json`.
3. **barberia_dev**, solo tras aprobar en descartable, detener la app propia y confirmar nuevamente 0 bookings: 0027 aplicada una vez; quedan **28 migraciones**. Comparación antes/después preservó catálogo completo y agregó solamente hours_mode=inherit a profesionales. Evidencias `catalogo-antes-migracion.json` y `catalogo-despues-migracion.json`.

Las dos bases descartables se conservan identificadas para revisión; no forman parte de la base de la app. Nunca se ejecutaron inserts deliberadamente inválidos en barberia_dev ni SQL contra bases originales. No se usó down -v, eliminación de datos originales o limpieza global.

## 7. APIs de Fase 2

Todas tras BARBERIA_CATALOGO=on, Better Auth, organización de sesión y owner/admin. Bandera apagada: 404 antes de auth. Lecturas también restringidas en esta fase. Sin CORS público nuevo.

| Ruta | Métodos | Contrato |
|---|---|---|
| /api/barberia/v1/schedules | GET, PUT | Horarios/política/profesionales/excepciones; PUT semana completa, professionalId null o ID, hoursMode, expectedRevision; política solo para local. |
| /api/barberia/v1/exceptions | GET, PUT, DELETE | GET configuración/excepciones; PUT por fecha/ámbito con modo/tramos/motivo/revisión; DELETE retira esa excepción con revisión. |
| /api/barberia/v1/availability | GET | serviceId, from, to y professionalId opcional; solo consulta. |
| /api/barberia/v1/professionals/{id} | PATCH existente | Estado directo y asignaciones: mismo formulario completo/versiones de Fase 1. |

401 anónimo, 403 rol/Origin, 404 referencia fuera de alcance, 409 revisión/conflicto/legacy y 422 validación. Errores anidados `{error:{code,message}}`. Excepciones ajenas no pueden ampliar jornada local. No hay endpoints para Nea ni escritores V2 nuevos. No se cambió el sobre de despacho ni la autenticación bot.

Evidencia: `src/server/barberia/horarios-http.ts`, nuevas rutas `src/app/api/barberia/v1/`, backend de horarios y HTTP de catálogo existente.

## 8. Pantallas y prueba manual

- **http://127.0.0.1:3400/settings/barberos** — estado directo y editor con selección masiva.
- **http://127.0.0.1:3400/settings/servicios** — margen posterior además del catálogo existente.
- **http://127.0.0.1:3400/settings/horarios** — semana general, reglas, selector de barbero, herencia/custom, excepciones y consulta de solo lectura.

Reutiliza navegación, controles y tokens existentes, sin rediseño de marca. Interfaces provisionales dentro de Configuración; no otra app frontend/backend. No hay botón para confirmar reserva.

Usar la cuenta ficticia guardada fuera de Git en `C:\Proyectos\Barberia_crm_dev\acceso-desarrollo.json`. No se reproducen credenciales. Primero elegir servicio activo, una fecha abierta dentro de 30 días y profesional o Cualquiera. En la configuración de prueba quedó domingo cerrado: consultar ese día correctamente puede devolver cero opciones. Guardar configura realmente PostgreSQL; recargar comprueba lectura persistente.

Configuración **de prueba guardada durante validación**, editable desde la web: lunes–sábado 09:00–12:00 y 13:00–18:00; domingo cerrado; paso 15, antelación 0, horizonte 30. No son horarios automáticos codificados del negocio. Los profesionales encontrados conservan herencia. Los fixtures de interfaz y excepciones temporales se retiraron.

## 9. Pruebas ejecutadas: resultados exactos

| Comprobación | Resultado final |
|---|---|
| Baseline Fase 1 antes del commit | Typecheck, ESLint y 21 tests de catálogo aprobados |
| Typecheck Fase 2 | Aprobado; también validado por build de producción |
| ESLint | Aprobado sin warnings finales; arneses revisados explícitamente con --no-ignore |
| Vitest completo final | **1.449 tests, 125 archivos, todos aprobados**, 151,73 s, maxWorkers=2/minWorkers=1 |
| Tests nuevos de Fase 2 | **39**: 29 motor/validación/selección y 10 puerta API, incluidos en la suite anterior |
| PostgreSQL real descartable | **25 comprobaciones aprobadas**, evidencia postgres.json |
| Migración con legacy previo | Escenario adicional aprobado, evidencia migracion-legacy.json |
| HTTP real en imagen definitiva | **24 comprobaciones aprobadas**, evidencia http.json |
| Chromium real en imagen definitiva | **10 comprobaciones aprobadas**, evidencia navegador.json; escritorio 1440×900, móvil 390×844, tablet 768×1024 |
| Detector mecánico de interfaces | [] sin hallazgos |
| Docker/Next build | Dos builds aprobados; definitivo incluye unión de tramos contiguos y commit de build vacío |
| Persistencia tras reinicio propio | Snapshot completo idéntico + segunda prueba con horario individual/excepción no vacíos, ambos idénticos |
| Smoke después del último reinicio | Login, health, catálogo, horarios, disponibilidad completa: 200; disponibilidad global legacy: 409 |
| Integridad de Git/originales | diff --check correcto, main/originales/Nea conservados y upstream protegido |

La regresión completa corre con BARBERIA_CATALOGO apagada para fixtures legacy originales; los tests de Barbería encienden explícitamente su bandera. El modo encendido real fue probado con PostgreSQL/HTTP/Chromium. No se afirma que los mocks de todas las suites originales soporten el módulo encendido sin adaptar sus fixtures.

Unitarios: duraciones 15/30/45/60/90, paso independiente, margen, jornadas/descansos/contigüidad, herencia/custom vacío, excepciones de ambos ámbitos, candidatos específicos/cualquiera/inactivos, ocupaciones previas al rango, extremos, antelación/horizonte, precio/duración actualizados, zona paraguaya, rangos inválidos/parciales, fallo sin respuesta vacía, permisos, Origin y selección masiva que conserva inactivos.

PG: exclusión, inicios cruzados, contigüidad, profesionales simultáneos, sesión contra bloque, margen, FKs/NULL/estado inválido, gate de modo y real/prueba, índice legacy, carrera con un ganador, persistencia/versiones, ID ajeno, rollback ante horario/excepción incompatible y consulta con ocupaciones reales. Las ocupaciones de prueba permanecen únicamente en la base descartable.

HTTP: autenticación/permisos reales, guardado/recarga, validaciones/Origin/versiones/carrera, herencia/custom vacío/intersección, excepciones general/individual/editado/retirada, estados de profesional/servicio, precio/duración nuevos, rangos, cierre de superficies legacy y ausencia de nuevas reservas. Fixtures con UUID retirados; no se cambió el rol del propietario.

Navegador: login, desactivar con confirmación sin editor, reactivar/persistir, seleccionar/deseleccionar todos preservando inactivo, selección individual/guardado sin duplicados, semana propia, excepción, consulta vacía real/recuperación con candidatos/precio, recarga y tamaños sin desbordamiento horizontal. Capturas inspeccionadas y guardadas; no se atribuye esto a dispositivos físicos.

## 10. Incidencias y límites de pruebas

- Primeras validaciones detectaron incompatibilidad de opciones transaccionales Drizzle y tipado de tabla de casos; se corrigieron sin debilitar TS ni cambiar dependencias. Se corrigió una clave interna del caché y se añadió el caso de tramos contiguos antes del build definitivo.
- Primera regresión heredó BARBERIA_CATALOGO=on del runner: **23 fallos y 1.415 aprobadas**; tres suites legacy tenían mocks sin la tabla de políticas. No se borraron tests ni se disfrazó el fallo. Se ejecutó regresión en el entorno legacy que representan esos fixtures y se probaron las reglas nuevas con bandera explícita y entorno real. Resultado definitivo arriba.
- Primer intento de migración descartable construyó incorrectamente el URI de prueba al sustituir texto: no autenticó. Se corrigió con UriBuilder.Path, sin mostrar secretos; migración aprobada. Una ejecución del arnés salió desde un directorio Compose incorrecto y se corrigió antes de probar. No hubo migración errónea contra originales.
- Descargas de fuentes de Vocero tuvieron reintentos durante builds; ambos terminaron correctamente. No se cambiaron las fuentes, Dockerfile o dependencias para aprobar.
- Dos recorridos iniciales de navegador fallaron por selección exacta/límite de palabra en etiquetas de selects cuyo texto incluye opciones. Se inspeccionó el DOM real y se ajustó el arnés. En la confirmación final se leyó un campo antes de terminar el cambio de selección de React; se añadió lectura persistente por API y espera del valor real, no un sleep fijo. La ejecución definitiva de diez pruebas aprobó.
- Una invocación HTTP inmediatamente después de recrear la app recibió ECONNREFUSED antes del arranque. Se esperó el healthcheck y las 24 pruebas aprobaron.

**No ejecutado:** dispositivos físicos, Safari/Firefox, carga/concurrencia masiva de producción, auditoría exhaustiva de accesibilidad, despliegue público, suite Nea (sin cambios), WhatsApp/LLM reales y flujos de reserva V2 aún inexistentes. No se presenta como completo el módulo de reservas ni V1.0 comercial.

## 11. Docker, imagen y aislamiento

Proyecto único operado: **barberia-dev**. App y PostgreSQL saludables; 127.0.0.1:3400→3000; PostgreSQL sin puerto host. Volúmenes `barberia-dev_pg_data` y `barberia-dev_app_data`, redes propias default interna/local_access. Nea de desarrollo no arrancó; 8400 sigue siendo puerto previsto. No hay dependencia LLM nueva ni credenciales Meta originales.

Imagen final observada en contenedor:

`sha256:02b715e3881715f7a5c81751e96097335c4b2dad8121e14837838584b3cd0080`

Conserva etiqueta local histórica `barberia-dev/vocero:base-380ce97` y versión de paquete 2.5.0, pero su contenido es la copia con Fase 2. El build definitivo pasó **SOURCE_COMMIT vacío**; /api/health no anuncia el SHA original como si contuviera estos cambios sin commit. El SHA de imagen y el diff son la procedencia verificable de esta entrega. No hubo cambio de versión/release.

Se reutilizaron dependencias bloqueadas y capas Docker; no cambió package.json, lockfile, Dockerfile, instalación original o configuración Docker de Etapa 2. El runner temporal se detiene al cerrar, sin borrar volúmenes.

## 12. Persistencia y datos finales

Snapshot antes/después de reiniciar **solo app/postgres propios**, con política, semana general, catálogo completo, relaciones, excepciones y conteos: idéntico por SHA-256:

`242D10029B68241B65630E773E2332DF2446B508BD8E6E7979F5B98D2205099E`

Evidencia: `persistencia-antes.json`, `persistencia-despues.json`.

Prueba adicional con profesional temporal inactivo, custom no vacío y una excepción individual cerrada: comparación exacta antes/después de otro reinicio propio, SHA-256:

`C21F71ACF1C1F4ADA6105EB7221401EFE62E6166C2DD15CFEE0DF12A1307C132`

Evidencia: `persistencia-individual-antes.json`, `persistencia-individual-despues.json`. Se retiraron únicamente ese profesional/horario/excepción de fixture después de verificar; no quedó una ausencia ficticia aplicada al equipo real.

Estado persistente final: **4 profesionales, 3 servicios, 11 relaciones, 12 tramos generales, 0 excepciones, 0 reservas y 28 migraciones**; política transition, America/Asuncion, 15/0/30, revisión 34. Login/lecturas reales posteriores al reinicio aprobaron; el smoke consultó domingo cerrado y recibió correctamente cero opciones en rango completo.

Para comprobar manualmente, guardar una jornada/excepción propia, recargar, detener app propia, reiniciar postgres propio y volver a iniciar app con los comandos siguientes. No usar instalaciones originales ni down -v.

```powershell
Set-Location 'C:\Proyectos\Barberia_crm_dev'
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml stop app
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml restart postgres
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml up -d --no-build --wait app
# Solo si cambia código y se autoriza otra tarea; mientras esté sin commit:
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml build --build-arg SOURCE_COMMIT= app
```

## 13. Archivos nuevos

- `drizzle/0027_barberia_horarios.sql`
- `drizzle/meta/0027_snapshot.json`
- `scripts/e2e-barberia-horarios-ui.mjs`
- `scripts/e2e-barberia-horarios.mjs`
- `scripts/test-barberia-horarios-db.ts`
- `specs/064-barberia-horarios/plan.md`
- `specs/064-barberia-horarios/spec.md`
- `specs/064-barberia-horarios/tasks.md`
- `src/app/(app)/settings/horarios/page.tsx`
- `src/app/api/barberia/v1/availability/route.ts`
- `src/app/api/barberia/v1/exceptions/route.ts`
- `src/app/api/barberia/v1/schedules/route.ts`
- `src/components/settings/horarios-client.tsx`
- `src/lib/barberia-horarios.ts`
- `src/server/barberia/disponibilidad.ts`
- `src/server/barberia/horarios-http.ts`
- `src/server/barberia/horarios.ts`
- `src/server/barberia/legacy.ts`
- `tests/unit/barberia-horarios-api.test.ts`
- `tests/unit/barberia-horarios.test.ts`

## 14. Archivos modificados respecto del commit de Fase 1

- `drizzle/meta/_journal.json`
- `src/app/api/bot/availability/route.ts`
- `src/app/api/calendar/availability/route.ts`
- `src/components/settings/catalogo-client.tsx`
- `src/lib/db/ids.ts`
- `src/lib/db/schema.ts`
- `src/lib/nav.ts`
- `src/server/agenda/service.ts`

Fuera del repositorio: este informe y `evidencias-fase2/`. Specs/plan/tasks: `specs/064-barberia-horarios/`. No se creó memoria paralela ni se reescribieron los informes históricos de otras etapas.

## 15. Originales, Nea y GitHub

- Original Vocero, OneDrive: main `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`, limpio.
- Original Nea, OneDrive: main `249d05a78bc114fcef16e8ad8160abda362782ec`, limpio.
- Nea de desarrollo: main mismo SHA, limpio y sin cambios.
- Los tres contenedores originales conservaron IDs y StartedAt exactamente respecto del inicio de esta fase y siguen saludables. Evidencias originales-antes.txt/despues.txt. No se operaron sus bases o volúmenes.
- GitHub sigue pospuesto. No hubo creación remota, push o publicación de main/feature/tags.

## 16. Condiciones y trabajo pendiente para Fase 3

1. Implementar comando transaccional de reserva manual/oferta/confirmación con el mismo lock, reloj y motor; releer disponibilidad/precio/versión al confirmar y traducir conflicto GiST a respuesta útil. Elegir profesional definitivo de los candidatos deterministas. Ninguna opción actual es un hold.
2. Completar integridad de booking según el comando afectado: referencias tenant-scoped a cliente, política de conservación de contacto/historia (la FK legacy de contacto aún conserva su comportamiento original), auditoría, idempotencia, snapshots y cambios de estado. La preparación de intervalos no sustituye estas garantías ni el modelo futuro de atenciones/cobros.
3. Mantener las restricciones SQL especializadas al generar futuras migraciones. Verificar privilegios para instalar btree_gist y revisar migración/backup en otro despliegue. En organizaciones legacy se necesita inventario, asociación de profesionales/servicios y procedimiento de transición; no existe activador automático ni conversión web.
4. Diseñar/revisar reprogramación/cancelación sin cambiar condiciones históricas ni permitir eludir el lock desde rutas antiguas. Las nuevas operaciones deberán respetar conflictos al reducir horarios y preservar citas al desactivar.
5. Integrar interfaz de agenda manual únicamente en la siguiente fase autorizada. Diseño definitivo de Figma después, reutilizando backend/APIs actuales.
6. Nea, contratos de herramientas y WhatsApp/IA reales corresponden a sus etapas; no se modificaron ahora. Se requiere validación real antes de declarar V1.0 comercial. Pagos, estadísticas y gestión posterior tampoco se iniciaron.

**Detención:** entrega local lista para revisión. Fase 2 permanece sin commit y sin push; no se comienza Fase 3.