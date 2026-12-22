# Fase 4 — Gestión operativa de barbería
Estado: implementación y validación técnica completadas. Fecha: 28/10/2026, America/Asuncion. Revisión visual conjunta F3/F4 pendiente, sin bloquear este incremento.

## 1. Alcance y punto de recuperación
Fase 3 guardada localmente en d1e4d7ee8a84bcebe03cdf3dd72db3eb702bf87c, mensaje feat(barberia): implementar agenda y reservas multibarbero. Se verificaron sus 43 archivos y secretos locales; tipos y 92 pruebas del dominio pasaron antes de guardar. No implica aprobación visual. Trabajo F4 en feature/barberia-gestion; sin commit F4 ni push. Revisión visual conjunta F3/F4 pendiente por indicación del dueño.

## 2. Funciones y modelo de atenciones
Booking v2 único: entryKind scheduled/walk_in, timeBasis estimated/actual inmutables; cliente ocasional NULL. Inicio inmediato toma reloj preciso del servidor, ignora grilla/antelación, pero respeta jornada/habilitación/intervalos. Retrospectiva exige inicio/fin reales y declaración de precio/clasificación histórica; createdAt no se backdatea. Duración nominal y fin base se conservan; extendedUntilUtc representa ampliación auditada.
La misma finalización F3 admite pago opcional en transacción única. Una iniciada vencida hace no ofertable al barbero hasta finalizar/ampliar; también se revisa al consumir oferta anterior. GiST conserva citas futuras. Conflicto de ampliación/finalización deja incidencia y atención abierta. Corrección de realizada a cancelada/ausencia exige versión/motivo y ausencia de pago válido, sin reapertura libre ni borrar historia.
Fuentes: vocero-barberia/src/server/barberia/{reservas,atenciones,horarios,disponibilidad}.ts; src/lib/barberia-{reservas,gestion}.ts.

## 3. Modelo de cobros
service_payment: un único cobro lógico org/booking para toda su vida, estado valid/voided, importe PYG entero positivo exacto, medio cash/transfer/card, fecha efectiva y versión. payment_revision: append-only con actor, motivo, fecha de registro y antes/después. Corregir/anular/revalidar actualiza la misma fila. Cobro diferente del precio histórico exige ajuste motivado. Fecha efectiva desde fin real hasta ahora, dentro del límite retrospectivo. No hay pagos de cero: las cortesías explícitas no generan pago ficticio. No hay pasarela, banco, cuotas ni devolución externa.
Se usa numeric sin escala con CHECK de entero y límite 14 dígitos: evita redondeo silencioso que numeric(14,0) aplicaría al recibir fracciones.
Fuentes: src/server/barberia/cobros.ts, src/lib/db/schema.ts, drizzle/0029_barberia_gestion.sql.

## 4. APIs administrativas
Namespace /api/barberia/v1:
- POST /walk-ins.
- POST /bookings/{id}/start, /extend, /correct-outcome, /payment.
- POST /bookings/{id}/complete ampliado; no segundo finalizador.
- PATCH /payments/{id}; POST /payments/{id}/void; GET /payments/{id}/history.
- GET /summary?period=today|week|month&date=AAAA-MM-DD.
Revalidar un anulado se declara explícitamente en PATCH con revalidate=true. Claves idempotentes en cuerpo operationKey por compatibilidad F3; encabezado Idempotency-Key comprobado cuando se envía a rutas F4. No API de dinero para bot. Versión y tenant validados en servidor; owner/admin, bandera, sesión, Origin, Zod y tasa por actor/organización. SSE administrativo restringido en modo barbería. Invalidación de Agenda/Inicio usa booking.updated tras commit, incluyendo cobros, sin transmitir importes por el evento.
Fuentes: src/server/barberia/{gestion-http,reservas-http,cobros}.ts; src/app/api/events/route.ts.

## 5. Estadísticas e interfaz
Inicio es la raíz / y conserva AppShell, no otra aplicación/dashboard paralelo. Hoy, lunes–domingo, mes calendario, America/Asuncion, fin efectivo hasta ahora. Usa resolver temporal original de analytics y StatCard original; agregados SQL en snapshot REPEATABLE READ sin tablas de contadores.
Servicios/cortes por fin real, reservas scheduled por creación, canceladas por cancelación, ausencias por inicio programado e ingresos válidos por paidAt. Pendientes: realizadas del período sin pago válido a la consulta, excluyendo precio histórico cero. Reservas programadas se desglosan por estado y fecha prevista (incluidas futuras), separadas de recibidas; origen manual/WhatsApp usa el canal persistido. Desgloses por profesional y servicio separan agregados de pagos para evitar multiplicaciones. No usa lead ganado como ingreso. Excluye test/bloques/cancelaciones/ausencias de servicios/cortes. Corte+barba clasificado sí cuenta un servicio/un corte.
Agenda añade mostrador y gestión contextual en detalle; contactos existentes enlazan historial de atenciones. Formularios conservan datos ante errores, deshabilitan doble envío y reintentan la misma operación si la respuesta es incierta. Diseño de Vocero conservado; Figma posterior.
Fuentes: src/server/barberia/estadisticas.ts, src/components/bookings/{inicio-barberia,gestion-atencion,agenda-barberia-client}.tsx, src/app/page.tsx, src/app/(app)/contacts/[id]/page.tsx.

## 6. Migración y datos
Nueva 0029 generada con Drizzle existente y revisada. 0026/0027/0028 sin modificar. Reordenada creación de índice compuesto antes de FK. Mantiene booking_v2_no_overlap y añade checks/triggers de dinero, origen/base temporal e historial. Mismo PostgreSQL16 aislado, proyecto barberia-dev y volumen barberia-dev_pg_data; DB de negocio barberia_dev. Captura previa en evidencias-fase4/datos-desarrollo-antes.json: 4 profesionales, 3 servicios, 0 bookings, 29 migraciones. No borrar registros para probar.
Ensayos solo barberia_fase4_test y barberia_fase4_http_test; regresiones en barberia_fase3_test_final actualizado a 0029. Fixture WhatsApp de diseño es únicamente SQL descartable: no demuestra integración WhatsApp/IA real.

## 7. Pruebas verificadas hasta ahora
- Tipos y ESLint: aprobados.
- Unitarios completos: 1505/1505, 129 archivos. Los fixtures originales legacy requieren BARBERIA_CATALOGO vacío en runner; tests barbería habilitan bandera explícitamente. No se deshabilitan tests.
- Integración F4 PostgreSQL: 38 comprobaciones reales aprobadas.
- Regresión F3 PostgreSQL: 38/38.
- Regresión F2 PostgreSQL: 25/25.
- Fixture P6: viernes 3 servicios/2 cortes/Gs.30000; semana y octubre 4/3/Gs.75000; mover pago45000 a noviembre deja octubre30000; anular30000 deja octubre0 sin borrar 4 prestaciones.
- HTTP real: 12/12 y Chromium real: 10/10, repetidos y aprobados sobre la imagen final de entrega. Smoke posterior al reinicio sobre desarrollo real: 5/5, sin crear registros de negocio. Build final aprobado con Dockerfile original, tipos/lint y unitarios finales 1505/1505; persistencia exacta en ambas bases aprobada.
Evidencia en evidencias-fase4/*.log. Scripts reproducibles en vocero-barberia/scripts/{test-barberia-gestion-db.ts,e2e-barberia-gestion.mjs,e2e-barberia-gestion-ui.mjs}.

## 8. Errores encontrados y soluciones
Integración detectó falta de paréntesis en una condición OR de conflictos; se agrupó correctamente y se verificó aislamiento entre organizaciones. Los unitarios encontraron que refinar con BigInt sobre una cadena decimal inválida lanzaba excepción; se usa patrón seguro y ahora devuelve validación422. Se protegió el formulario contra remount por SSE y cierre tras error/respuesta perdida. Chromium detectó una carrera de UI: el recibo y pago eran únicos, pero un mutex impedía releer el detalle tras reintentar. El callback ahora relee el detalle directamente después de confirmar, y el ensayo real de respuesta perdida pasó. Se ajustaron selectores del guion para labels de select anidados; no se deshabilitaron aserciones. Un build falló por ETIMEDOUT de Google Fonts; se conserva log y se reintentó sin cambiar fuentes/dependencias. Primer build compiló, pero no se usará como validación final de correcciones posteriores.

## 9. Límites, pendientes y próxima fase
Recomendación provisional: retrospectiva de 31 días para prestaciones/pagos, configurable con BARBERIA_RETROSPECTIVE_DAYS (1–365, entorno del contenedor). No se editó .env/Compose; para cambiarla el operador debe pasar explícitamente la variable al contenedor. Aprobar D11/D14 y retención/anonimización antes de producción. Interfaces funcionales provisionales, revisión manual F3/F4 pendiente; no aprobación comercial V1.0.
Nea, WhatsApp/IA reales, recordatorios, nóminas, inventario, caja contable y pasarelas no implementados. Fase 5 no iniciada. Originales OneDrive y Etapa2 protegidos. GitHub continúa pendiente, sin push.

## 10. Estado final y URLs
Aplicación y PostgreSQL de desarrollo saludables. Imagen validada: sha256:947725316a7317162830044067008f06980f8c9c601ef99b6637f741a1fce519. Versión heredada 2.5.0, sin atribuir commit de origen al código no confirmado. Migraciones: 30 (incluye 0029). Negocio conserva 4 profesionales, 3 servicios y 11 asignaciones, configuración/política intactas, 0 bookings y 0 pagos; no se cargaron fixtures en barberia_dev. Nea desarrollo sigue main 249d05a78bc114fcef16e8ad8160abda362782ec limpio. Vocero desarrollo queda feature/barberia-gestion sobre d1e4d7ee8a84bcebe03cdf3dd72db3eb702bf87c, 44 archivos F4 sin commit ni staging. main sigue 380ce97eef2150e56ff2d0d3a92ef33883fdb9e4. Upstream conserva disabled://upstream-push-prohibido y protocolo deshabilitado. No hubo push ni cambio de originales.
Pruebas manuales previstas: http://127.0.0.1:3400/ y /bookings, /contacts, /settings/barberos, /settings/servicios, /settings/horarios. Nunca usar datos reales en QA.

## 11. Archivos creados y modificados
Rutas src/, drizzle/, scripts/ y tests/ anteriores son relativas a vocero-barberia. Además se crearon este informe y evidencias locales fuera de ambos repositorios.

### Nuevos (27)

- vocero-barberia/drizzle/0029_barberia_gestion.sql
- vocero-barberia/drizzle/meta/0029_snapshot.json
- vocero-barberia/scripts/e2e-barberia-gestion-ui.mjs
- vocero-barberia/scripts/e2e-barberia-gestion.mjs
- vocero-barberia/scripts/test-barberia-gestion-db.ts
- vocero-barberia/specs/066-barberia-gestion/plan.md
- vocero-barberia/specs/066-barberia-gestion/spec.md
- vocero-barberia/specs/066-barberia-gestion/tasks.md
- vocero-barberia/src/app/(app)/contacts/[id]/page.tsx
- vocero-barberia/src/app/api/barberia/v1/bookings/[id]/correct-outcome/route.ts
- vocero-barberia/src/app/api/barberia/v1/bookings/[id]/extend/route.ts
- vocero-barberia/src/app/api/barberia/v1/bookings/[id]/payment/route.ts
- vocero-barberia/src/app/api/barberia/v1/bookings/[id]/start/route.ts
- vocero-barberia/src/app/api/barberia/v1/payments/[id]/history/route.ts
- vocero-barberia/src/app/api/barberia/v1/payments/[id]/route.ts
- vocero-barberia/src/app/api/barberia/v1/payments/[id]/void/route.ts
- vocero-barberia/src/app/api/barberia/v1/summary/route.ts
- vocero-barberia/src/app/api/barberia/v1/walk-ins/route.ts
- vocero-barberia/src/components/bookings/gestion-atencion.tsx
- vocero-barberia/src/components/bookings/inicio-barberia.tsx
- vocero-barberia/src/lib/barberia-gestion.ts
- vocero-barberia/src/server/barberia/atenciones.ts
- vocero-barberia/src/server/barberia/cobros.ts
- vocero-barberia/src/server/barberia/estadisticas.ts
- vocero-barberia/src/server/barberia/gestion-http.ts
- vocero-barberia/tests/unit/barberia-gestion-api.test.ts
- vocero-barberia/tests/unit/barberia-gestion.test.ts

### Modificados (17)

- vocero-barberia/drizzle/meta/_journal.json
- vocero-barberia/src/app/(app)/contacts/page.tsx
- vocero-barberia/src/app/(app)/layout.tsx
- vocero-barberia/src/app/api/events/route.ts
- vocero-barberia/src/app/page.tsx
- vocero-barberia/src/components/app-nav.tsx
- vocero-barberia/src/components/app-shell.tsx
- vocero-barberia/src/components/bookings/agenda-barberia-client.tsx
- vocero-barberia/src/components/contacts/contacts-client.tsx
- vocero-barberia/src/lib/barberia-reservas.ts
- vocero-barberia/src/lib/db/schema.ts
- vocero-barberia/src/lib/nav.ts
- vocero-barberia/src/server/barberia/disponibilidad.ts
- vocero-barberia/src/server/barberia/horarios.ts
- vocero-barberia/src/server/barberia/reservas-http.ts
- vocero-barberia/src/server/barberia/reservas-queries.ts
- vocero-barberia/src/server/barberia/reservas.ts
## 12. Persistencia y aislamiento comprobados
Se detuvieron/reiniciaron solamente app, QA Fase4 y PostgreSQL de barberia-dev; se conservó el volumen barberia-dev_pg_data. Capturas de booking, pagos, revisiones, eventos, recibos y migraciones idénticas antes/después:
- barberia_dev: SHA256 B19A3570863AC4734F242B74986365826796B84E22309E15F4C55D680A6557BE.
- barberia_fase4_http_test: SHA256 BEA3AB93CB9947622BC3720E2C60D7A0818603E02AA833F6804D8475959AD541.
QA conserva 9 bookings, 9 cobros lógicos y 19 revisiones: incluye ensayos/correcciones previos, no datos comerciales. No se eliminaron para repetir pruebas; el guion HTTP usa diferencias contra línea base y el navegador crea profesionales QA nuevos.
Etapa2: mismos IDs, StartedAt y estado que al comenzar. Originales OneDrive limpios en sus commits oficiales (Vocero380ce97..., Nea249d05...). No se ejecutaron contenedores Nea de desarrollo, ni migraciones en instalaciones originales.
Configuración de despacho heredada hacia nea:8000 permanece sin cambios; esto no significa que el agente esté encendido: agent_profile.enabled=false, 0 credenciales Meta y 0 credenciales IA en desarrollo. No hubo WhatsApp/modelo reales.
Al terminar: app y postgres saludables en desarrollo; QA Fase4 y runner checks detenidos. QA no es una instalación de uso diario. El runner termina con 137 al detener su proceso de espera; los gates finalizaron con éxito antes de detenerlo.

## 13. Evidencias, pendientes y errores de validación
Evidencia principal:
- gates-entrega.log: typecheck, ESLint, 129 archivos y 1505 tests aprobados sobre código final.
- postgresql.log: 38 comprobaciones F4, con fixture numérico y garantías SQL/concurrencia.
- regresion-fase2-pg.log / regresion-fase3-pg.log: 25 y 38 casos reales.
- http-final.log / navegador-final.log: 12 y 10 casos sobre imagen de entrega.
- docker-build-entrega.log / imagen-final.txt: build aprobado e identidad.
- smoke-desarrollo.log: 5 verificaciones read-only sobre el negocio después de reiniciar.
- *persistencia*.json / datos-desarrollo-{antes,despues}.json: conservación exacta.
- originales-{antes,despues}.txt / docker-final.txt / git-repositorios.json: aislamiento y Git.
- inicio-escritorio.png, inicio-movil.png, atencion-escritorio.png, cobro-movil.png y capturas de desarrollo: evidencia local. Capturas desktop/móvil inspeccionadas, sin desbordamiento; detector mecánico sin hallazgos. No sustituyen la revisión visual del dueño.
Fallos resueltos, sin ocultarlos: OR SQL de conflictos; 3 tests nuevos inicialmente fallidos por BigInt de cadenas decimales (21/24 pasaban; luego 24/24); selector del guion con label/select anidado; carrera de actualización de detalle tras reintento; timeout de Google Fonts en un build intermedio. El log del build fallido se conserva. La imagen final pasó todos los gates descritos.
Pendientes explícitos: revisión visual conjunta F3/F4 por el dueño; Figma definitivo; carga/EXPLAIN con volumen representativo; política comercial definitiva de retrospectiva/retención. No se probaron WhatsApp/IA/pasarelas ni Nea real porque están fuera de F4. No equivalen a fallos de los flujos locales verificados.
La corrección de resultados es deliberadamente acotada a realizada->cancelada/no_show (no_show solo reserva previa); no reabre terminales ni permite PATCH libre de snapshots. Cada pago anulado solo se revalida explícitamente sobre la misma fila si la atención sigue realizada. Locks por organización priorizan consistencia para este monolito; evaluar granularidad solo con demanda real. Historial/recibos no tienen depuración automática hasta definir D11.
Próxima fase pendiente, sin iniciar: integración WhatsApp/IA con Nea, disponibilidad/confirmación real y autorizaciones previstas. No es todavía un lanzamiento comercial V1.0. GitHub sigue pendiente por decisión anterior; no se publicó ninguna rama.