# Fase 3 — Agenda multibarbero y reservas manuales

**26 de octubre de 2026 · America/Asuncion. Implementada, probada e instalada en el desarrollo local; lista para revisión.** No se inició Fase 4. No hay integración nueva con Nea/WhatsApp/IA, cobros, estadísticas, mostrador, inventario o recordatorios.

Raíz: `C:\Proyectos\Barberia_crm_dev`. Código: `vocero-barberia`. Evidencia de ejecución: `evidencias-fase3`. Rutas de código de este informe relativas al repositorio principal. Se conservaron los documentos aprobados de Etapa 3.1 y los informes históricos anteriores.

## 1. Preparación, estado Git y decisiones

Se contrastaron AGENTS.md, constitución, ESPECIFICACION_FUNCIONAL.md, ARQUITECTURA_BARBERIA.md, FASE1_RESULTADOS.md, FASE2_RESULTADOS.md y PREPARACION_REPOSITORIOS.md con Git, código, Docker y PostgreSQL reales. Los 28 archivos pendientes correspondían a Fase 2; no se encontraron cambios desconocidos ni valores secretos locales en ellos. Antes del commit aprobaron typecheck y **60 tests fundamentales** de catálogo/horarios/API.

Commit **local de Fase 2**, autorizado expresamente por esta tarea:

`2d644abcd0f2943221ae01afad368fb810365715` — `feat(barberia): implementar horarios y disponibilidad`.

Se agregaron explícitamente los 28 archivos revisados, sin git add indiscriminado. Después se creó y dejó activa **feature/barberia-reservas**. HEAD sigue en ese commit. **Fase 3 permanece sin staging ni commit**. main conserva `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`; upstream conserva push deshabilitado. No hubo push, creación remota, tags o trabajo en GitHub.

Decisiones previas a la implementación: `specs/065-barberia-reservas/{spec,plan,tasks}.md`.

- Se adopta el desempate recomendado: menor cantidad de sesiones activas del día y luego ID estable, siempre dentro de los candidatos autorizados todavía disponibles.
- Ofertas manuales de diez minutos, no holds; token opaco, hash en BD y vínculo a organización/actor/propósito/términos/versiones/candidatos.
- Se conserva el lock común de organization de Fase 2. Es más conservador que los locks granulares del diseño: serializa escrituras breves del negocio y evita mezclar órdenes de locks. No hay llamadas de red dentro de la transacción. GiST sigue siendo la garantía final.
- Ausencia tras fin estimado + tolerancia inicialmente 10 minutos, ahora configurable en Horarios. Clientes anteriores que omitan ese campo no lo resetean.

## 2. Funciones implementadas y pantalla

URL principal: **http://127.0.0.1:3400/bookings**.

La página existente de Citas presenta la agenda Barbería cuando la política está en transition/barber. En legacy conserva la interfaz original. Se reutilizan marco, temas, controles, utilidades de fechas y SSE; no hay otra aplicación frontend ni rediseño de marca.

- Vista diaria con agendas simultáneas agrupadas por profesional, incluso inactivos identificados para conservar consulta histórica.
- Vista semanal por días, filtro por profesional, fecha, Hoy y anterior/siguiente. La selección permanece en la URL al recargar.
- Turnos con hora, cliente, servicio, profesional, duración, estado y origen manual; bloqueos claramente identificados, sin depender del color.
- Un panel de detalle para condiciones acordadas, asistencia, acciones e historial.
- Formulario único para crear o mover, con selección/búsqueda/alta de cliente, servicio, profesional o Cualquiera, fecha, consulta real, selección de opción y resumen antes de confirmar.
- Cancelación con resumen; motivo obligatorio si ya pasó el comienzo. Retirada grupal de bloqueos con confirmación y conservación del historial.
- Asistencia independiente, ausencia con política temporal y finalización básica mediante horas reales declaradas explícitamente; no se rellenan automáticamente con la agenda.
- Conflictos conservan datos del formulario y devuelven opciones actualizadas cuando corresponde. Un fallo de consulta nunca se presenta como disponibilidad vacía exitosa.
- Una respuesta perdida conserva la petición y su operación en memoria; el botón Reintentar operación envía exactamente la misma clave/cuerpo. La prueba de navegador abortó una respuesta después del commit y verificó una sola reserva/evento.
- Sincronización por booking.updated después del commit, con refetch al reconectar y volver al foco. No se cambió el contrato SSE.

Evidencia: `src/components/bookings/agenda-barberia-client.tsx`, `src/app/(app)/bookings/page.tsx`, `src/components/use-events.ts` reutilizado y arneses de navegador.

## 3. Crear, confirmar y Cualquiera disponible

La consulta y la confirmación utilizan **el motor de Fase 2**, no otro cálculo de horarios. Se extrajo su lectura transaccional compartida para poder ejecutarla bajo el lock de escritura. Reprogramar entrega al mismo motor los términos históricos y excluye únicamente la propia reserva.

Al seleccionar una opción, el servidor vuelve a calcularla y guarda una oferta. El navegador no puede enviar precio, duración, margen, estado, organización o profesional definitivo arbitrarios al crear: el contrato estricto solo acepta cliente, token de oferta y clave de operación. El resumen proviene del backend.

Confirmar, bajo transacción:

1. Verificar owner/admin y bloquear el negocio.
2. Consultar recibo idempotente antes de volver a validar caducidad/versiones. Misma clave y mismo cuerpo: referencias al resultado original y estado vigente; otro cuerpo: 409.
3. Exigir modo barber y contexto transaccional V2; comprobar cliente del negocio y oferta del mismo actor/propósito, vigente y sin consumir.
4. Verificar revisión de configuración/servicio, versiones de candidatos, estados activos, relaciones, jornada/intersección, descansos, excepciones, ocupación, antelación, horizonte, duración y margen.
5. Elegir un profesional concreto entre los candidatos aceptados aún válidos. Cualquiera aplica menor carga de sesiones agendadas/realizadas del día y luego ID estable; no cambia hora ni servicio.
6. Insertar booking con snapshots completos, evento, consumo de oferta y recibo en el mismo commit; GiST rechaza cualquier solape incompatible.
7. Emitir invalidación SSE después del commit. Solo entonces responder éxito.

El reloj de elegibilidad se toma **después de adquirir el lock**; una oferta que caduca mientras espera es rechazada. Los reintentos por 40001/40P01 son acotados. SQLSTATE 23P01 se traduce a horario ocupado solo para la exclusión identificada; FKs y fallos de infraestructura se distinguen. Las alternativas se consultan después del rollback.

Evidencia: `src/server/barberia/reservas.ts`, `horarios.ts`, `disponibilidad.ts`, `reservas-http.ts`, `src/lib/barberia-reservas.ts`.

## 4. Reprogramación y condiciones históricas

Actualiza la misma fila. Conserva ID, cliente/servicio, precio, moneda, duración, margen y clasificación históricos. Registra fechas y profesionales anterior/nuevo en evento. La oferta se vincula al booking/version y exige expectedVersion al confirmar.

La disponibilidad se calcula usando duración/margen históricos, no el catálogo actual. Un movimiento fallido no cancela primero ni deja cambios parciales. No permite mover estados terminales o cambiar servicio mediante este flujo. Registros con términos históricos desconocidos requieren revisión; no se completan con datos inventados.

Se reprodujo el contraejemplo original: reserva de 60 minutos, catálogo reducido a 30 y cita que cruza el destino. Se rechazó el movimiento de 60 y la reserva anterior quedó íntegra. También se ocupó un destino después de ofertarlo y se comprobó rollback completo.

Evidencia: `preparar`, `aceptar` y `moverReserva` en `src/server/barberia/reservas.ts`; scripts PG/HTTP.

## 5. Estados, asistencia y resultado básico

| Acción | Regla y resultado |
|---|---|
| Crear | agendada, solo tras commit, con servicio/profesional concretos y snapshots. |
| Confirmar asistencia | Marca fecha/actor y una nueva versión; sigue agendada, sin liberar ni duplicar ocupación. |
| Reprogramar | Solo agendada; misma reserva y condiciones, nuevo intervalo/profesional validado. |
| Cancelar | cancelada, cancelled_at, autor/motivo/evento; libera intervalo y conserva fila. Repetir no duplica eventos. |
| Registrar ausencia | no_show solo después de ends_at_utc + tolerancia configurable; registra instante, no una prestación realizada. |
| Finalizar básica | realizada con inicio/fin reales explícitos, fin > inicio, inicio >= comienzo reservado y fin <= reloj del servidor; registra fecha de carga. |

Finalización mantiene el fin estimado original y ocupa hasta **max(fin estimado, fin real) + margen**. Una terminación temprana no reduce retrospectivamente la capacidad reservada. Si el fin real cruza otra cita/bloque, la actualización se revierte y el dueño debe resolver el conflicto sin falsear horas. No hay finalización automática al pasar la hora, reactivación libre de terminales ni flujo de cobro.

Las acciones temporales se ofrecen según el estado/tiempo de la vista y se revalidan siempre en el servidor; Actualizar agenda o reabrir el detalle refresca su disponibilidad. El flujo avanzado de atención en curso, ampliaciones, incidencias/correcciones y mostrador sigue pendiente de Fase 4. No se presenta el comando básico como ese módulo completo.

Evidencia: `accionReserva` en `src/server/barberia/reservas.ts`, checks de booking en `src/lib/db/schema.ts` y pruebas PG/HTTP.

## 6. Bloqueos y conflictos

Un grupo identifica intervalo UTC, destino selected/all, motivo, estado, actor y versión. Cada profesional tiene un hijo **booking kind=block**, compartiendo exactamente GiST y capacidad con las reservas. No existe otra tabla independiente de ocupación.

- Uno, varios o todos los profesionales; intervalos positivos de hasta 31 días, en minutos completos, también fuera de jornada.
- Si cruza reservas/bloques activos, 409 con referencias/horas de conflictos y rollback de todo el grupo. No cancela ni mueve clientes automáticamente.
- Retirar grupo cancela lógicamente todos sus hijos y crea eventos; no borra ocupaciones/historia. Repetir es estable.
- Un cierre general incluye profesionales existentes y se materializa al dar de alta/activar profesionales nuevos, bajo el mismo lock de catálogo; sus invalidaciones se publican después del commit.
- La validación de cambios de horarios protege **sesiones confirmadas**, sin exigir que los bloqueos estén dentro de la jornada. Esta distinción evita que un bloqueo nocturno impida guardar una configuración válida.

Evidencia: `src/server/barberia/bloqueos.ts`, `catalogo.ts`, `horarios.ts`, modelo y pruebas reales.

## 7. Modelo, migración e integridad

**Única migración nueva: `drizzle/0028_barberia_reservas.sql`**, snapshot 0028 y una entrada en journal. Generada con Drizzle y revisada: índices únicos compuestos antes de FKs dependientes, más SQL especializado de guardas e historial. No se modificaron migraciones/snapshots históricos ni la exclusión GiST de 0027.

| Componente | Cambio |
|---|---|
| booking | Grupo, canal de creación, asistencia, tiempos reales/carga, cancelación y ausencia. Único org/id y grupo/profesional. Checks de resultado y ocupación ampliada por fin real; bloques pueden durar hasta 31 días. |
| contact / booking FK | Único org/id y FK compuesta tenant. La referencia a cliente pasa de CASCADE a RESTRICT: borrar un cliente no borra su historia. La ruta de eliminación de conversación responde 409 comprensible cuando esa historia impide eliminar el contacto. |
| barber_agenda_policy | no_show_grace_minutes inicial 10, acotado y editable. La actualización que lo omite conserva el valor anterior. |
| barber_block_group | Grupo administrativo con hijos en booking, versión y retiro lógico. |
| barber_slot_offer | Token hash único, actor/propósito, servicio/booking/versiones, condiciones, instante, expiración y consumo. |
| barber_offer_professional | Candidatos y sus versiones, PK/FKs compuestas. |
| barber_agenda_operation | Recibo por organización/actor/tipo/clave, hash canónico de petición y referencias al resultado. No expira automáticamente. |
| barber_booking_event | Versión/acción/actor/rol/fecha/motivo y antes/después; único por booking/version y trigger que rechaza UPDATE/DELETE del historial. |

Booking sigue siendo la única atención/ocupación. No se añadieron tablas de pagos, walk-ins, intenciones IA o recordatorios. El error controlado se extrajo a `src/lib/barberia-error.ts` y se reexporta para mantener compatibilidad y evitar ciclos de módulos.

El trigger de modo conserva las defensas 0027 y exige contexto local de comando para escribir ocupaciones **nativas V2**. También impide cambiar ordinariamente origen/canal/source y cliente/servicio de una reserva nativa. Así los escritores antiguos no pueden alterar las reservas nativas de esta fase aun si se retira la bandera del módulo. La marca es interna/transaccional, nunca un campo aceptado del navegador.

Las garantías se aplican a través de APIs/servicios y restricciones PostgreSQL. No se afirma protección frente a un superusuario que altere deliberadamente triggers/permisos por SQL. Tampoco se implementó un procedimiento de importación o retorno a legacy: no basta apagar la bandera para convertir o revertir datos.

## 8. Dónde se migró y datos preservados

Proyecto/servicios operados: **barberia-dev**, PostgreSQL 16 propio, usuario/base de desarrollo independientes de Etapa 2. Volúmenes confirmados `barberia-dev_pg_data` y `barberia-dev_app_data`.

- `barberia_fase3_test`: base descartable del primer prototipo de integración, conservada separadamente; no es el destino de la validación definitiva ni de la aplicación.
- `barberia_fase3_test_final`: migración definitiva desde cero, **29 migraciones**; 38 pruebas de reservas y 25 de horarios. Inserts inválidos, concurrencia y modificaciones de fixtures se ejecutaron allí, no en la base del dueño.
- `barberia_fase3_http_test`: base descartable de la copia QA, **29 migraciones**, usada para HTTP/Chromium con datos rotulados QA/prueba.
- `barberia_dev`: antes de migrar se confirmó 0027 aplicada, **28 migraciones, modo transition y 0 bookings**. Se detuvo solo la app propia, se tomó snapshot actual y se aplicó 0028. Comparación posterior preservó profesionales, servicios, relaciones, jornadas, excepciones, contactos y reservas, agregando solamente la tolerancia nueva a política.

Después se instaló la misma imagen probada y el propietario local autenticado activó la agenda por `/activation`. La API volvió a comprobar revisión, ausencia de cualquier fila legacy y configuración válida. Resultado: **barber, revisión 37**, sin convertir ni generar reservas.

El negocio conserva **4 profesionales, 3 servicios y 11 relaciones**; tiene **0 reservas**. Los datos/horarios editados por el propietario entre fases se respetaron, no se restauró una configuración anterior. Evidencias: inmediatamente-antes-migracion.json, despues-migracion.json, smoke-desarrollo.json.

## 9. APIs administrativas

Prefijo `/api/barberia/v1`, Better Auth, organización de sesión y **solo owner/admin**; bandera BARBERIA_CATALOGO=on y AGENDA=on en el entorno local. Zod estricto, chequeo de Origin en escrituras y errores anidados. Bandera apagada: nuevas superficies 404 antes de autenticar.

| Ruta | Métodos / efecto |
|---|---|
| /bookings | GET rango local from/to y profesional opcional; POST confirmar oferta para cliente, HTTP 201. |
| /bookings/{id} | GET detalle, historial y grupo cuando corresponde. |
| /bookings/{id}/history | GET historial. |
| /bookings/{id}/reschedule | POST oferta ligada a booking/versión + operación; HTTP 200. |
| /bookings/{id}/cancel | POST versión, operación y motivo cuando corresponda. |
| /bookings/{id}/attendance | POST marca separada de asistencia. |
| /bookings/{id}/complete | POST versión/operación/inicio y fin reales/motivo; comando básico. |
| /bookings/{id}/no-show | POST ausencia sometida a política temporal. |
| /blocks | POST grupo selected/all, profesionales, intervalo/motivo/operación; HTTP 201. |
| /blocks/{id}/remove | POST versión del grupo/operación/motivo. |
| /availability | GET de Fase 2 conservado; POST de consulta con propósito de creación o booking/version para condiciones históricas. |
| /offers | POST selecciona un comienzo real y devuelve oferta/resumen, HTTP 201. |
| /clients | GET búsqueda acotada; POST alta manual en contact con nombre y teléfono opcional, HTTP 201. |
| /activation | POST revisión esperada; activación protegida sin legado. |

Listado de agenda: uno a siete días completos, orden estable; si excede 3.000 registros se rechaza pidiendo acotar, no se presenta truncamiento como completo. Clientes: hasta 50 con indicador de truncamiento y búsqueda; no se fusionan por teléfono. El contacto manual usa identidad local opaca, no una identidad WhatsApp inventada o verificada automáticamente.

401 anónimo; 403 permisos/Origin; 404 referencia no encontrada o fuera de alcance; 409 conflicto, revisión, oferta, idempotencia o transición; 422 validación/política temporal; errores de infraestructura controlados según causa. El cliente no edita columnas libremente ni dispone de DELETE de reservas/historial.

Evidencia: `src/server/barberia/reservas-http.ts`, `reservas-queries.ts`, rutas nuevas y `src/lib/barberia-reservas.ts`.

## 10. Compatibilidad legacy y límites

Se auditaron las escrituras antiguas protegidas en Fase 2, GET de reservas y la referencia a contactos. En modo Barbería, la lectura global antigua devuelve 409 y sus comandos no crean/mueven/cancelan reservas nativas por el motor global. Nuevas escrituras siempre incluyen agenda_version=2 y profesional real; GiST protege org/profesional/intervalo semiabierto con margen.

En legacy se conserva la interfaz y el motor original donde corresponde. La activación rechaza organizaciones con filas V1, incluso históricas: se requiere un procedimiento de transición revisado. No se borran filas ni se asignan profesionales/servicios ficticios. Un ensayo con legado previo conservó su ocupación y rechazó activación.

No se cambió Nea, firma de despacho, herramientas WhatsApp o contratos nuevos de bot. La automatización actual de Nea no es un adaptador de estas APIs; su integración corresponde a otra fase. No habilitarla como si ya entendiera la agenda multibarbero.

## 11. Pruebas ejecutadas y resultados exactos

| Prueba | Resultado final |
|---|---|
| Verificación antes del commit Fase 2 | Typecheck y 60 tests fundamentales aprobados. |
| Typecheck Fase 3 | Aprobado, también por Next build. |
| ESLint | Aprobado sin warnings finales; arneses revisados explícitamente con --no-ignore. |
| Vitest completo definitivo | **1.481 tests, 127 archivos, todos aprobados**, 126,33 s, maxWorkers=2/minWorkers=1. |
| Tests unitarios nuevos | **32**, incluidos arriba: contratos estrictos, campos prohibidos, tiempo, rangos, hash y APIs/roles/Origin/201. |
| PostgreSQL reservas | **38 comprobaciones aprobadas**, postgres.json. |
| Regresión PostgreSQL horarios | **25 comprobaciones aprobadas**, regresion-horarios-postgres.json. |
| HTTP sobre imagen definitiva QA | **24 comprobaciones aprobadas**, http.json. |
| Chromium sobre imagen definitiva QA | **12 comprobaciones aprobadas**, navegador.json; escritorio 1440×900, móvil 390×844 y tablet 768×1024. |
| Chromium en desarrollo real después del reinicio | Login, agenda visible, Nueva reserva habilitada y sin overflow; smoke-navegador-desarrollo.json. |
| Detector mecánico de interfaces | [] sin hallazgos. |
| Docker/Next build | Build inicial y definitivo aprobados; logs conservados. |
| Persistencia | Snapshots exactos dev y QA iguales después de reiniciar PostgreSQL/app propios. |
| Git/aislamiento | diff --check aprobado, staging vacío, main/originales/Nea conservados, upstream protegido. |

Regresión original en su entorno legacy con bandera Barbería apagada; los tests del módulo activan explícitamente su bandera. En modo encendido real se probaron DB/HTTP/Chromium. No se afirma que los mocks legacy originales representen una instalación Barbería sin adaptar sus fixtures.

Las 38 PG incluyen: alta segura, permisos, jornada/descanso/horizonte/antelación, snapshots y cambios de catálogo, doble profesional simultáneo, carreras de comienzos iguales y cruzados, idempotencia secuencial/concurrente, oferta del actor/consumo/caducidad/revisión, Cualquiera y desempate, movimiento íntegro/histórico/ocupación posterior a oferta, versiones, asistencia/cancelación/liberación, grupo atómico/conflictos/retiro/alta bajo cierre general, inactivos/asignaciones/márgenes/excepciones, ausencia, finalización real y demora conflictiva, historia append-only y cliente conservado, escritor indebido rechazado, SSE después de commit y caducidad después de esperar lock.

Los tres contraejemplos de Etapa 2 se reprodujeron: **bloqueo cruzado, duración histórica al mover y horizonte manual**. Se rechazaron correctamente sin modificar las reservas anteriores.

HTTP valida permisos y sesiones reales, 201/200, referencias, campos arbitrarios, consultas/detalle/historia, snapshots, movimiento, versiones, asistencia/tiempo, cancelación repetida, carreras, grupo atómico, legado, Origin y miembro/admin.

Chromium recorrió creación real, cliente nuevo, revisión, conflicto concurrente manteniendo los campos, **respuesta perdida tras commit y reintento sin duplicados**, consulta/historia/asistencia, reprogramación entre barberos, vista semanal/filtro/fechas, cancelación con resumen, bloqueos/retiro, recarga, responsive y actualización SSE en otra pestaña. No hubo excepciones JavaScript no controladas en el recorrido.

## 12. Incidencias y pruebas no ejecutadas

- Lint inicial detectó dos imports sin uso y un dependency warning de foco; corregidos sin deshabilitar reglas.
- Se revisó el orden de índices/FKs del SQL generado y se evitó un ciclo de módulos al compartir el error de dominio. La migración nueva se probó desde cero antes del desarrollo persistente.
- El primer arnés HTTP terminó con 401 al renovar innecesariamente la cookie del miembro promovido. Se conservó su sesión válida y se verificó el cambio de rol consultado de BD; **no se modificó la autenticación ni se desactivaron límites**. La ejecución final de 24 pruebas aprobó.
- Una repetición completa omitió apagar la bandera heredada del runner: **36 fallos y 1.445 aprobadas**, en cuatro suites con mocks legacy sin política Barbería. Log conservado como unitarios-bandera-heredada.log. Se repitió con la configuración que representan esos fixtures: **1.481/1.481 aprobadas**; módulo encendido validado además por pruebas reales. No se borraron tests para obtener verde.
- La guarda de horarios Fase 2 incluía bloqueos como si fueran citas que debían caber en jornada. Se corrigió para sesiones; el fixture PG anterior llamado “cita” era un bloque y pasó a ser una sesión real de prueba, conservando sus asserts de protección. Las 25 comprobaciones de horarios y el caso nuevo de bloqueo fuera de jornada aprobaron.
- Se ajustaron reloj después del lock, alternativas cuando una opción cambia y recuperación de un fallo de lectura posterior a un commit ya confirmado. Las pruebas definitivas usan la imagen posterior a estos ajustes.
- Las descargas de fuentes originales tuvieron reintentos durante build; ambos builds terminaron sin cambiar fuentes, dependencias o Dockerfile.

**No ejecutado:** dispositivos físicos, Safari/Firefox, carga masiva/HA, despliegue público y auditoría exhaustiva de accesibilidad. No se ejecutó la suite Nea, pues no cambió su código. Los éxitos de finalización/ausencia temporal se verificaron con PostgreSQL y reloj inyectado; HTTP verificó rechazo de tiempos futuros/anticipados, y el navegador recorrió las operaciones cotidianas listadas. No se declara una prueba de navegador de servicios físicos ya realizados ni un flujo de mostrador/cobro que aún no existe.

Los recibos recuperan la misma operación cuando se reenvía su clave/cuerpo. El frontend conserva un intento pendiente en memoria para el reintento explícito; no se añadió una cola offline ni recuperación entre dispositivos. Una opción no retiene capacidad. El bus SSE es el in-process existente, con refetch de recuperación; no un sistema de notificaciones durables distribuido.

## 13. Persistencia, Docker y estado final

Proyecto `barberia-dev`: app y PostgreSQL saludables; **127.0.0.1:3400→3000**, PostgreSQL sin puerto host. Volúmenes propios conservados. Nea de desarrollo no arrancó; 8400 continúa siendo puerto previsto. No se operaron los proyectos originales ni sus bases/volúmenes.

Imagen final, observada tanto en QA como en la app instalada:

`sha256:1016fa0258e6e988c8884839e998da0786f0157fdde23a03d6058669123b13c9`

La etiqueta local histórica sigue `barberia-dev/vocero:base-380ce97` y el paquete 2.5.0; **no identifican un commit de Fase 3**. Build con SOURCE_COMMIT vacío, health sin SHA base falsamente atribuido a cambios pendientes. No hubo release ni actualización de dependencias/lockfile/Dockerfile. La evidencia de esta entrega es el diff sin commit, la imagen y las pruebas.

QA fue una copia temporal de la misma app en 127.0.0.1:3500, con otra base y contexto de navegador aislado. No es un microservicio nuevo del producto. Al cerrar se detienen **barberia-dev-qa y barberia-dev-checks**; la app de 3400 y PostgreSQL quedan disponibles. Las bases descartables se conservan separadas para revisión, sin apuntar la aplicación a ellas.

Tras detener app/QA propios, reiniciar solo PostgreSQL propio y volver a arrancar:

- Snapshot del negocio real de desarrollo idéntico antes/después, SHA-256:
  `BAECEF3BE1CD99CBEBD5A4CAD450BE5554818B575AA50D87DA3263705B0B39E7`.
- Snapshot QA de **37 bookings, 5 grupos, 34 ofertas, 49 recibos y 68 eventos**, idéntico antes/después, SHA-256:
  `652F0DB3186EA2E1102185FE44BAD58B2AE76133EE810DF7FE302D4E0B56A74C`.
- Ambas bases tienen 29 migraciones. Login y agenda del desarrollo real aprobaron después del reinicio.
- El negocio sigue con 4 profesionales, 3 servicios, 11 relaciones, 0 reservas y política barber/revisión 37. No se cargaron reservas ficticias allí. Las cifras QA no se presentan como agenda del dueño.

Evidencia: persistencia-dev-antes.json/despues.json, persistencia-qa-antes.json/despues.json, smoke-desarrollo.json, smoke-navegador-desarrollo.json y capturas. Los snapshots pueden revisarse localmente; no se agregan al repositorio del código.

Comprobación manual de persistencia, desde la raíz de desarrollo, sin borrar volúmenes:

```powershell
Set-Location 'C:\Proyectos\Barberia_crm_dev'
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml stop app
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml restart postgres
docker compose --project-name barberia-dev --env-file .env -f docker-compose.dev.yml up -d --no-build --wait app
```

No usar down -v ni Compose de los originales. Credenciales existentes en `acceso-desarrollo.json`, fuera de Git; no se reproducen en este informe ni se crearon credenciales originales/externas nuevas.

## 14. Archivos creados

- `drizzle/0028_barberia_reservas.sql`
- `drizzle/meta/0028_snapshot.json`
- `scripts/e2e-barberia-reservas-ui.mjs`
- `scripts/e2e-barberia-reservas.mjs`
- `scripts/test-barberia-reservas-db.ts`
- `specs/065-barberia-reservas/plan.md`
- `specs/065-barberia-reservas/spec.md`
- `specs/065-barberia-reservas/tasks.md`
- `src/app/api/barberia/v1/activation/route.ts`
- `src/app/api/barberia/v1/blocks/[id]/remove/route.ts`
- `src/app/api/barberia/v1/blocks/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/attendance/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/cancel/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/complete/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/history/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/no-show/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/reschedule/route.ts`
- `src/app/api/barberia/v1/bookings/[id]/route.ts`
- `src/app/api/barberia/v1/bookings/route.ts`
- `src/app/api/barberia/v1/clients/route.ts`
- `src/app/api/barberia/v1/offers/route.ts`
- `src/components/bookings/agenda-barberia-client.tsx`
- `src/lib/barberia-error.ts`
- `src/lib/barberia-reservas.ts`
- `src/server/barberia/bloqueos.ts`
- `src/server/barberia/reservas-http.ts`
- `src/server/barberia/reservas-queries.ts`
- `src/server/barberia/reservas.ts`
- `tests/unit/barberia-reservas-api.test.ts`
- `tests/unit/barberia-reservas.test.ts`

## 15. Archivos modificados respecto de Fase 2

- `drizzle/meta/_journal.json`
- `scripts/test-barberia-horarios-db.ts`
- `src/app/(app)/bookings/page.tsx`
- `src/app/api/barberia/v1/availability/route.ts`
- `src/app/api/bookings/route.ts`
- `src/app/api/conversations/[id]/route.ts`
- `src/components/settings/horarios-client.tsx`
- `src/lib/barberia-horarios.ts`
- `src/lib/db/ids.ts`
- `src/lib/db/schema.ts`
- `src/server/barberia/catalogo.ts`
- `src/server/barberia/disponibilidad.ts`
- `src/server/barberia/horarios.ts`

Fuera del repositorio: este informe y `evidencias-fase3/`. No se reescribieron los informes históricos, .env, Docker Compose, los originales o Nea.

## 16. Prueba manual del dueño

1. Abrir **http://127.0.0.1:3400/bookings** e iniciar sesión con la cuenta local existente.
2. Nueva reserva → buscar/elegir cliente o Registrar cliente → servicio → barbero o Cualquiera → fecha abierta dentro del horizonte → Consultar horarios.
3. Elegir opción, revisar precio/duración/candidatos del servidor y Confirmar reserva. El detalle se muestra tras el commit.
4. Desde el detalle: confirmar asistencia; reprogramar a otra fecha/profesional; cancelar revisando el resumen. Historial muestra las acciones confirmadas y sus condiciones anteriores/nuevas.
5. Bloquear horario permite uno/varios/todos; si hay conflicto no modifica el grupo. Retirar bloqueo conserva historia.
6. Usar Diaria/Semanal, filtros, fechas y Actualizar agenda; recargar para comprobar persistencia.
7. Para una atención ya ocurrida, registrar las horas reales; ausencia solamente después del fin+tolerancia. Los controles futuros están deshabilitados y el servidor vuelve a comprobarlos.

Otros accesos: `http://127.0.0.1:3400/settings/barberos`, `/settings/servicios` y `/settings/horarios`. La agenda parte vacía porque se respetaron los datos reales de desarrollo, no porque use un calendario simulado.

## 17. Originales y Nea

- Vocero original OneDrive: main `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`, árbol limpio.
- Nea original OneDrive: main `249d05a78bc114fcef16e8ad8160abda362782ec`, limpio.
- Nea de desarrollo: main mismo SHA, limpio, sin cambios ni pruebas ejecutadas contra su servicio.
- Los tres contenedores de Etapa 2 conservaron IDs, StartedAt y salud respecto del inicio de esta fase. Evidencias originales-antes.txt/despues.txt. No hubo comandos sobre sus bases o volúmenes.
- GitHub sigue pospuesto; ningún push a origin/upstream ni repositorios remotos nuevos.

## 18. Pendientes de Fase 4 y etapas posteriores

- Mostrador/walk-ins, inicio/ampliación/corrección de atenciones y resolución avanzada de incidencias, sobre la misma booking e historial. No crear otra fuente de ocupación.
- Cobros básicos y sus correcciones/auditoría, sin confundir precio acordado con dinero cobrado.
- Estadísticas operativas con las bases temporales y snapshots aprobados.
- Adaptación visual posterior desde Figma, conservando backend/APIs/motor.
- Integración Nea/WhatsApp/IA, permisos/contratos/ofertas conversacionales y validación real en sus etapas; siguen siendo necesarios antes de V1.0 comercial.
- Transición de instalaciones legacy reales y cualquier retorno de modo requieren procedimiento específico y revisión, no asociaciones ficticias ni borrado de datos.

**Detención:** Fase 3 lista para revisión local, sin commit ni push de esta fase. No se comienza Fase 4.