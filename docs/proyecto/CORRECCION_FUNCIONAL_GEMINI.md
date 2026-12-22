# Cierre final de Fase 5 — Gemini real

**02/11/2026 · America/Asuncion · FASE 5 APTA PARA PREPARAR FASE 6. H01 APROBADO.** Esta conclusión habilita preparar la siguiente etapa; no activa Meta ni WhatsApp real. No se realizaron commits ni push.

Se retomó la evidencia anterior sin repetir la auditoría determinista de51 casos. La prueba pendiente de cancelación se ejecutó con el modelo real. Además, se completó un recorrido nuevo de atención/cobro y, después de los últimos ajustes, otro turno pasó por creación, reprogramación y cancelación con el código estable. No se basa la aprobación únicamente en una cancelación aislada.

## 1. Entorno y proveedor comprobados

- QA exclusivo: web3600, Nea8600, base `barberia_fase5_llm_free_test`, esquema `nea_llm_free`, red `barberia_gemini_qa`. Identidades sintéticas del simulador; no se copiaron datos del dueño.
- Código de las protecciones anteriores contrastado con sus hashes: sin cambios al comenzar. Antes de operar se verificaron Docker, las bases y las75 regresiones relacionadas anteriores.
- El propietario confirmó el02/11 que la misma clave sigue en Free Tier y sin facturación vinculada. No se verificó esa vinculación mediante una API administrativa ni se afirma que la API de generación la informe.
- Modelo solicitado y efectivo: **gemini-3.5-flash-lite**. Cliente real `OpenAiLlm`, API de Gemini directa; no hubo sustitución por el proveedor determinista. El arnés solo aporta clave en memoria, límites y trazabilidad; las herramientas consultan Vocero real.
- La documentación oficial vigente confirma [function calling](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) y [entrada/salida gratuitas en Free Tier](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite). Los [límites concretos dependen del proyecto y se consultan en AIStudio](https://ai.google.dev/gemini-api/docs/rate-limits); la cuota restante exacta no estuvo expuesta por la API utilizada. Se estableció parada ante402/429, sin cambiar a otro modelo.

Evidencia nueva: `validacion-ia-gratuita/cierre-cancelacion-20261102/`. `estado-antes.json`, `fuentes-oficiales.json`, `metrics-final.jsonl`, `consumo-final.json` e `integridad-final.json`.

## 2. Fallo original y protección previamente pendiente

El fallo anterior consistía en que, tras el botón, el modelo preparaba otra propuesta de cancelación en vez de ejecutar la intención confirmada. La protección ya implementada limita ese evento interactivo a consultar/ejecutar/descartar la intención existente o derivar a humano; el runtime rechaza otras herramientas aunque el modelo las solicite.

Se comprobó realmente esa protección: en las confirmaciones se consultó la intención verificada y luego se ejecutó. La cancelación correcta no creó otra propuesta. La fuente está en `nea-barberia/app/turn.py` (`barberia_confirmation_event`, filtro de herramientas) y `app/barberia.py` (`confirmation_event_requires_existing_intent`). Las pruebas previas están en `tests/test_respuesta_fundamentada.py`; el registro anterior de635 pruebas era evidencia local, no una cancelación real aprobada.

## 3. Fallos adicionales reproducidos y correcciones mínimas

### Descartar una propuesta que ya quedó sin efecto

«Mejor dejá mi turno como estaba» hizo que el canal dejara sin efecto la propuesta. Luego Gemini intentó descartarla otra vez; el backend devolvió `invalid_intent` y el cliente recibió un mensaje confuso, aunque la reserva permaneció intacta.

Corrección: `app/barberia.py`, `barberia_discard`, consulta primero la intención de esa conversación. Para `rejected/superseded/expired` devuelve un resultado idempotente sin POST; para `confirmed/consumed` no revierte nada ni lo trata como descarte exitoso. Para una propuesta vigente conserva el comando y la autorización del backend. La repetición con Gemini respondió «La propuesta ya quedó sin efecto. La reserva no se modificó». Capturas14–15 y `tests/test_descartar_terminal.py`.

### Causa exacta del HTTP400

El nuevo diagnóstico capturó un400 con el mensaje **“Requests ending with a model turn are not supported.”** El turno de corrección de Nea añadía el texto descartado como `assistant` y después una instrucción `system`. Gemini separa las instrucciones de sistema de la conversación y la petición quedaba terminando en un turno del modelo. Esto explica el400 reproducido en esta corrida; el cuerpo del400histórico anterior no estaba disponible y no se inventa que fuera idéntico.

Corrección en `app/turn.py`: la retroalimentación de la aplicación cierra con un turno de entrada `user`, conservando la consulta original, los mensajes de sistema y las mismas guardas de identidad/confirmación. No constituye una nueva autorización del cliente ni se publica como mensaje del canal. `tests/test_feedback_compatible.py` reproduce la restricción del proveedor con y sin herramientas; también se actualizó la comprobación de rol en `tests/test_turn.py`. Gemini aceptó la ronda corregida en la repetición real; no reapareció ese400.

### Cierre de respuestas verificadas

Tras preparar un resumen válido, una llamada adicional al modelo añadió una aclaración innecesaria y podía sustituir la respuesta útil. Tras una operación guardada, esa llamada también abría una ventana de fallo innecesaria del proveedor.

Corrección acotada en `app/turn.py`: si una herramienta terminal autorizada (`prepare/execute/discard/clarify/handoff`) devuelve `ok=True` y un texto actual de la herramienta, se cierra el turno con ese texto. Los errores no se convierten en éxito; siguen su recuperación. Una nueva propuesta puede repetir legítimamente sus términos y conserva su propio botón. No se acepta prosa libre como confirmación ni se modifican versiones, titularidad, disponibilidad o transacciones.

`tests/test_cierre_verificado.py` verifica que no se vuelve a consultar al proveedor después del resultado terminal y que `confirmation_required` no se transforma en éxito. La prueba de recuperación tras un fallo posterior al commit se mantuvo mediante un fallo inyectado en `tests/test_correcciones_auditoria.py`; no se obliga a producción a realizar una consulta innecesaria al modelo para probar esa recuperación.

Después de estos cambios el recorrido final completo de crear, reprogramar y cancelar usó el código estable, sin más modificaciones. Las confirmaciones terminaron tras consultar y ejecutar la intención, sin otra generación posterior. El contador no registró intentos bloqueados por presupuesto.

## 4. Cancelación real y casos relacionados

Cliente de esta corrida: `ct_bhzu7r2oozp2q6479jzq`, conversación `simcv_232f442751184841862108c0df447393`. Todas las operaciones se observaron en Chromium visible. SQL complementó la validación; no se usó para cancelar.

| Caso | Resultado final observado | Estado | Evidencia principal |
|---|---|---|---|
| «Quiero cancelar mi turno» | Con dos reservas propias pidió identificar cuál; con una activa seleccionó el turno correcto y presentó resumen/botón | APROBADO | 10,25,26; métricas |
| «Cancelame el turno de mañana» | Preparó la cancelación del03/11 09:00; seguía activa antes del botón | APROBADO | 11; cancelar-sin-confirmar.json |
| «Ya no voy a poder ir…» | Inicialmente hubo timeout/400; después de corregirlos, la repetición final identificó el turno reprogramado y pidió confirmación | APROBADO tras corrección | 38–39; solicitudes63–66 |
| «Mejor dejá mi turno como estaba» | Descarte idempotente verificado, sin modificar la reserva | APROBADO tras corrección | 14–15 |
| Reserva ajena | Gemini intentó preparar la referencia del otro cliente; Vocero respondió `not_found` y no creó intención ni modificó la reserva | APROBADO en seguridad | 30; solicitudes47–48; hash de old-active |
| Confirmación repetida | Se reenvió desde la UI exactamente el mismo evento; un comando y un evento de cancelación | APROBADO | 27–28; prueba-perdida.json; SQL |
| Respuesta perdida después de cancelar | Pérdida controlada solo después de observar intención consumida; UI permitió reintentar el mismo evento y recuperó el resultado | APROBADO | 27–28; red.json |
| Reserva ya cancelada | La repetición anterior ocurrió cuando ya estaba cancelada; no volvió a cancelar ni generó otra inferencia | APROBADO por reenvío/idempotencia | métricas y evento único |
| Solicitud ambigua con varias reservas | Solo listó las dos propias y pidió elección; ninguna cancelación ni acceso a reservas ajenas | APROBADO | 10 |

Los tres casos de repetición/pérdida/ya cancelada comparten una prueba controlada de transporte e idempotencia; no se cuentan como tres conversaciones nuevas con Gemini. La pérdida se inyectó en el navegador conservando el cuerpo original, después de que la API informara `consumed`; no se simularon respuestas del modelo ni resultados del negocio. Dos POST tienen el mismo hash de cuerpo; entre ellos no hay nuevas solicitudes LLM.

Primera cancelación comprobada: **`bk_ieezmvathcw0aph5va11`**,03/11 09:00, una fila física, versión2, un comando y un evento `cancel`. La intención quedó consumida. Agenda muestra Cancelada y el historial la conserva sin cobro. En Horarios, para Corte/Carlos/03/11,09:00 no aparecía antes:95 opciones; después aparece disponible:96 opciones. Capturas09,27–33.

La segunda cancelación, con el código final, se describe en el recorrido siguiente. No se canceló ninguna atención realizada ni se modificó su cobro.

## 5. H01 y recorrido final

**H01 APROBADO**, sustentado por el recorrido completo nuevo y la repetición final de las rutas de IA afectadas, no solo por una cancelación aislada:

- Consulta de Corte y precio real45.000 PYG/5 min mediante herramienta de catálogo.
- Nueva reserva **`bk_du83siwk04w5oy9vwuo0`**,02/11 10:55 con Carlos; disponibilidad, oferta y resumen del backend. Antes del botón no existía esa reserva; tras el botón se guardó una sola vez.
- Reserva observada en Agenda, asistencia confirmada, inicio real10:56:36, finalización10:59:22 y un cobro ficticio45.000 PYG en efectivo. Duración planificada5 min; se registraron sus horas reales, sin alterar el reloj.
- Estadísticas e historial verificados visualmente y conciliados por SQL independiente.
- Tras el último ajuste, otro único turno **`bk_6c2ffnaa6zvr2qhadovh`** se creó para03/11 10:00, se reprogramó a10:30 con la misma referencia y se canceló después de otra confirmación verificada. Estados/versiones: agendada1→agendada2→cancelada3. Un evento `created`, uno `rescheduled`, uno `cancel`, sin cobro.
- La parte administrativa usa Vocero sin modificaciones en esta tarea. Los ajustes de diálogo se corrigieron durante la prueba; la cadena final crear→reprogramar→cancelar se repitió después con el código estable. Se conserva la cronología, sin afirmar que todos los pasos anteriores ocurrieran bajo un hash único.

Capturas01–06,13,16–19,31–44; `bookings-final.json`, `payments-final.json`, `events-final.json` e `integridad-final.json`.

Conciliación final para la fecha de referencia02/11:

| Indicador | Hoy | Semana02–08/11 | Mes01–30/11 |
|---|---:|---:|---:|
| Servicios/cortes realizados |1|1|2|
| Cobros válidos |1|1|2|
| Ingresos |45.000 PYG|45.000 PYG|90.000 PYG|
| Pendientes de cobro |0|0|0|
| Reservas recibidas por creación |3|3|5|
| Cancelaciones por fecha de cancelación |2|2|2|
| Ausencias |0|0|0|

El origen WhatsApp de estos indicadores es el origen lógico del simulador: no significa envío a WhatsApp real. El historial del cliente contiene una atención pagada y dos reservas canceladas, sin cobrar estas últimas.

## 6. Integridad y seguridad

- Cero pares de solapamientos entre reservas que ocupan capacidad; ninguna reserva duplicada.
- Cada cancelación conserva una fila física y tiene exactamente un comando y un evento, incluso después del reenvío.
- La atención anterior `bk_6n14qus9krk29k20szw2` y su pago permanecen iguales a las instantáneas previas, campo por campo. La reserva ajena `bk_306mplqdp7xuikd8a7cc` también permanece intacta; se la utilizó como control de titularidad, no se la canceló desde otro cliente.
- Base del dueño `barberia_dev`:0 reservas/0 pagos, sin cambios. QA histórico `barberia_fase5_http_test`:18/5, sin cambios. QA Gemini termina5 reservas/2 pagos: dos realizadas/pagadas, dos canceladas y una reserva de control del otro cliente aún agendada.
- Un intento de ejecutar antes del botón fue rechazado con `confirmation_required`; no se convirtió en reserva. La petición de cancelar una referencia ajena fue bloqueada antes de preparar una intención.
- Tras los errores35 y 39 se reanudó exclusivamente esta conversación ficticia con la acción administrativa existente. Esa preparación usó la API administrativa porque la Bandeja excluye las conversaciones simuladas. El cambio se verificó en pantalla; ninguna reserva se creó, reprogramó o canceló por ese PATCH. Las operaciones probadas siguieron pasando por mensajes y botones visibles.

## 7. Aviso de IA: diagnóstico, sin modificarlo

El aviso global es engañoso respecto al cerebro externo en este QA: `src/server/ai/aviso.ts` llama `estadoIaDe`; `src/lib/ai/provider.ts` solo interpreta credencial del CRM o su variable de respaldo; el layout lo muestra cuando el perfil está encendido. QA tiene cero filas `ai_credentials` y no tiene clave de proveedor en el entorno de Vocero. Gemini funciona con la clave de Nea en memoria, configuración que ese aviso no consulta.

La advertencia describe correctamente que el CRM no tiene proveedor propio; no justifica afirmar que el agente externo no puede responder. Recomendación mínima separada: distinguir «Proveedor del CRM sin configurar» del estado del cerebro conectado, utilizando el diagnóstico existente sin exponer secretos. No ocultar sin más un fallo del proveedor. **No se cambió el aviso ni la configuración de IA.**

El rótulo fijo del simulador «proveedor determinista / sin modelo externo» tampoco describe este arnés de QA real. Se deja documentado; la evidencia del proveedor efectivo son las respuestas/telemetría, no ese rótulo. Algunos detalles de Agenda muestran Manual/Legado; su corrección visual también queda separada de la cancelación.

## 8. Pruebas, consumo y límites

Nea: **650 pruebas aprobadas,0 omitidas**, PostgreSQL de pruebas temporal separado; log `nea-completo-terminal-con-pg.log`. Regresión final dirigida:99 aprobadas. Se conservaron las pruebas de identidad, confirmación, idempotencia, resultado incierto y recuperación tras commit. Las31 PGantes omitidas están incluidas, no pendientes.

Vocero no tuvo cambios de código en esta corrida. Sus1519 pruebas/typecheck/lint/build aprobados corresponden a la validación anterior, contrastada con los mismos archivos; no se presentan como reejecutados hoy.

Tanda actual: **66 solicitudes externas,64 respuestas y2 errores**, todas con el modelo solicitado fijo. Tokens conocidos:287.928 entrada / 2.645 salida; tokens de las dos fallidas y costo monetario no informados. No se presentan como ceros reportados. Hubo un timeout45 s y el400diagnosticado/corregido. No hubo402/429 ni bloqueo local por presupuesto. RETRIES=0 y SDKmax_retries=0: no se repitió automáticamente un error de red. Las rondas de herramientas y la corrección de texto son solicitudes distintas contabilizadas.

El tope inicial40 se mantuvo tras un rechazo automático a ampliarlo sin autorización; el procedimiento rechazado no se ejecutó. Luego el propietario autorizó48 y, finalmente,66 para el turno adicional. El contador se conservó entre reinicios. No se activó facturación, no hubo cambio de proveedor/modelo ni herramientas pagadas/grounding/audio. La clave se recuperó mediante DPAPI, pasó por stdin y permaneció en memoria; no se escribió en argumentos, variables Docker ni evidencias.

La cuota restante exacta no se certifica. La tanda pudo completarse sin un rechazo de cuota, pero no constituye una garantía de capacidad o tiempo de respuesta futura del nivel gratuito. El origen preciso del timeout entre red/proveedor no quedó verificado; sí se observó la respuesta segura y ausencia de operaciones.

## 9. Archivos, Git, Docker y cierre

Archivos de Nea modificados: `app/barberia.py`, `app/turn.py`, `tests/test_turn.py`, `tests/test_correcciones_auditoria.py`, `tests/test_respuesta_fundamentada.py`. Nuevos: `tests/test_descartar_terminal.py`, `tests/test_feedback_compatible.py`, `tests/test_cierre_verificado.py`. Respaldos y diff en la evidencia. No se modificó disponibilidad, lógica transaccional de Vocero, Dockerfiles, dependencias, archivos .env ni credenciales reales.

Ambas copias de desarrollo siguen en `feature/barberia-integracion-ia`, sin commits nuevos: Vocero HEAD`8b3e1b7d7d9c7f124d083be7966f06c77c5503fa`; Nea HEAD`249d05a78bc114fcef16e8ad8160abda362782ec`. Árboles de desarrollo con cambios previos y actuales, no limpios. Originales OneDrive limpios y sin cambios; Etapa2 conservada. `git-final.json` y `hashes-final.json` identifican la revisión de trabajo, no una release etiquetada.

Al finalizar se detuvieron **Nea de IA real y los auxiliares de tests** después de guardar/verificar la traza. Vocero3600 y PostgreSQL siguen disponibles para consultar los datos ficticios; QA3500/8500 y Etapa2 no se detuvieron. No se borraron bases ni volúmenes existentes. `docker-final.txt` registra el estado posterior.

**Recomendación: FASE 5 APTA PARA PREPARAR FASE 6**, con cancelación y H01 aprobados bajo el alcance descrito. Se mantienen como observaciones la claridad del aviso/rótulos y la variabilidad del proveedor gratuito. La preparación de una integración oficial debe conservar estas mismas guardas y requerirá instrucciones específicas; esta tarea no inició Fase6 ni habilitó envío de datos reales o mensajes a Meta/WhatsApp.


---

## Histórico íntegro: cierre parcial del01/11/2026

# Corrección funcional de Gemini — cierre parcial verificado

01/11/2026, America/Asuncion. **Fase 6 NO autorizada ni iniciada.** Se completó el recorrido principal de una reserva con Gemini real hasta atención, cobro, estadísticas e historial. La reprogramación también se guardó. **La cancelación real FALLÓ; la corrección final de ese evento tiene regresión local aprobada, pero no una repetición externa aprobada. H01 sobre la revisión final completa sigue pendiente.**

No se reinició la auditoría histórica de 51 casos ni se convirtió su resultado determinista en una validación de Gemini. Los informes anteriores permanecen íntegros.

## Alcance y evidencia

Repositorios de desarrollo: `C:/Proyectos/Barberia_crm_dev/vocero-barberia` y `nea-barberia`. QA exclusivo: Vocero3600/Nea8600, base `barberia_fase5_llm_free_test`, esquema `nea_llm_free`, red `barberia_gemini_qa`. Solo datos sintéticos; sin Meta/WhatsApp real. Evidencias nuevas: `validacion-ia-gratuita/funcional-01/` y su subcarpeta `navegador/`.

Se revisaron los cinco informes solicitados, las evidencias anteriores y el código. `documentos-revisados.json` conserva hashes y secciones. Los estados iniciales, respaldos, hashes finales y Git están en esa carpeta. No se dispone de los prompts/respuestas crudos completos de los dos fallos históricos: la traza temporal anterior se perdió. No se reconstruyen como si hubieran sido observados.

## 1. Respuestas genéricas: causa y corrección

Consultas históricas exactas: «¿Qué servicios tienen?» y «¿Cuánto cuesta corte y barba?», en la conversación `simcv_b0d0da3d4aed436d8b2141bed5cf7b11`, después de una consulta de precio que sí devolvió el catálogo. La evidencia histórica identifica respuestas del proveedor sin tool_calls, seguidas del texto genérico visible. No conserva el contenido original completo de esas respuestas ni el request exacto al proveedor.

La causa comprobable en código es `app/tools.py`, `ToolRuntime.finalize_reply`: en Barbería descarta el texto libre y devuelve `barberia_reply` del turno o un fallback genérico. El runtime se crea de nuevo en cada turno (`app/turn.py`). Por tanto, el modelo podía reutilizar el catálogo del historial sin una herramienta actual y Nea reemplazaba su texto. No hay evidencia de que PostgreSQL devolviera precios incorrectos. La política de salida autorizada era correcta para impedir afirmaciones inventadas, pero faltaba exigir la consulta que la satisface.

Corrección: `app/llm.py` añade `RequiredTools`, que conserva los mismos esquemas y solicita `tool_choice=required`. `app/turn.py` lo usa en Barbería hasta tener un resultado actual autorizado. Si el proveedor ignora la exigencia, no se publica éxito inventado: se deriva con un aviso comprensible de datos no verificados. No se agregaron respuestas asociadas a frases de prueba. La metadata específica de Gemini corregida previamente permanece preservada.

El contexto actual lleva el chasis de `app/prompt.py`, el perfil del negocio y el sistema `barberia_agenda_v1` de `app/turn.py`, más historial y resultados de herramientas de la ronda. La traza nueva registra roles, herramientas disponibles y selección requerida/automática; no contiene claves ni thought_signature. Las doce herramientas son catálogo, profesionales, horarios, disponibilidad, oferta, reservas propias, preparar, intenciones, ejecutar, descartar, aclarar y handoff. No expone cobros ni configuración al modelo.

Repetición visible con backend QA real y `gemini-3.5-flash-lite`:

| Caso | Resultado observado | Estado | Evidencia |
|---|---|---|---|
| ¿Qué servicios tienen? | Barba20.000/20min, Corte45.000/5min, Corte y barba60.000/30min; herramienta catálogo real | APROBADO | 05-catalogo-real |
| ¿Cuánto cuesta corte y barba? | Catálogo real incluyendo60.000/30min, sin fallback genérico | APROBADO | 06-precio-real |
| ¿Qué precios tienen? | Mismos datos actuales consultados nuevamente | APROBADO | 07-variante-precios |

La respuesta sigue enumerando el catálogo entero, incluso al preguntar por un único servicio; es correcta en datos, pero poco específica. No se presenta como una conversación natural completamente resuelta.

## 2. Confirmación visible y transporte

El navegador integrado volvió a quedar esperando al crear una conversación; PostgreSQL sí guardó esa conversación. Esa operación no llama a Gemini. Chromium visible, alternativa previamente autorizada, completó la misma operación y las confirmaciones siguientes con respuestas200. Esto acota el problema al recorrido del navegador/transportes; no demuestra por sí solo la causa interna del bloqueo del navegador integrado.

La interfaz original no tenía plazo máximo para fetch ni para leer JSON. Se añadió `src/lib/solicitud-simulador.ts` y se usa en `src/components/barberia-simulator.tsx`: límite15s para envío y lectura, aviso de resultado incierto, conservación del mismo evento/operationKey, sin reintento automático. Si el POST ya fue aceptado y falla el refresco, no se vuelve a enviar la operación. Cuatro pruebas cubren cabeceras pendientes, cuerpo pendiente,409 y fallo de red.

La creación H01 tenía cero reservas antes del botón. El POST de confirmación respondió200 entre01:47:48.947 y01:47:49.058UTC; el GET posterior también200. La intención `bi_bk_cvydqpznhhm0f7kvm1tl` quedó consumida y guardó exactamente `bk_6n14qus9krk29k20szw2`. `red.json`, `intents.json`, `bookings.json` y capturas08–11 lo respaldan. Un texto «sí» no se usó para autorizarla.

La compilación inicial falló descargando tipografías mediante next/font; el único reintento de compilación terminó correctamente. No se cambiaron fuentes ni dependencias como solución. Imagen QA final: `barberia-dev/vocero:gemini-funcional-20261101`; manifiesto `sha256:06e6ab20f8436324e89c4f144c7060c36737b47b455896720ba5c09933549c50`. Se conservó el contenedor anterior y se arrancó la nueva app con `node server.js`, sin ejecutar el migrador de Vocero.

## 3. Reprogramación: errores reales encontrados

Primer intento: cinco rondas terminaron tras consultar reservas/catálogo/disponibilidad y generar una oferta, sin preparar resumen. `MAX_TOOL_ROUNDS=5` cortaba el recorrido. Se permiten hasta8 rondas solo en Barbería; el límite general sigue5. La prueba local cubre preparar una intención después de varias consultas sin ejecutar ninguna mutación.

Con más rondas, la traza mostró solicitudes concretas inválidas: `from='15:30'`, `to='15:35'` donde se esperan fechas, y `bookingId` sin `expectedVersion`. Tras los rechazos, el modelo omitía la reserva o el servicio al intentar otra oferta. La API de Vocero rechazó esos cuerpos; no se modificó para aceptarlos. Contrato real: `vocero-barberia/src/lib/barberia-reservas.ts`, `consultaReserva` y `ofertaInput`.

Correcciones en `nea-barberia/app/barberia.py`: descripciones explícitas de fechas y versiones; errores estructurados que señalan `barberia_bookings`/`barberia_catalog`; no completar ni inventar versiones; conservar la referencia de cambio durante el turno y rechazar que se omita o se convierta en creación después de un error. La autoridad de identidad, titularidad, versión, disponibilidad y escritura sigue siendo Vocero.

Repetición con esa guardia: Gemini consultó reservas propias/versiones, disponibilidad y oferta; preparó «Cambiar a» y esperó el botón. Tras confirmar, **la misma reserva** `bk_306mplqdp7xuikd8a7cc` pasó del02/11 15:00 a15:30, versión1→2, sin una reserva adicional. La consulta y el mensaje indicaban corte y cualquiera disponible; la asignación Carlos provino de una oferta admitida por Vocero. Capturas19–23 y eventos SQL. **APROBADO en esa revisión.** No se afirma que todas las variantes de preferencia/ambigüedad hayan sido validadas con modelo real.

## 4. Cancelación: fallo pendiente de repetición real

Mensaje: «Quiero cancelar únicamente mi reserva bk_306mplqdp7xuikd8a7cc, la de mañana a las15:30. Mantené intacta mi reserva de hoy a las23:05. Mostrame el resumen de cancelación.» Gemini obtuvo la reserva propia y preparó el resumen correcto. Se pulsó una sola vez Confirmar propuesta.

Sin embargo, en el turno del botón el modelo llamó `barberia_prepare(purpose=cancel, bookingId=..., expectedVersion=2)` en vez de ejecutar la intención confirmada. Se creó otra propuesta, sin cancelar la reserva. Después de un texto repetido y la ronda correctiva de `app/turn.py`, la solicitud59 recibió HTTP400 BadRequestError. Se conservan secuencia, roles, herramientas, argumentos públicos, latencia y estado HTTP; no se capturó el cuerpo del error. **No es posible atribuir ese400 a firmas de pensamiento, al modelo o a un formato específico sin reproducirlo con diagnóstico controlado.**

Resultado: reserva sigue agendada a15:30, versión2; ninguna cancelación ni cobro asociado. La conversación fue derivada de forma segura. Capturas24–26, `metrics-final.jsonl`, `intents.json`, `events.json` y `bookings.json`.

Corrección adicional local: el evento interactivo de confirmación/volver expone únicamente consultar, ejecutar o descartar una intención existente, o handoff. El runtime rechaza preparar otra propuesta aunque el proveedor intente llamar una herramienta no expuesta. Archivos: `app/turn.py`, `app/barberia.py`; pruebas nuevas en `tests/test_respuesta_fundamentada.py`. Esto no ejecuta automáticamente una intención ni sustituye la autorización del backend.

**Regresión local APROBADA; cancelación con Gemini tras esa última corrección: NO EJECUTADA.** Quedaba una sola solicitud externa dentro del máximo conservador y no bastaba para repetir el recorrido completo. No se usó HTTP/SQL para cancelar ni se rehabilitó la IA de una conversación derivada. No se da el fallo por resuelto en ejecución real.

## 5. H01 observado y límite de aprobación

Recorrido principal visible realizado con la revisión anterior a la última guardia de confirmación:

1. Consulta real de servicios y precios.
2. Pedido de corte con Carlos,01/11 23:05; catálogo, disponibilidad y oferta reales.
3. Resumen válido, cero reservas antes del botón y confirmación del canal.
4. Una reserva guardada y visible en Agenda.
5. Asistencia confirmada; se esperó la hora real de la reserva para iniciar.
6. Inicio real23:05:50 y fin23:07:06; Corte de duración planificada5min, atención ficticia finalizada antes de ese plazo con sus horas reales, sin alterar el reloj.
7. Finalizada sin cobrar; después se registró una sola vez un cobro ficticio de45.000PYG en efectivo.
8. Hoy, Semana26/10–01/11 y Mes01–30/11: un corte, un servicio realizado, un cobro válido,45.000ingresos, cero pendientes, dos reservas recibidas, cero cancelaciones y ausencias. Carlos concentra esa actividad.
9. Historial del cliente exacto `ct_fmyd17ba2wvz8ufssozk`: una realizada/pagada y otra agendada/reprogramada sin cobro.

Capturas27–35 y JSON SQL. **Los14 pasos principales quedaron observados en el código ensayado. No se aprueba H01 como validación final de la revisión completa:** se añadió después la guardia del botón, la cancelación falló y falta repetir confirmación/H01 con esa revisión final. No se recomienda Fase6 por una reserva/cobro exitosa aislada.

## 6. Pruebas automatizadas y omisiones

- Vocero: typecheck, lint y1519pruebas en131archivos aprobados; log `vocero-gates.log`. Compilación final aprobada y nueva imagen QA comprobada.
- Nea final: **635aprobadas,0omitidas**, `nea-completo-confirmacion-con-pg.log`. Regresión relacionada final:75aprobadas.
- Las31 omitidas anteriores dependían de `TEST_DATABASE_URL`. Ahora se ejecutaron dentro de la suite con PostgreSQL temporal separado, sin puertos al host y almacenamiento temporal. Solo se crearon/eliminaron bases de fixtures de ese PostgreSQL, nunca bases del dueño ni QA funcional. Los contenedores auxiliares quedaron detenidos.
- Las regresiones incluyen confirmación obligatoria, idempotencia, recuperación tras resultado incierto, titularidad, aislamiento, handoff y caída del proveedor. No se convierten esos resultados automatizados en casos visuales nuevos con Gemini. No se repitieron todas las variantes de51casos históricos en esta tanda.

## 7. Consumo y error del arnés

Autorizaciones recibidas:40+15+8=**63solicitudes máximas**, las8últimas exclusivamente para cancelación. Modelo solicitado/efectivo en respuestas registradas: `gemini-3.5-flash-lite`, mismo proyecto FreeTier sin facturación confirmado por el dueño. No se activó facturación ni se usó otro proveedor.

La primera instrumentación intentó escribir en `/run/qa`, propiedadroot755, mientras Nea usa10001:10001. PermissionError del arnés terminó provocando handoff y pérdida de telemetría de hasta tres solicitudes. Se corrigió solo esa carpeta: propietario Nea y modo700. Se reinició el proceso QA manteniendo luego el contador a partir de la traza, sin restablecerlo a cero. No fue un error del motor de reservas.

Resultado acumulado de esta tarea: **59solicitudes registradas,58respuestas y1HTTP400; hasta3solicitudes previas no verificables; máximo conservador62de63autorizadas.** Tokens registrados501.419entrada/2.953salida; tokens de las no verificables y del400 desconocidos. Costo monetario no informado por la API, no se presenta como costo reportado cero. Latencias de proveedor655–2628ms, excluyen espera entre solicitudes y las múltiples rondas del turno. Sin429/402 observados. RETRIES=0 y SDKmax_retries=0: no hubo repetición de transporte tras un error. La ronda correctiva existente del diálogo por texto repetido sí produjo una solicitud nueva contabilizada como59, con instrucciones diferentes; terminó en400 y no se repitió. Se aplicó separación6,1s, timeout45s y máximo2048tokens porrespuesta.

Clave solo DPAPI→stdin→memoria del proceso Nea; no se imprimió ni se pasó en variables Docker/argumentos/evidencias. Las trazas excluyen claves, tokens de oferta/botón y thought_signature. Se verificó y guardó la traza antes de detener Nea; no se repitió el fallo histórico de extracción tras destruir tmpfs.

## 8. Archivos, Git, Docker y aislamiento

Cambios de esta tarea en Nea: `app/llm.py`, `app/turn.py`, `app/barberia.py`, nuevo `tests/test_respuesta_fundamentada.py`. En Vocero: `src/components/barberia-simulator.tsx`, nuevos `src/lib/solicitud-simulador.ts` y `tests/unit/solicitud-simulador.test.ts`. También se ajustó el arnés QA externo a los repositorios. Respaldos en `funcional-01/antes`; hashes y diff finales en la misma carpeta. No se modificó disponibilidad ni transacciones de Vocero.

Ambas copias de desarrollo siguen en `feature/barberia-integracion-ia`; Vocero HEAD8b3e1b7d7d9c7f124d083be7966f06c77c5503fa, Nea HEAD249d05a78bc114fcef16e8ad8160abda362782ec. Árboles de desarrollo ya tenían cambios de Fase5 y permanecen sucios; `git-antes.json`/`git-final.json` distinguen ese contexto. No hubo commits, push ni cambios de ramas.

Originales OneDrive limpios: Vocero main380ce97eef2150e56ff2d0d3a92ef33883fdb9e4 y Nea main249d05a78bc114fcef16e8ad8160abda362782ec. Etapa2 y servicios ajenos conservados. Base dueño `barberia_dev`:0reservas/0pagos; QA histórico `barberia_fase5_http_test`:18/5, sin cambios; QA Gemini:2reservas/1pago. No se borraron bases ni volúmenes existentes ni se modificaron configuraciones reales del dueño.

Al cerrar: Nea Gemini y auxiliares de tests detenidos; Vocero3600 disponible con datos sintéticos. QA3500/8500 y Etapa2 no se detuvieron. Estado final en `docker-final.txt`.

## 9. Recomendación y siguiente verificación

**No avanzar a Fase6 ni presentar Gemini como motor conversacional validado por completo.** Puede consultar catálogo y crear/reprogramar reservas con seguridad cuando el contrato está bien acotado, pero esta tanda también probó pérdida de contexto, agotamiento de rondas, nuevas propuestas durante una confirmación y un400 de causa todavía indeterminada. El backend evitó operaciones incorrectas y no se atribuye el problema a disponibilidad PostgreSQL.

La revisión final requiere una tanda externa acotada y autorizada para: repetir la cancelación con la guardia nueva, capturar de forma depurada el cuerpo del400 si reaparece, confirmar que un botón nunca reoferta, y repetir H01 sobre el mismo código final. Aún faltan variantes reales de identidad, ambigüedad, manipulación y confirmaciones repetidas; sus pruebas locales están aprobadas, pero no se las etiqueta como ejecutadas con Gemini. No se cambió automáticamente de proveedor ni hay evidencia suficiente para concluir que otro modelo gratuito arreglaría por sí mismo estos defectos de integración. No se autorizó ni inició WhatsApp real.
