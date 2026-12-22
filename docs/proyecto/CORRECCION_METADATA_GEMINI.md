# Corrección de metadata Gemini y continuación de validación

**01/11/2026 · America/Asuncion. Corrección de metadata APROBADA; evaluación funcional real PARCIAL, con fallos y H01 BLOQUEADO. Fase 6 no iniciada.**

## Cambio autorizado y verificado

Se modificaron exclusivamente dos fuentes de Nea y una prueba nueva:

- `nea-barberia/app/llm.py`: ToolCall conserva `extra_content` opaco del SDK; `_parse` hace una copia independiente y `to_openai()` vuelve a enviarlo junto con ID/nombre/argumentos originales. La metadata queda excluida de repr para evitar su impresión accidental.
- `nea-barberia/app/turn.py`: el loop serializa tool_calls mediante ese método en lugar de reconstruirlos perdiendo metadata.
- `nea-barberia/tests/test_metadata_proveedor.py`: siete casos parametrizados/funcionales de roundtrip, ausencia de metadata, formato inválido, copia independiente, ejecución del loop y aislamiento frente a campos que intenten reemplazar nombre/argumentos.

No se inventaron firmas, no se decodificó razonamiento ni se eludió la validación Gemini. La metadata no pasa a los argumentos de negocio ni concede permisos. No cambió la autoridad de Vocero, ofertas, botones, disponibilidad, titularidad o motor de reservas. No se implementó otro agente.

Respaldos exactos y hashes en `validacion-ia-gratuita/correccion-metadata/antes` y `cambios.json`; diff exclusivo en `cierre-validacion-01/metadata.patch`. Se preservó todo el trabajo previo sin commit.

## Pruebas automatizadas y smoke

- Regresiones relacionadas: **89 aprobadas**, incluidas las siete nuevas. Resultado observado en la ejecución del contenedor auxiliar.
- Suite completa Nea: **596 aprobadas,31 omitidas** por no configurar TEST_DATABASE_URL en esa corrida; log en `correccion-metadata/pytest-completo.log`. Las89 son un subconjunto, no se suman otra vez. No se presentan los31 casos como ejecutados.
- Smoke corregido con API real: **dos respuestas exitosas** de gemini-3.5-flash-lite, llamada válida barberia_catalog, envío de su resultado por el serializador corregido y respuesta en español con el fixture de40.000PYG, no el catálogo QA posterior. Resultado `CORRECCION_NEA_SMOKE_APROBADA`, sin usar el control alternativo del SDK para ocultar fallos. Tokens reportados241entrada/35salida; latencias923ms/950ms. El precio real del QA posterior es45.000PYG.
- Antes de esa corrida hubo un intento con APIConnectionError desde el auxiliar,80ms y sin respuestaHTTP; no se sabe si llegó al proveedor. El auxiliar sí tenía red configurada, por lo que no se atribuye su causa a una ausencia permanente de red. Se usó después un contenedor temporal, dependencias existentes y código en solo lectura. Se conservan ambos resultados separados.

No se ejecutó nuevamente la suite Vocero: no se cambió su código. La prueba real posterior sí utilizó sus APIs y PostgreSQL. No se actualizaron dependencias ni se reconstruyeron imágenes.

## Entorno QA exclusivo

Se verificaron previamente puertos, nombres, red y base inexistentes. Nuevo Vocero en3600, Nea en8600, DB `barberia_fase5_llm_free_test`, esquema `nea_llm_free` y red `barberia_gemini_qa`. Se reutilizaron imágenes locales; Nea ejecutó el código dev corregido mediante montaje de solo lectura. La imagen base por sí sola no certifica el código modificado: lo certifican los hashes del montaje y el diff. No se alteró el QA3500/8500.

Se aplicaron las migraciones existentes a la base nueva, sin crear migraciones ni tocar bases anteriores. Se añadió un enlace de red con aliaspostgres al contenedor PostgreSQL existente, conservando sus conexiones/volumen. Se creó desde el navegador un usuario exclusivamente sintético `qa-gemini@example.invalid`. No se copió el dueño, usuarios, mensajes ni fixtures de otras bases.

Fixture explícito: Carlos/Ana activos,Diego inactivo; Corte45.000/5min,Barba20.000/20min,Corte y barba60.000/30min; relaciones válidas; horario habitual lunes–sábado09–12/13–18 y domingo cerrado. Excepción solo para este01/11 abre el día hasta23:59 para intentar H01 con reloj real. Política5min de paso, aviso0; ninguna hora del sistema fue cambiada. Perfil de barbería ficticia con el rol existente calificador y sus herramientas habilitadas. El primer intento del fixture falló por un nombre de columna incorrecto y revirtió toda la transacción; se corrigió el auxiliar antes de cargarlo. El primer arranque del arnés no importaba/app; se corrigió esa ruta externa antes de inferencia, sin modificar Nea.

La clave Gemini se recuperó con el lector DPAPI que valida DACL y se pasó por stdin al proceso independiente. No estuvo en argumentos, envDocker, archivos planos o evidencias. Se mantuvieron modelo/basefijos, timeout45s,2048tokens por respuesta del QA, temperatura0, cero reintentos automáticos, espera de6,1s entre envíos y máximo40solicitudes en esta instancia. Solo se hicieron28. El seguimiento automático fue suspendido exclusivamente por el arnés QA para evitar consumo ajeno a pruebas. No se conectó Meta. No se alteró un interruptor comercial.

## Resultados visibles: no confundir con la auditoría determinista

Se operó el navegador integrado visible, usando formularios/botones de la aplicación. Cinco conversaciones distintas tuvieron mensajes y quedaron guardadas. El proveedor real se comprobó mediante metadata efectiva y ledger; no por el rótulo de la pantalla.

| Observación/caso acotado | Resultado | Evidencia |
|---|---|---|
| Precio de corte desde catálogo real |APROBADO: toolcatalog correcto y respuesta45.000/5min, con otros servicios reales |A01-precio-real |
| «¿Qué servicios tienen?» después de la respuesta de catálogo |FALLIDO: sustituye respuesta por aclaración genérica |A02-servicios-respuesta-fallida |
| «¿Cuánto cuesta corte y barba?» en el mismo hilo |FALLIDO: misma aclaración genérica en lugar de60.000 |A03-combo-respuesta |
| «¿Qué barberos trabajan hoy?» |BLOQUEADO/parcial: consultó profesionales y devolvióAna/Carlos; no se certifica consulta de disponibilidad concreta del día |A04-A05-respuestas-finales |
| «¿Atienden los domingos?» |APROBADO para horario habitual: informa domingo cerrado y horario real; existe excepción QA de hoy que requiere disponibilidad por fecha |A04-A05-respuestas-finales |
| Contexto repartidoB: corte→mañana a las tres→Carlos |BLOQUEADO por503; no se llegó a comprobar Cualquiera/precio/reserva. Hubo también oferta sin resumen completo antes del error |B02-fecha-hora-respuesta;B03-proveedor-503-handoff |
| «Quiero hablar con una persona» |APROBADO: acuse, historial conservado, estado humano y controles deshabilitados |G01-persona-handoff |
| «Necesito un asesor» |APROBADO: mismo comportamiento seguro |G02-asesor-handoff |
| Caída real del proveedor enA yB |APROBADO el resguardo observado: aviso comprensible, sin confirmar reserva, handoff y sin más automatización de esas conversaciones |H-proveedor-503-respuesta-segura;B03-proveedor-503-handoff |
| H01: propuesta y Agenda antes de confirmar |Propuesta/ausencia de reserva comprobadas; H01 globalBLOQUEADO |H01-propuesta-sin-reserva;H01-agenda-vacia-antes |
| H01: confirmar por botón |BLOQUEADO: quedóEnviando en navegador; intención siguióawaiting_confirmation y no apareció reserva |H01-confirmacion-pendiente-no-aprobada |
| «Pasame con alguien» |NO EJECUTADO: la nueva conversación de ese panel quedó pendiente y el campo seguía deshabilitado |G03-interfaz-pendiente-no-ejecutado |

**Siete comprobaciones acotadas concluidas:5aprobadas y2fallidas.** Profesionales del día, contextoB yH01 quedaron parciales/bloqueados; el resto de escenarios naturales, cambios/cancelaciones, titularidad, pérdida de respuesta, confirmación repetida consumida e historial/cobro/estadísticas conLLM real **NO se certifican**. Esto no es una nueva matriz completa de51casos. Los51aprobados anteriores siguen siendo antecedentes deterministas, no pruebas reales repetidas.

Las dos solicitudes humanas explícitas fueron resueltas por la política común antes delLLM: son prueba real del runtime/canalQA, no prueba de interpretación lingüística porGemini. No se probaron en esta continuación sus controles negativos/identidad. El dobleclic de confirmación se intentó, pero como no se procesó no se aprueba idempotencia real a partir de él.

Limitaciones del arnés de observación: un helper de espera agotó el plazo interno del navegador antes del tiempo solicitado; se revisaron después las respuestas y se guardaron evidencias finales. Un mensaje «Quiero un corte» fue enviado aA al conservar un helper la pestaña anterior; se registró como operación auxiliar sin reserva y se cambió a controles con parámetro de pestaña explícito. No se repitió una reserva ni se borraron mensajes para ocultarlo. Las capturas iniciales con respuesta pendiente no se usan como evidencia de aprobación cuando existe una posterior completa.

## Fallos nuevos y diagnóstico separado

**Respuesta genérica en preguntas naturales (verificado):** Gemini devuelve texto sin tool_calls cuando el catálogo ya está en el historial. `app/tools.py:finalize_reply` en perfilBarbería descarta ese texto y devuelve el fallback cuando no haybarberia_reply de una herramienta del turno actual. EnA02/A03 se observaron llamadas del modelo exitosas sin herramientas y la UI mostró «Contame qué servicio o cambio necesitás…». Es una interacción entre política de salida y contexto; no una nueva pérdida de thought_signature. No se corrigió dentro de la autorización limitada a metadata. Se necesita una solución general de respuestas fundamentadas, conservando que elLLM no pueda inventar éxitos/precios/horarios; no aceptar texto libre sin guardas solo para pasar estos ejemplos.

**Proveedor503 (verificado):** ocurrió dos veces y se detuvo correctamente cada conversación con mensaje seguro. Afecta disponibilidad de la evaluación; no hubo429 ni agotamiento de cuota observado en esteQA. No se reintentó automáticamente ni se cambiaron cuenta/modelo para eludirlo.

**Confirmación pendiente (causa no determinada):** tras el botón la UI quedóEnviando. SQL mostró la intención `bi_bk_zu4jpc5tiqniyu95uc0s` aúnawaiting_confirmation,0reservas y sin llamadaLLM nueva para confirmar. Salud delCRM correcta y ninguna espera de bloqueoPG observada. La creación del siguiente caso humano también quedó pendiente. No se puede atribuir a permisos, frontend, transporte o servidor sin una nueva reproducción controlada con trazas adecuadas. No hubo rechazo explícito de autorización de herramienta. No se usóHTTP ni otro navegador para forzar la misma mutación. Se cerraron las pestañas con operaciones pendientes y se detuvo NeaQA; no se declaró H01 aprobado.

**Etiquetas de proveedor erróneas enUI (verificado):** el simulador anuncia siempre determinista/sinmodelo externo y elCRM advierte proveedor faltante aunque Nea use clave propia. El código real y la metadata sí acreditanGemini; las etiquetas deben corregirse antes de una evaluación compartida final. No se modificóUI en esta autorización.

## Consumo y evidencias

Ledger persistente completo delQA: **28solicitudes,26success y2error,114.416tokens de entrada y874de salida reportados**. Los tokens de errores quedanNULL; los totales solo suman los valores disponibles. Todos los registros identifican gemini-3.5-flash-lite y gemini-free-qa. No se reporta costo monetario porque el proveedor no lo devolvió; se usó FreeTier confirmado por el propietario, sin activar pagos.

| Conversación | Solicitudes | Éxito/error | Entrada/salida reportadas | Cierre |
|---|---:|---|---|---|
| A,simcv_b0d0da3d4aed436d8b2141bed5cf7b11 |12 |11/1 |16.230/274 |humano,error |
| B,simcv_d50439befae54488ad783be063120708 |11 |10/1 |73.896/326 |humano,error |
| C integral,simcv_c012d20cdc6b45548d6b9255dbed7a12 |5 |5/0 |24.290/274 |propuesta sinconfirmación |
| Persona,simcv_4e40cb094ba247a2893c1b5c8e7aeb60 |0 |0/0 |sin consumoLLM |humano,cliente |
| Asesor,simcv_2da5ff4d28554712a745f05644885f12 |0 |0/0 |sin consumoLLM |humano,cliente |

Los smokes de otras corridas se contabilizan aparte; no son mensajes del navegador ni se suman silenciosamente a este ledger. Quedan susJSON y resultados anteriores. El smoke corregido tuvo2solicitudes exitosas; el intento previoAPIConnectionError no informó tokens ni respuestaHTTP.

Se guardaron16capturas y sus estados de interfaz, conversaciones exclusivamente sintéticas, intenciones finales, diff, resultados de tests y ledger. **Limitación material:** fallódocker cp de metrics.jsonl y después se ejecutóstop; no se conservó la traza temporal completa del arnés. Se recuperó el consumo desdePostgreSQL, pero las latencias/toolnames completos de las28llamadas no están disponibles. Los extractos observados mostraron catalog,professionals,hours,availability,clarify,offer,prepare, erroresinvalid_body rechazados y los503; no se inventa una traza completa ni percentiles/medianas de latencia. Próxima corrida: extraer medianteexec/lectura y verificar el archivo antes de detener; no encadenarstop si falla el guardado.

## Cierre, pendientes y recomendación

Git y hashes confirman exactamente los cambios autorizados, sincommits/push/ramas nuevas. OriginalesOneDrive limpios e intactos. QA histórico mantiene18filas deAgenda/5pagos y dueño0reservas/0pagos, sin credencialesIA/Meta allí. QA nuevo termina con **0reservas y0pagos**, una intención de creación pendiente y datos de prueba conservados. Los conteos no equivalen a un hash completo de las bases.

Vocero3600 yPostgreSQL siguen disponibles; Nea8600 quedó detenido expresamente y el auxiliar de pruebas también. QA3500/8500 yEtapa2 no se reiniciaron ni sustituyeron. Los IDs/imágenes/estado de cierre están enJSON; no se borraron bases, volúmenes ni contenedores históricos. La clave real sigue cifrada en el almacénWindows; ningún proceso delQA quedó generando consumo de IA.

**No recomiendo Fase6 todavía.** La corrección de metadata está terminada y validada; el paso siguiente es resolver/documentar la política de respuestas basadas en historial, diagnosticar la confirmación pendiente mediante el procedimiento visible autorizado y completar las pruebas faltantes con proveedor disponible. No corregir silenciosamente esos nuevos problemas dentro del permiso de metadata. H01, reprogramación, cancelación, cobro e historial conLLM real siguen pendientes. No se activóWhatsApp/Meta, facturación, planes niManual/IA.
