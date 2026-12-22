# Fase 5 — Integración de Nea, IA y reservas

Estado: técnicamente completada y validada localmente con proveedor determinista. 28/10/2026, America/Asuncion. **No se validó un modelo externo real ni WhatsApp oficial. Fase 6 no iniciada.**

## Resultado y alcance

Vocero y Nea existentes se comunican por despacho HMAC y herramientas HTTP autorizadas. La agenda, disponibilidad, comandos y exclusión PostgreSQL de Fases 1–4 siguen siendo la única autoridad. Se consultan servicios/precios/profesionales/horarios reales, se preparan ofertas y se ejecutan creación, reprogramación y cancelación propias únicamente con confirmación verificable. Hay derivación humana, recibos idempotentes y medición individual de llamadas.

No se implementaron licencias, suscripciones, cobros recurrentes, topes por plan, panel de consumo, interruptor comercial Manual/IA, SaaS ni nueva interfaz definitiva. La decisión Básico/IA está en [DECISION_PLANES_Y_MODOS.md](DECISION_PLANES_Y_MODOS.md). No se fijaron precios comerciales.

## 1. Auditoría de Nea original y compatibilidad

- `nea-barberia/app/dispatch.py`, `dispatch_store.py`, `dispatch_worker.py`: recepción firmada, bandeja PostgreSQL durable, deduplicación por despacho/mensaje y recuperación conservadora mediante handoff. No recibe directamente webhooks Meta.
- `nea-barberia/app/turn.py`, `state.py`, `db.py`: contexto e historial propios persistidos, candado por conversación y loop secuencial de herramientas. Nea no consulta ni modifica tablas de reservas de Vocero; sus consultas SQL nuevas son para su outbox de consumo.
- `nea-barberia/app/crm.py`: cliente del bot gateway de instalación con `X-API-Key`. `crm_brains.py` corresponde a otro modo Cloud, no a esta integración.
- `nea-barberia/app/profile.py`, `prompt.py`: perfil, KB y herramientas habilitadas del negocio, con TTL de 300 segundos. Esa información configura conducta; los precios y cupos se consultan al backend, no se deducen de KB o prompt.
- `nea-barberia/app/llm.py`: AsyncOpenAI Chat Completions, baseURL/modelo configurables, timeouts y retries explícitos; `LlmPorElCrm` permite mantener la credencial externa solo en Vocero. El acumulador original no atribuía llamadas a organización/conversación/intento.
- `nea-barberia/app/tools.py`: las herramientas estándar originales utilizaban agenda global; cancelación dependía de agenda_v2 Cloud. No resolvían directamente catálogo multibarbero ni consentimiento verificable.

La compatibilidad ahora se negocia mediante `barberia_agenda_v1` y versión 1, en `vocero-barberia/src/server/bot/profile.ts` y `nea-barberia/app/profile.py`. Al negociar esa capacidad, `app/turn.py` selecciona exclusivamente el catálogo nuevo, incluso si la agenda está desactivada: no recurre a herramientas legacy. Se conservan los gates, sandbox, cola, store, contexto y handoff originales. No se construyó otro agente.

## 2. Herramientas y contrato

Implementación: `vocero-barberia/src/server/barberia/agente.ts`, `agente-http.ts`, `src/lib/barberia-agent.ts`; rutas en `src/app/api/bot/barberia/v1/`; contrato en `docs/openapi.json`. Nea: `app/barberia.py`, `app/crm.py`, `app/tools.py`, `app/turn.py`.

| Herramienta Nea | Autoridad/operación en Vocero |
|---|---|
| barberia_catalog | Catálogo activo, precio, duración y relaciones reales |
| barberia_professionals | Profesionales activos y servicios habilitados |
| barberia_hours | Horario habitual; una fecha concreta requiere disponibilidad |
| barberia_availability | Motor existente; fecha/rango, servicio, profesional o cualquiera |
| barberia_offer | Oferta con profesional y opción exactos; no reserva |
| barberia_bookings | Listado de reservas propias, sin búsqueda por nombre/teléfono |
| barberia_prepare | Resumen canónico e intención de crear, mover o cancelar |
| barberia_intents | Estado de propuestas propias, sin tokens de botones |
| barberia_execute | Ejecuta únicamente una intención confirmada por canal |
| barberia_discard | Descarta propuesta sin modificar una reserva |
| barberia_clarify | Aclara hora, fecha, servicio, profesional o reserva ambigua |
| handoff | Solicita persona y detiene las herramientas del turno |

El gateway incluye catálogo, profesionales, disponibilidad, ofertas, listado/detalle propio de reservas, intenciones, creación/movimiento/cancelación, recibos propios y POST de metadata de consumo. No incluye pagos, estadísticas, gestión de profesionales, precios, horarios, permisos ni configuración comercial. La clave bot no autoriza las APIs administrativas por sesión. `operationKey`, organización, contacto y conversación efectiva no son decisiones libres del LLM.

Las respuestas operativas se forman con datos canónicos en `nea-barberia/app/barberia.py` y `ToolRuntime.finalize_reply`: no se acepta una afirmación de éxito del modelo como resultado de una reserva. Fechas relativas se resuelven con reloj del backend y zona America/Asuncion. Un horario ambiguo necesita aclaración; no se inventan cupos ni precios.

## 3. Identidad y asociación de contactos

`barber_channel_principal` enlaza organización, conversación, contacto e identidad/canal. Hay FKs compuestas, vínculo inmutable y validación de que la identidad del contacto coincida con la del principal. `principalTx` vuelve a comprobar vínculo, archivo del contacto, pausa y handoff. Las reservas propias deben coincidir con organización y contacto y ser reservas V2 del tipo admitido.

En Fase 5 **solo el adaptador de simulación confiable** registra vínculos: genera identidad `sim:<UUID>`, contacto sin teléfono y conversación sandbox. Elegir Cliente A/B/C etiqueta una nueva conversación de prueba; no identifica personas reales ni une automáticamente dos conversaciones por esa etiqueta. Un nombre o teléfono escrito en el chat nunca establece titularidad.

Contacto nuevo de F6: el adaptador oficial deberá validar la firma/webhook y la identidad de canal, resolver la organización y crear o localizar su vínculo único antes de permitir herramientas. Contacto existente: reutilizar únicamente una asociación verificable de canal dentro de la misma organización; una ficha manual que coincida por nombre/teléfono requiere procedimiento de verificación y asociación humana auditada. No fusionar automáticamente. Sin vínculo o ante ambigüedad, derivar. Ese escritor oficial y el procedimiento operativo se completarán en Fase 6.

Fuentes: `src/lib/db/schema.ts`, `drizzle/0030_barberia_integracion_ia.sql`, `src/server/barberia/agente.ts`, `simulador.ts`, `nea-barberia/app/barberia.py`.

## 4. Confirmación y concurrencia

1. Consultar opciones reales y obtener oferta ligada al actor/conversación, servicio, profesional concreto, hora, precio, duración, revisión y vencimiento.
2. Preparar intención con términos y resumen inmutables; todavía no se escribe reserva.
3. El adaptador entrega resumen y botón correlacionado. En QA esa entrega es local y atómica; el token del botón se cifra y se guarda su hash. El bot/LLM no recibe ese token.
4. Solo un evento interactivo del adaptador, con token válido, conversación, intención, mensaje de entrega y messageId entrante correlacionados, confirma esa propuesta. `sí`, texto libre y `confirmation:true` no autorizan. Un nuevo mensaje sustituye propuestas anteriores; Volver las descarta.
5. La ejecución revalida identidad, titularidad, handoff, vencimiento, versión y disponibilidad dentro del mismo comando/transacción original. El consumo de intención y recibo se confirma en esa transacción. Se informa resultado después del commit.

`src/server/barberia/reservas.ts` conserva los comandos de Fase 3 y añade capacidad privada de actor de canal y guardas internas. Ese actor solo puede crear/mover/cancelar con guard; no finalizar, cobrar o activar agenda. Reprogramar conserva el ID y snapshots originales. La exclusión GiST existente sigue impidiendo solapes, incluyendo carreras con comienzos distintos. La intención conserva una operationKey del servidor y el recibo evita duplicar efectos tras perder respuesta. Un replay informa recuperación de operación y estado actual, sin anunciar falsamente que una reserva ya cancelada sigue confirmada.

Un botón repetido devuelve el mismo mensaje/recibo; reutilizar su clave con otro token/contexto devuelve conflicto. Una oferta ocupada se rechaza y Nea consulta alternativas reales, que requieren otro resumen y confirmación. El trigger de `0031_barberia_revocar_confirmaciones.sql` revoca propuestas activas al pausar o derivar, cubriendo también los controles humanos existentes. El backend vuelve a comprobarlo bajo lock.

No hay entrega ni recepción oficial de botones WhatsApp en Fase 5. La fuente WhatsApp queda cerrada para preparar operaciones hasta disponer del adaptador Fase 6.

## 5. Proveedor y límites de lo verificado

Candidato configurable para evaluación autorizada: **OpenAI gpt-5.4-mini**, por compatibilidad con Chat Completions y herramientas, manteniendo el cliente existente. La [documentación oficial consultada el 28/10/2026](https://developers.openai.com/api/docs/models/gpt-5.4-mini) respalda esa compatibilidad; **no prueba aquí calidad conversacional en español paraguayo, disponibilidad de cuenta, latencia ni coste real**. `gpt-4.1-mini` figuraba deprecated en la [documentación consultada](https://developers.openai.com/api/docs/models/gpt-4.1-mini), por lo que no se eligió como nueva base.

`LLM_MODEL`, baseURL/proxy y credenciales continúan configurables. `LLM_PROVIDER_LABEL=crm-proxy` en desarrollo identifica la ruta del proxy, no demuestra qué proveedor externo lo atendería. Si se autoriza una configuración real, su etiqueta debe identificar correctamente el proveedor efectivo. Claude requerirá gateway compatible validado o adaptador Llm posterior; no se afirma compatibilidad nativa Anthropic Messages ni prueba Claude.

No hay credenciales externas configuradas en estos servicios ni aprobación de llamadas pagadas. **No se hizo ninguna llamada pagada ni prueba externa real.** El proveedor determinista de `nea-barberia/app/barberia_simulator.py` es un doble de pruebas inyectado en el turno de Nea, con frases acotadas: no demuestra interpretación general del español. La fábrica exige QA local/base descartable y se identifica como simulado en salud y UI.

Antes de habilitar un proveedor real: autorización expresa, credencial de desarrollo en almacenamiento seguro, proveedor/modelo/baseURL/etiqueta correctos, evaluación de español, ambigüedades y llamadas a herramientas, timeouts, coste/uso reportado y política de privacidad. No se activó proveedor ni canal real para conseguir una suite verde.

## 6. Medición y seguridad del consumo

`nea-barberia/app/llm.py` genera UUID por intento de llamada conversacional: fecha del intento, proveedor/modelo, tokens de entrada/salida si reportados, resultado success/error/empty y base reported/simulated/unknown. No inventa cero para un timeout desconocido. El consumo simulado no es consumo facturable real.

`app/barberia_usage.py`, `db.py`, `state.py` y migración Nea `009_barberia_usage_outbox.sql` guardan metadata pendiente antes de entregarla al CRM. Reintentar entrega usa el mismo UUID y no llama otra vez al modelo. La entrega pendiente se vuelve a intentar en el siguiente ciclo de registro/turno; no se añadió un proceso periódico exclusivo para vaciarla. Debe monitorizarse antes de comercializar.

`barber_ai_usage` en Vocero agrega organización y conversación verificadas, occurredAt/recordedAt, calls=1, tokens o NULL, resultado y base. Restricción única por organización/operación evita doble contabilización y el registro es append-only. Payload distinto con igual UUID produce conflicto. El ledger/outbox no guarda prompt ni texto de conversación, credenciales o tarjetas. No hay endpoint de consulta de consumo para el cliente. La persistencia normal de conversaciones de Nea se conserva separada del ledger.

Medición verificada: conversación de texto y retries del cliente Chat Completions; los contadores simulados son fixtures. Audio/transcripción y proveedor externo no se evaluaron ni se certifican como medición completa para futura facturación. No existe facturación ni corte por plan.

## 7. Migraciones y entorno

- Vocero `0030`: principal verificado, intención/confirmación, consumo y metadata interactiva del mensaje, índices/FKs/triggers. `0031`: revocación de confirmaciones por pausa/handoff.
- Nea `009`: outbox de metadata, en su esquema propio.
- No se editaron migraciones Vocero 0026–0029 ni se actualizaron dependencias/lockfiles/Dockerfiles.
- Se ensayaron migraciones en bases descartables antes de aplicar las aditivas al desarrollo. Vocero desarrollo tiene 32 migraciones registradas. Nea usa su migrador SQL idempotente existente.
- Compose: `C:\Proyectos\Barberia_crm_dev\docker-compose.dev.yml`, proyecto `barberia-dev`, volumen PostgreSQL propio `barberia-dev_pg_data`, sin puerto PostgreSQL al host. No se ejecutó down -v.
- Desarrollo: Vocero [3400](http://127.0.0.1:3400), Nea [8400/health](http://127.0.0.1:8400/health), PostgreSQL: sanos. Simulador deshabilitado en DB del dueño, endpoint devuelve 404.
- QA: `barberia-dev-qa-fase5` [3500/dev/barberia](http://127.0.0.1:3500/dev/barberia), `barberia-dev-nea-qa-fase5` [8500/health](http://127.0.0.1:8500/health). Base `barberia_fase5_http_test`, esquema Nea `nea_fase5`, ambos sanos y ligados a loopback. Bases PG de tests separadas.
- Los contenedores auxiliares `barberia-dev-checks` y `barberia-dev-nea-checks` quedaron detenidos. QA se deja disponible para revisión manual, sin llamadas externas.
- Imágenes finales: Vocero `sha256:0bb400f56729c8beac4e6467e696ef3262d9bbfb5d27cb28579f56f74a3fd72d`; Nea `sha256:4a6b0d8e5b42bfbcb17b87264d1689271a26d1ed6e786b7c41aece846df6d4b4`. Los tags contienen el nombre histórico base, pero esas imágenes incorporan trabajo F5 sin commit. Se construyeron con SOURCE_COMMIT vacío; salud no afirma un SHA original como si certificara este código modificado.

Capturas completas antes/después demuestran que el negocio conserva los mismos 4 profesionales, 3 servicios, 11 asignaciones, 12 intervalos semanales, política/revisión y **cero reservas/cobros**. Tampoco tiene principales/intenciones/consumo F5 ficticios. Perfil IA habilitado: cero; filas Meta y credenciales IA: cero. No se modificó `.env` ni `acceso-desarrollo.json`.

## 8. Pruebas ejecutadas

| Validación | Resultado / evidencia en evidencias-fase5/ |
|---|---|
| Vocero typecheck + lint | Aprobados; gates-final.log y build final |
| Vocero suite completa | **1515/1515, 130 archivos**, unitarios-final.log |
| PostgreSQL Fase 1 | **18**, pg-catalog.log; guarda del script movida a base descartable F5 |
| PostgreSQL Fase 2 | **25**, pg-final-horarios.log |
| PostgreSQL Fase 3 | **38**, pg-final-reservas.log |
| PostgreSQL Fase 4 | **38**, pg-final-gestion.log |
| PostgreSQL Fase 5 | **25**, pg-catalog-agent.log |
| Nea completo con PostgreSQL | **582**, cero skips, nea-final.log |
| Conversaciones HTTP E2E | **15**, http-nea.log; dos servicios reales, proveedor simulado |
| Imagen final HTTP | **3**, http-imagen-final.log; incluye replay con otro token rechazado |
| Chromium escritorio/móvil | **5**, chromium.log; capturas simulador-desktop.png y simulador-movil.png |
| Persistencia tras reiniciar PG + Vocero QA + Nea QA | **11 tablas con huellas idénticas**, persistencia.log y capturas antes/después |
| Build final de ambos | Aprobado, app-build-final.log y nea-build-final.log |
| Diff / secretos / originales | diff --check sin errores; sin patrones de claves reales en cambios; originales limpios |

Los 25 casos PG de F5 comprueban principal/tenant, catálogo activo y precio actualizado, inactivos/no habilitación, descansos, cualquiera, preparación sin reserva, rechazo sin prueba de canal, confirmación ajena, replay alterado, sí textual, defensa SQL, consumo atómico de intención, recibo concurrente único, reserva ajena, prohibición de operaciones administrativas al actor canal, cancelación propia/ajena, Volver, expiración, competencia por GiST, handoff y consumo idempotente/append-only.

Las 15 conversaciones comprueban autenticación, aislamiento, precios reales, domingo cerrado, hora ambigua, propuesta sin reserva, sí no autoriza, crear tras botón, doble confirmación, consulta propia/ajena, cambio de intención, reprogramación conservando ID, cualquiera y servicio compuesto, cancelación, dos clientes competidores, humano, inyección de instrucciones, fallo de proveedor y consumo simulado. Los casos SDK de Nea simulan timeouts y pérdida de respuesta tras commit, y comprueban retry exacto sin segunda mutación ni segunda llamada de modelo al reentregar consumo. Esa simulación HTTP/SDK no se presenta como incidente real de OpenAI.

La revisión visual fue una pasada conjunta desktop/móvil; sin overflow ni errores JS; detector Impeccable sobre el componente devolvió lista vacía. No se rediseñó Vocero. Figma y revisión visual definitiva del producto continúan pendientes.

Incidencias resueltas: OpenAPI inicialmente no incluía las rutas nuevas; se completó el contrato, sin quitar la prueba. El proveedor de pruebas confundía Ana con la palabra mañana; se corrigió coincidencia por nombre completo y añadió regresión. En el primer ensayo de la migración nueva 0030 un índice compuesto quedó detrás de su FK; se corrigió su orden antes de aplicarla con éxito, sin reescribir migraciones históricas. Una prueba heredada de cifrado Zernio agotó 5 segundos bajo compilación concurrente; la suite completa se repitió con maxWorkers=2/minWorkers=1 y pasó, sin omitir pruebas ni ampliar timeout. La revisión automática rechazó restaurar main.py completo desde HEAD por riesgo de perder cambios; se corrigió solo el bloque identificado, conservando el trabajo restante. No queda esa acción bloqueada.

## 9. Cómo probar ahora

1. Abrir [simulador QA](http://127.0.0.1:3500/dev/barberia). Usar el acceso local de desarrollo existente, guardado fuera de Git en `acceso-desarrollo.json`; no se reproduce aquí.
2. Elegir Cliente A/B/C y pulsar **Nueva conversación simulada**. Cada conversación obtiene identidad ficticia nueva.
3. Consultar «¿Cuánto cuesta un corte?» o «¿Atienden los domingos?».
4. Pedir «Quiero corte mañana a las 10:30 con Ana». El ejemplo depende de horario/cupo real de QA; si no hay disponibilidad, elegir otra opción/fecha abierta. El proveedor determinista admite también fecha YYYY-MM-DD y horas completas. Un domingo está cerrado.
5. Comprobar resumen, precio, profesional y vencimiento. Todavía no hay reserva. Usar **Confirmar propuesta** o **Volver sin confirmar**. Escribir «sí» no confirma y reemplaza la propuesta anterior.
6. En la misma conversación consultar «Ya tengo turno, ¿a qué hora era mi reserva?», solicitar «Cambiar mi reserva mañana a las 16:30 con Ana» o «Quiero cancelar mi reserva». Si hay varias, indicar su referencia. Cada modificación necesita botón nuevo.
7. Abrir **Operaciones observadas** para comprobar intención y reserva. «Quiero hablar con un humano» deriva y detiene los controles de esa conversación. Para otro ensayo crear una nueva.

QA contiene reservas ficticias de los tests, por eso ciertos horarios ya están ocupados. No es la agenda del dueño. No conectar Meta ni credenciales pagadas a QA. Al recargar la pantalla se inicia la selección visual de nuevo; los mensajes/reservas/consumo permanecen en el backend, como comprueba persistencia. Para detener o reabrir solamente QA: `docker stop barberia-dev-qa-fase5 barberia-dev-nea-qa-fase5` / `docker start barberia-dev-qa-fase5 barberia-dev-nea-qa-fase5`.

Reproducción automatizada: `scripts/test-barberia-agent-db.ts` exige barberia_fase5_test; `scripts/e2e-barberia-agent.mjs` exige barberia_fase5_http_test, BOOTSTRAP=1 para catálogo inicial solo en base vacía, luego Nea QA y suite sin esa variable. La suite completa requiere fixture inicial fresco: no borrar/resembrar automáticamente la base actual con pruebas ya realizadas. FINAL_SMOKE=1 comprueba imagen final sin ejecutar la suite entera. UI: `scripts/e2e-barberia-agent-ui.mjs`, Playwright/Chromium del contenedor auxiliar existente. `DATABASE_URL`, OWNER_EMAIL/OWNER_PASSWORD y BOT_API_KEY se inyectan en memoria desde configuración local; nunca pegarlos en informes/logs/Git. Nea: `python -m pytest -q -p no:cacheprovider` con TEST_DATABASE_URL descartable para incluir sus casos PG. Vocero: `pnpm typecheck`, `pnpm lint`, `pnpm test --maxWorkers=2 --minWorkers=1`. No se deshabilitó ninguna prueba; el flag catálogo se deja vacío en el proceso de Vitest general porque los mocks legacy representan instalación sin catálogo, y las pruebas de barbería lo habilitan explícitamente.

## 10. Git, protección y pendientes

Ambos repositorios dev quedaron en **feature/barberia-integracion-ia**. Fase 4 se auditó y guardó localmente en Vocero con commit **8b3e1b7d7d9c7f124d083be7966f06c77c5503fa**, `feat(barberia): implementar gestion operativa y estadisticas` (44 archivos). No se hizo commit final F5 ni staging/push. Nea HEAD continúa **249d05a78bc114fcef16e8ad8160abda362782ec**. Los árboles dev están modificados por F5 deliberadamente, pendientes de revisión.

main permanece en Vocero **380ce97eef2150e56ff2d0d3a92ef33883fdb9e4**, Nea **249d05a78bc114fcef16e8ad8160abda362782ec**. Origin apunta a las URLs previstas de Pacheflow; **no se crearon ni verificaron repositorios privados remotos en esta fase**. GitHub continúa pendiente. Upstream conserva las URLs oficiales para lectura, pushurl disabled://upstream-push-prohibido y protocol.disabled.allow=never. No hubo push a ningún destino.

Originales `C:\Users\axele\OneDrive\Desktop\Barberia_crm\vocero-crm` y `nea-agent` continúan limpios en sus SHAs oficiales anteriores. Los tres contenedores Etapa 2 conservan IDs y arranque del 25/10/2026 21:12:36–37 UTC; no se detuvieron ni modificaron. Los demás proyectos Docker no se tocaron.

Pendientes deliberados: evaluación pagada autorizada del proveedor real/español/latencia y trazabilidad de proveedor efectivo; cobertura de audio si se incorpora; monitorización/retención/outbox para comercialización; revisión de código y commit F5 solo tras revisión; GitHub privado cuando se retome autenticación; diseño definitivo Figma. Fase 6 deberá integrar adaptador oficial WhatsApp (firma/webhook, dedup de identidad, asociación auditada de contactos, entrega de botones y correlación de respuestas, ventanas/plantillas/políticas, fallos de entrega/reintentos), y pruebas autorizadas con números de desarrollo antes de cualquier cliente real. La configuración comercial futura solo quedó documentada.

## 11. Inventario de archivos modificados

Rutas relativas a `C:\Proyectos\Barberia_crm_dev`; inventario generado desde Git diff y archivos nuevos no ignorados, al cierre. No incluye secretos locales ni archivos de dependencias. Los informes, decisión y evidencias están fuera de ambos repositorios.
### vocero-barberia (37 archivos)

- `vocero-barberia/.env.example`
- `vocero-barberia/docs/openapi.json`
- `vocero-barberia/drizzle/0030_barberia_integracion_ia.sql`
- `vocero-barberia/drizzle/0031_barberia_revocar_confirmaciones.sql`
- `vocero-barberia/drizzle/meta/0030_snapshot.json`
- `vocero-barberia/drizzle/meta/0031_snapshot.json`
- `vocero-barberia/drizzle/meta/_journal.json`
- `vocero-barberia/scripts/e2e-barberia-agent-ui.mjs`
- `vocero-barberia/scripts/e2e-barberia-agent.mjs`
- `vocero-barberia/scripts/test-barberia-agent-db.ts`
- `vocero-barberia/scripts/test-barberia-db.ts`
- `vocero-barberia/specs/067-barberia-integracion-ia/plan.md`
- `vocero-barberia/specs/067-barberia-integracion-ia/spec.md`
- `vocero-barberia/specs/067-barberia-integracion-ia/tasks.md`
- `vocero-barberia/src/app/(app)/dev/barberia/page.tsx`
- `vocero-barberia/src/app/api/bot/barberia/v1/availability/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/bookings/[id]/cancel/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/bookings/[id]/reschedule/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/bookings/[id]/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/bookings/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/catalog/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/intents/[id]/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/intents/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/offers/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/operations/[id]/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/professionals/route.ts`
- `vocero-barberia/src/app/api/bot/barberia/v1/usage/route.ts`
- `vocero-barberia/src/app/api/dev/barberia/simulator/route.ts`
- `vocero-barberia/src/components/barberia-simulator.tsx`
- `vocero-barberia/src/lib/barberia-agent.ts`
- `vocero-barberia/src/lib/db/schema.ts`
- `vocero-barberia/src/server/barberia/agente-http.ts`
- `vocero-barberia/src/server/barberia/agente.ts`
- `vocero-barberia/src/server/barberia/reservas.ts`
- `vocero-barberia/src/server/barberia/simulador.ts`
- `vocero-barberia/src/server/bot/profile.ts`
- `vocero-barberia/tests/unit/barberia-agent.test.ts`

### nea-barberia (17 archivos)

- `nea-barberia/.env.example`
- `nea-barberia/app/barberia.py`
- `nea-barberia/app/barberia_simulator.py`
- `nea-barberia/app/barberia_usage.py`
- `nea-barberia/app/config.py`
- `nea-barberia/app/crm.py`
- `nea-barberia/app/db.py`
- `nea-barberia/app/llm.py`
- `nea-barberia/app/main.py`
- `nea-barberia/app/profile.py`
- `nea-barberia/app/state.py`
- `nea-barberia/app/tools.py`
- `nea-barberia/app/turn.py`
- `nea-barberia/docs/barberia-integracion.md`
- `nea-barberia/migrations/009_barberia_usage_outbox.sql`
- `nea-barberia/tests/test_barberia.py`
- `nea-barberia/tests/test_pg_store.py`

### Fuera de repositorios

- `docker-compose.dev.yml`: conexión y flags de despliegue F5, sin valores de credenciales.
- `FASE5_RESULTADOS.md`: informe y estado actual.
- `documentacion/DECISION_PLANES_Y_MODOS.md`: decisión comercial postergada.
- `evidencias-fase5/`: logs, capturas, comparaciones de datos y persistencia.
