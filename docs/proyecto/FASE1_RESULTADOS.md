# Fase 1 — Profesionales y Servicios: resultados

**25 de octubre de 2026 · America/Asuncion. Estado: Fase 1 completada y comprobada localmente.** Sin commits, push o publicación. No se inició Fase 2. Esto no constituye la entrega comercial V1.0: reservas multibarbero, WhatsApp/IA y gestión del negocio siguen en sus fases futuras.

Raíz de desarrollo: `C:\Proyectos\Barberia_crm_dev`. Código modificado únicamente en `vocero-barberia`, rama `feature/barberia-catalogo`. Evidencia de ejecución y capturas en `evidencias-fase1`. No se utilizaron los proyectos originales como entorno de desarrollo.

## 1. Funcionalidades implementadas

- Barberos: crear, listar, editar nombre, activar/desactivar y gestionar servicios asignados; sin cuentas, correo, contraseña ni datos financieros por profesional.
- Servicios: nombre, descripción opcional, precio entero PYG, duración 5–600 min, clasificación obligatoria de corte, gratuidad explícita, activación/desactivación y profesionales habilitados.
- Asignación muchos a muchos administrable desde ambas pantallas; quitar/reponer utiliza baja lógica y mantiene una única fila por relación.
- Persistencia PostgreSQL, validación de servidor, aislamiento de organización, permisos owner/admin y versiones para detectar ediciones incompatibles.
- Pantallas dentro de Configuración, reutilizando controles, tokens, navegación y temas existentes. Estados de carga, vacío, error, guardado, validación y falta de permisos.

Las reservas originales no consultan todavía este catálogo. No se añadió selección de barbero al calendario, horarios propios ni disponibilidad por servicio. Esas funciones no forman parte de Fase 1.

## 2. Archivos nuevos en el repositorio

Rutas respecto de `C:\Proyectos\Barberia_crm_dev\vocero-barberia`:

- `drizzle/0026_barberia_catalogo.sql`
- `drizzle/meta/0026_snapshot.json`
- `scripts/e2e-barberia-catalogo.mjs`
- `scripts/e2e-barberia-ui.mjs`
- `scripts/test-barberia-db.ts`
- `specs/063-barberia-catalogo/plan.md`
- `specs/063-barberia-catalogo/spec.md`
- `specs/063-barberia-catalogo/tasks.md`
- `src/app/(app)/settings/barberos/page.tsx`
- `src/app/(app)/settings/servicios/page.tsx`
- `src/app/api/barberia/v1/professionals/[id]/route.ts`
- `src/app/api/barberia/v1/professionals/route.ts`
- `src/app/api/barberia/v1/services/[id]/route.ts`
- `src/app/api/barberia/v1/services/route.ts`
- `src/components/settings/catalogo-client.tsx`
- `src/lib/barberia-catalogo.ts`
- `src/server/barberia/catalogo.ts`
- `src/server/barberia/http.ts`
- `tests/unit/barberia-catalogo.test.ts`

Se declaró el carril completo de especificación antes de implementar por introducir modelo de datos; spec/plan/tasks están en `specs/063-barberia-catalogo/`.

## 3. Archivos modificados

- `.env.example`
- `drizzle/meta/_journal.json`
- `src/app/(app)/settings/layout.tsx`
- `src/components/settings/settings-nav.tsx`
- `src/lib/db/ids.ts`
- `src/lib/db/schema.ts`
- `src/lib/nav.ts`

El journal recibió solo la entrada nueva 0026. No se modificaron SQL ni snapshots históricos. No cambiaron package.json, lockfile, Dockerfile, LICENSE, contratos bot, autenticación original ni el modelo booking.

Fuera de Git, exclusivamente en la raíz de desarrollo: `docker-compose.dev.yml` habilita el catálogo; `.gitignore` excluye el nuevo archivo de acceso; `acceso-desarrollo.json` guarda la cuenta ficticia protegida; este informe y `evidencias-fase1/` contienen resultados. No se modificó la documentación original de OneDrive ni las copias de referencia de etapa 3.1.

## 4. Migración y destino demostrado

Nueva migración: `drizzle/0026_barberia_catalogo.sql`, snapshot 0026 y entrada de journal. Generada con drizzle-kit de las dependencias originales y revisada antes de ejecutar. Se adelantaron los dos índices únicos compuestos al agregado de FKs que dependen de ellos; no se tocó una migración histórica para resolver el orden.

Destino exclusivo: proyecto Compose `barberia-dev`, contenedor `barberia-dev-postgres-1`, base `barberia_dev`, usuario local `barberia_dev`, PostgreSQL 16 y volumen nuevo `barberia-dev_pg_data`. Antes del arranque se comprobó ausencia de contenedores/volúmenes del proyecto y puertos libres. Tras iniciar solamente PostgreSQL se consultó `current_database()` y el número de tablas públicas: **barberia_dev, 0**. No había datos de valor ni se apuntó a etapa 2.

Se aplicaron las 26 migraciones originales y la nueva 0026: **27 migraciones registradas**. El arranque posterior de la app utilizó el migrador original y no duplicó la aplicación. Nunca se ejecutó SQL/migración contra los originales. Nea no arrancó ni ejecutó sus migraciones.

## 5. Tablas y relaciones

| Tabla | Campos / garantías implementadas |
|---|---|
| professional | ID, organization_id, name, active, version, created_at/updated_at UTC. Nombre no vacío normalizado, versión positiva, nombre único por organización sin distinguir mayúsculas. |
| service | ID/org, nombre/descripción, precio, PYG, duración, margen posterior, counts_as_haircut, is_complimentary, active, versión y timestamps UTC. Checks en BD y validación de entrada. |
| professional_service | PK (org,professional_id,service_id); active y timestamps; FKs compuestas a profesional y servicio de la misma organización; índice inverso por servicio. Sin duplicados ni borrado físico por quitar asignación. |

Decisiones menores documentadas antes de implementar: precio `numeric` sin escala fija con CHECK de entero/rango 0..99999999999999, para rechazar SQL fraccionario en lugar de redondearlo silenciosamente como numeric(14,0). La API usa strings enteros exactos; la UI presenta guaraníes sin centavos. Cero exige is_complimentary=true, tanto en API como en BD. No hay valor cero ficticio por defecto.

Duración 5–600 min; margen 0–120 min en modelo/API, con 0 al crear desde la interfaz y preservación al editar. No se agregó una configuración de horarios/márgenes operativos en la web: no es necesaria en esta fase. No existe tabla de categorías; basta counts_as_haircut requerido.

Los nombres únicos evitan duplicados confusos en el pequeño catálogo; homónimos se distinguen en el nombre visible. No hay dependencia de cuentas de acceso de barberos. No se creó tabla de políticas de agenda ni ninguna entidad de fases posteriores.

## 6. APIs disponibles

Solo con `BARBERIA_CATALOGO=on`:

| Ruta | Métodos y resultado |
|---|---|
| /api/barberia/v1/professionals | GET catálogo tenant-scoped; POST crear profesional, HTTP 201 |
| /api/barberia/v1/professionals/{id} | PATCH formulario con expectedVersion, HTTP 200 |
| /api/barberia/v1/services | GET catálogo tenant-scoped; POST crear servicio, HTTP 201 |
| /api/barberia/v1/services/{id} | PATCH formulario con expectedVersion, HTTP 200 |

GET devuelve professionals/services/assignments, para que ambos formularios dispongan de sus opciones reales. Las mutaciones devuelven ID guardado y catálogo actualizado. PATCH utiliza formulario completo y versión; no hay DELETE físico, endpoints bot ni endpoints futuros. Precio/moneda/estado no pueden alterarse fuera del esquema permitido; la moneda es PYG del servidor.

401 sin sesión, 403 sin rol owner/admin u Origin de navegador no permitido, 404 ID fuera de alcance/no existente, 409 nombre duplicado/versión obsoleta, 422 entrada o asignación inválidas. Error anidado `{error:{code,message}}`. La bandera apagada responde 404 antes de autenticar.

## 7. Frontend y navegación

- `http://127.0.0.1:3400/settings/barberos`
- `http://127.0.0.1:3400/settings/servicios`

En Configuración → Negocio se añaden Barberos y Servicios, visibles para owner/admin con la bandera habilitada. Las otras pantallas originales no se rediseñaron ni eliminaron. Los registros se leen/guardan mediante APIs reales; no se muestran datos simulados en lugar de persistencia.

Formularios inline: nombre y asignaciones para barbero; nombre, descripción, precio/gratuidad, duración, corte Sí/No y asignaciones para servicio. Estado activo editable. La clasificación no viene elegida al crear. Al guardar se deshabilitan controles; conflicto conserva el formulario y explica que debe revisar la versión actual. Se actualiza el catálogo al volver al foco o con Actualizar.

UI verificada en navegador interactivo del entorno nuevo: crear barbero, crear servicio con asignación, editar precio/duración, desactivar/reactivar servicio, añadir segundo barbero, desactivar/renombrar/reactivar profesional, asignar varios servicios a varios profesionales y recargar. Esos son registros de prueba reales en PostgreSQL, claramente rotulados como prueba.

## 8. Validaciones y concurrencia

- canConfigure existente permite owner/admin; sesión genérica no basta. Restricción en páginas y APIs; sin permisos nuevos para barberos.
- Zod strict: nombres 1–120, descripción hasta 500, precio string de dígitos, duración y margen enteros acotados, clasificación/gratuidad booleanas, IDs acotados y no repetidos. Rechazo de campos reservados y relaciones inexistentes/ajenas.
- PK, índices únicos, FKs compuestas y CHECKs respaldan reglas en PostgreSQL, sin depender del formulario.
- Una transacción corta bloquea la fila organization existente para serializar escrituras del catálogo de ese negocio, verifica expectedVersion y guarda entidad/asignaciones conjuntamente. No hay HTTP dentro de la transacción ni tabla de locks futura.
- Un cambio de asignación incrementa también la versión de las contrapartes afectadas. Así un formulario abierto desde Servicios no puede pisar una relación cambiada desde Barberos, o viceversa.
- La desactivación conserva filas y relaciones. No hay cuentas de profesionales, borrado de historia ni modificación de reservas.

## 9. Pruebas ejecutadas: resultados exactos

| Comprobación | Resultado observado |
|---|---|
| TypeScript, tsc --noEmit | Aprobado después de corregir errores de tipado del módulo; también aprobado por build Next |
| ESLint existente | Aprobado sobre la copia en runner Linux; no se cambiaron dependencias/reglas para aprobar |
| Next.js build / Dockerfile original | Aprobado; rutas y páginas nuevas incluidas en la imagen propia |
| Suite Vitest completa final | **1.410 aprobadas, 123 archivos**, con --maxWorkers=2 --minWorkers=1; 201,76 s |
| Nuevos tests unitarios | **21**, incluidos en los 1.410; validación, roles, bandera, sesión, Origin y JSON inválido |
| Integración PostgreSQL real | **18 comprobaciones aprobadas**, scripts/test-barberia-db.ts |
| Integración HTTP real | **21 comprobaciones aprobadas**, scripts/e2e-barberia-catalogo.mjs |
| Navegador Playwright/Chromium real | **7 comprobaciones aprobadas**, scripts/e2e-barberia-ui.mjs |
| Navegador interactivo | Flujo real descrito en sección 7, capturado en catalogo-escritorio.png |
| Revisión mecánica de UI | Detector de las tres superficies nuevas: [] (sin hallazgos) |
| Lint explícito del script UI | ESLint --no-ignore aprobado; inicialmente el lint estándar lo omitía por su patrón original scripts/** |
| Persistencia tras reinicio propio | Comparación exacta de catálogo/versiones/asignaciones y contador de migraciones, más login/GET posterior 200 |
| git diff --check | Aprobado, sin cambios en migraciones históricas |

Las 18 PG cubren alta/relación, aislamiento, FK cruzada, relación duplicada, rollback de una asignación inválida, edición de ID ajeno, precio fraccionario/negativo/cero implícito, duración, moneda, nombre vacío, cortesía explícita, baja lógica, quitar/reponer sin duplicar, carrera de versiones, invalidación desde la contraparte y alta duplicada concurrente. Los fixtures se crean con UUID por ejecución y se eliminan solo en la base/IDs de prueba autorizados, sin borrar ninguna base.

Las 21 HTTP cubren listados, anónimo, creación/asignación, duplicado, validaciones, Origin, inexistentes, activación, versiones, carrera y edición desde ambos lados, member sin permisos y admin real en sesión. Crean/retiran solo sus fixtures; no modifican la cuenta propietaria.

Las 7 de navegador verificaron login, escritorio 1440×900, móvil 390×844 con validación de precio, edición de precio/duración, foco/Tab y alta con asignación, recarga persistente y tablet 768×1024. Se comprobó ausencia de overflow horizontal del documento y se inspeccionaron capturas reales. Chromium se instaló únicamente en el runner temporal, usando Playwright ya declarado en el lockfile; no se instaló navegador ni dependencia nueva en Windows/proyecto. Un proxy TCP de prueba, efímero y loopback dentro del runner, conserva la URL local de la app para validar su flujo de origen; no es un servicio de producción ni otro backend.

## 10. Comprobaciones no realizadas y límites

No se probaron dispositivos físicos iOS/Android, navegadores distintos de Chromium, carga de producción, auditoría completa de accesibilidad ni despliegue público. Sí se ejecutaron los tamaños y acciones de navegador de sección 9. No se volvió a ejecutar la suite Nea porque ni su código ni su contenedor cambiaron.

No se probaron horarios individuales, exclusión de reservas, pagos, estadísticas ni flujos WhatsApp/IA porque no se implementaron. No hay pendiente crítica del alcance Fase 1; estas exclusiones no se presentan como pruebas aprobadas.

El arnés UI utiliza los dos servicios de prueba creados durante el recorrido interactivo; no es un seed comercial ni un test que invente datos en la pantalla. Ejecutarlo requiere ese entorno/fixture de desarrollo. No ejecutarlo contra producción. No se publicaron repositorios GitHub; siguen aplazados por decisión del propietario.

## 11. Incidencias y resolución

1. Primer typecheck: errores de narrowing de DTO y retorno de defaults Zod, además de llamada al wrapper sin argumentos. Se corrigió el código de Fase 1; no se rebajó strict ni se tocaron dependencias.
2. Orden DDL de generación Drizzle: las FKs compuestas requerían antes los índices únicos de destino; se corrigió solo 0026 y se probó en PostgreSQL real.
3. Un bundle temporal de integración en el runner fue alcanzado por ESLint: se retiró el artefacto temporal, sin excluir código del módulo para ocultar errores.
4. Primera regresión paralela, simultánea al build: 1.409 aprobadas y un timeout de 5 s en un test original de secreto Zernio. Se repitió toda la suite con dos workers, manteniendo tests y timeout: 1.410/1.410 aprobadas. No se afirma un defecto de Zernio corregido.
5. Descarga de fuentes originales de Google durante next build tuvo reintentos; terminó compilando correctamente sin cambiar el diseño ni dependencias.
6. La primera apertura del navegador precedió al arranque de la app; se repitió una vez disponible. Después el flujo interactivo fue satisfactorio.
7. La tarea fue interrumpida antes de guardar el script responsive. Al retomar se comprobó Chromium instalado, se creó/ejecutó el script y se completaron pruebas/reinicio/informe.
8. El guardado directo de captura desde la sesión de navegador a C:\Proyectos no tenía permisos. Se conservó en el área de artefactos y se copió al desarrollo mediante el canal de archivos autorizado. No se usaron capturas inventadas.

## 12. Docker y estado final

Proyecto `barberia-dev`: app y postgres saludables, web publicada únicamente en 127.0.0.1:3400, PostgreSQL sin puerto host. Volúmenes propios `barberia-dev_pg_data` y `barberia-dev_app_data`; redes `barberia-dev_default` interna y `barberia-dev_local_access`. No comparten base, montajes ni secretos con etapa 2.

Nea de desarrollo no se inició: 8400 sigue reservado como puerto previsto, no endpoint funcionando de esta fase. No se habilitó WhatsApp o IA real. El runner de pruebas fue detenido y el generador temporal retirado al terminar, sin tocar los servicios app/postgres ni volúmenes.

Se utilizó la imagen propia `barberia-dev/vocero:base-380ce97`, construida desde la copia con cambios de Fase 1. El nombre/versionado y SOURCE_COMMIT conservan la referencia de la base; **no existe un commit nuevo de Fase 1**. El diff sin commit y las pruebas son la evidencia del módulo; no interpretar el SHA base mostrado por la app como un commit que contenga estos cambios pendientes de revisión.

Los tres contenedores originales de etapa 2 conservaron IDs y StartedAt observados al comienzo de esta fase (25/10/2026 21:12:36–37 UTC), y continúan saludables. No se detuvieron/reconstruyeron/reiniciaron ni se consultaron sus tablas. La instalación original no fue el entorno de pruebas.

## 13. Acceso local y comandos seguros

Abrir `http://127.0.0.1:3400/settings/barberos` o `http://127.0.0.1:3400/settings/servicios`. Si solicita login, usar la cuenta ficticia guardada en **`C:\Proyectos\Barberia_crm_dev\acceso-desarrollo.json`**. No se reproduce su contraseña en este informe. Archivo fuera de Git, ignorado en la raíz y con ACL restringida; no son credenciales de etapa 2.

Para iniciar/detener únicamente este desarrollo, desde PowerShell:

```powershell
Set-Location "C:\Proyectos\Barberia_crm_dev"
# Arrancar la app ya construida y su dependencia postgres; no arranca Nea.
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml up -d --no-build app
# Consultar estado propio.
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml ps
# Detener solo app y postgres propios, conservando sus volúmenes.
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml stop app postgres
```

Si se cambia código en una próxima tarea autorizada, reconstruir solo la app de este proyecto con el mismo Compose y `build app`, y recrearla con `up -d --no-build app`. No usar down -v, limpiezas globales ni el Compose de OneDrive.

## 14. Persistencia y evidencia conservada

Tras el recorrido de UI quedaron **3 barberos, 2 servicios y 5 asignaciones**, todos de prueba. El servicio Corte tiene PYG 55.000/35 min y cuenta como corte; Barba PYG 35.000/25 min no cuenta como corte. Se detuvo únicamente app nueva, se reinició postgres nuevo y se volvió a iniciar app. El catálogo completo antes/después, incluidos IDs/versiones/timestamps, es idéntico; sigue habiendo 27 migraciones.

SHA-256 común de `persistencia-antes.json` y `persistencia-despues.json`:

`49A1CE95197E9B47E2F9D6325271A430109B4855C2F179A474B0E469D6264E1F`

En `C:\Proyectos\Barberia_crm_dev\evidencias-fase1`:

- `unitarios.log`: ejecución final 1.410/1.410; comprobado sin secretos locales.
- `catalogo-escritorio.png`: captura del navegador interactivo.
- `playwright-escritorio.png`, `catalogo-movil.png`, `formulario-movil.png`, `catalogo-tablet.png`: capturas de los tamaños probados.
- `persistencia-antes.json`, `persistencia-despues.json`: comparación completa de datos ficticios.
- `smoke-despues-reinicio.json`: login 200, catálogo 200, conteos 3/2/5.

## 15. Git y preservación de originales

Vocero Barbería permanece en `feature/barberia-catalogo`; main/HEAD siguen en la base `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`, con cambios de trabajo listados en secciones 2–3 sin commit ni staging. Árbol modificado es esperado para revisión, no se afirma limpio.

`nea-barberia` permanece limpio en main, commit `249d05a78bc114fcef16e8ad8160abda362782ec`. Ambos originales de OneDrive están limpios en main y en sus commits iniciales; remotos e historia no cambiaron. Licencia original de la copia conservada. No hubo ramas adicionales, GitHub, push a origin/upstream ni commits automáticos.

## 16. Funciones pendientes por alcance

No se implementaron horarios del establecimiento/profesional, descansos recurrentes, disponibilidad por barbero, booking v2, bloqueos por recurso, consentimiento de WhatsApp, recordatorios, walk-ins, cobros o estadísticas. La agenda original existente conserva su lógica global y limitaciones ya documentadas; este trabajo no las presenta como corregidas.

Margen posterior se almacena/preserva, pero su configuración operativa de agenda queda para la fase correspondiente. Cuentas individuales de barberos/recepción siguen fuera de V1.0 inicial. GitHub sigue aplazado y no bloqueó el desarrollo local.

## 17. Recomendación para Fase 2, sin iniciarla

Revisar y aprobar valores temporales, aplicar America/Asuncion de forma consistente en los nuevos horarios, implementar horario general/propio e intersección, descansos/excepciones y motor de consulta por servicio/profesional. Diseñar/verificar la exclusión de intervalos por profesional y los límites comunes antes de habilitar nuevas reservas. Reutilizar el catálogo probado y sus IDs/versiones; no alterar condiciones históricas futuras a partir de cambios del catálogo.

Continuar solo tras instrucciones del usuario. La Fase 1 está terminada; la V1.0 comercial sigue requiriendo las fases restantes y la validación real WhatsApp+IA.
