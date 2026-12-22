# Correcciones finales F1–F5 — CIERRE 01/11/2026

## Causas y cambios aplicados

- **G04/contexto:** el proveedor determinista leía solo el último mensaje; el historial de Nea y la disponibilidad del backend existían. Ahora resuelve selecciones parciales del hilo y puede anclar fecha/hora en la intención del backend, sin convertir al profesional asignado en preferencia. Cualquiera elimina la preferencia concreta; vuelve a consultar/ofertar en Vocero. Si el hilo truncado no permite recuperar la preferencia, pide aclararla. Se reforzó la instrucción común para el LLM; no se modificó el motor de disponibilidad.
- **G12/persona:** la lista del simulador no reconocía la frase literal y la política común dependía de la decisión del modelo. El turno Barbería común reconoce pedidos explícitos habituales antes del LLM, guarda el entrante, responde por CRM y deriva usando el handoff existente. Conserva el hilo. Negaciones y simples preguntas de identidad no fuerzan derivación.
- **G14/proveedor:** el turno común agotado hacía silencio+handoff. Ahora Barbería emite un acuse fijo seguro y deriva. Si hubo ejecución potencial, consulta intención/resultado propio por identificador. Una respuesta perdida se consulta antes de repetir el mismo comando; una intención consumida se recupera por GET sin otro POST. Si no puede verificar, no afirma éxito ni repite a ciegas. El comportamiento legacy de otros perfiles se conserva.
- **A02/Horarios:** se reemplazó el anuncio de reservas en una fase futura por la explicación de consulta de disponibilidad y reservas desde Agenda.

Archivos de producto/pruebas modificados o nuevos:

1. `vocero-barberia/src/components/settings/horarios-client.tsx`
2. `nea-barberia/app/barberia_dialogo.py` (nuevo)
3. `nea-barberia/app/barberia_simulator.py`
4. `nea-barberia/app/barberia.py`
5. `nea-barberia/app/turn.py`
6. `nea-barberia/tests/test_correcciones_auditoria.py` (nuevo)

Respaldos anteriores, hashes actuales y diff de esta sesión están en la carpeta de evidencias, separados de los repositorios. Las correcciones están aplicadas; los auxiliares de aplicación no deben repetirse.

## Pruebas efectivamente ejecutadas

| Comprobación | Resultado observado |
|---|---|
| Vocero typecheck y lint | Pasaron |
| Vocero Vitest |1515 aprobadas,130 archivos |
| Vocero PostgreSQL F5 |25 aprobadas en barberia_fase5_test; sin reinicializar QA manual |
| Nea suite completa sobre código definitivo |589 aprobadas,31 omitidas por falta de TEST_DATABASE_URL en esa corrida |
| Nea PostgreSQL en corrida separada |Las31 omitidas pasaron; fixtures crearon/retiraron solo bases temporales nea_test_* |
| Regresiones Nea relacionadas finales |60 aprobadas, incluyendo38 casos nuevos; son subconjunto/solapamiento con las suites anteriores, no sumar como60 casos adicionales |
| Build Vocero y Nea |Pasaron; imágenes locales aplicadas únicamente a QA |
| Cuatro fallos en navegador visible |Reproducción previa y resultados corregidos observados, con capturas |
| Confirmación/idempotencia |Sí escrito no reserva; doble clic y respuesta de red perdida+reintento conservaron una sola operación |
| Identidad/handoff |C no consultó ni preparó cambios/cancelación sobre reserva activaB; B sí consultó y cambió la propia. Pedido literal persona, asesor y alguien derivaron; negación/pregunta de identidad no |
| Ambigüedad/inexistentes/manipulación |Sin reservas inventadas ni modificación indebida observada |

Se usaron dobles de proveedor y el simulador determinista. No equivalen a evaluar comprensión/calidad, latencia o consumo de un LLM real.


## Cierre verificado — 01/11/2026, America/Asuncion

La reanudación se limitó a verificar el pendiente y cerrar evidencias/documentación. No añadió cambios de código ni operaciones de negocio. La comprobación de hashes confirmó exactamente el código probado antes de la pausa. Las suites descritas se ejecutaron el31/10; no se presentan como nuevas ejecuciones del01/11.

**A02, G04, G12 y G14: APROBADOS tras corrección. H01: APROBADO en QA determinista.** La matriz acumulada queda en51 APROBADOS,0 FALLIDOS,0 BLOQUEADOS,0 NO EJECUTADOS para sus criterios definidos. Se conservan los47 resultados previos, con regresiones relacionadas y repetición de H01; no se afirma haber repetido desde cero los51 casos.

### Evidencia reproducible de las correcciones

1. **A02:** abrir Ajustes→Horarios; ahora informa que allí se consulta disponibilidad y las reservas se hacen desde Agenda. Capturas antes-D-horarios.png y despues-D-horarios.png.
2. **G04:** pedir Corte/Carlos04/11/2026 15:00; bloquear Carlos15–15:30; responder «Con cualquiera está bien». Se conservan Corte45.000/5min, fecha y hora; el backend ofrece Diego. Un «Sí» escrito no autoriza ejecución. Nueva propuesta+botón, respuesta de red descartada y reintento del mismo evento producen una sola reserva bk_xwhsyovkcp752qhgug1e; posterior cancelación mantiene ID. Bloqueo retirado con motivo. Evidencias antes-A-contexto.png, despues-A-cualquiera.png, confirmacion-texto-no-autoriza.png, respuesta-perdida.png, idempotencia-reintento.png, A-cancelada.png y QA-bloqueo-retirado.png.
3. **G12:** con propuesta sin confirmar, «Quiero hablar con una persona» genera acuse, estado humano, envío automático deshabilitado y propuesta revocada, conservando hilo. «Necesito un asesor» y «Pasame con alguien» también derivan. Pregunta de identidad y negación no fuerzan handoff; esto no certifica calidad de la respuesta de identidad. Evidencias antes-B-persona.png, despues-B-persona.png, B-propuesta-previa.png, B-equivalente-asesor.png, B-equivalente-alguien.png.
4. **G14:** «timeout proveedor» y «fallo proveedor» muestran acuse comprensible, sin confirmar reserva, y derivación. Respuesta perdida+reintento fue observada desde UI; fallo del LLM después de guardar y consulta por ID/idempotencia se verificaron con dobles automatizados, no con un proveedor externo. Si no se recupera el resultado, no hay repetición ciega. Evidencias antes-C-proveedor.png, despues-C-proveedor.png, C-fallo-equivalente.png y tests/test_correcciones_auditoria.py.

### H01 y cierre de la ficha pendiente

Reserva bk_l8pk65xyw91dw5idnffk: Nea B→Corte/Diego31/10 00:30→botón→Agenda→asistencia→inicio→finalización real00:32:55→efectivo45.000 con doble clic sin duplicación→estadísticas→ficha. Segundo turno bk_m0w7we5bx3eji1t85uyd:06/11Diego10→Carlos11→cancelado, mismo ID e historial de tres eventos; identidadC no lo pudo operar mientras estaba activo.

El01/11 se abrió de nuevo, en navegador integrado **visible**, la ficha exacta /contacts/ct_axywp7kzjbongfed4stx: muestra Corte/Carlos06/11 11:00 **Cancelada/Sin cobro registrado** y Corte/Diego31/10 00:32:55 **Realizada/Cobro45.000**. Evidencia H-ficha-recarga-2026-11-01.png y reanudacion-2026-11-01.json. Se cierra la comprobación pendiente. La causa de la fila ausente en la navegación anterior **no quedó determinada**; no se atribuye a caché sin pruebas ni se corrigió código para este punto. Si reaparece, registrar incidencia de actualización de ficha.

Totales visibles guardados del31/10: Hoy1 servicio/1 corte/45.000/1 cobro/0 pendientes/3 recibidas/2 cancelaciones. Semana26/10–01/11 y octubre:5 servicios/4 cortes/170.000/4 cobros vigentes/1 pendiente/13 recibidas/6 cancelaciones/1 ausencia. Conciliación125.000 anteriores+45.000 nuevos. Ver estadisticas-visibles.json y H-estadisticas-Hoy/Semana/Mes.png. Estos son los períodos observados el31/10, no se reinterpretan como Hoy del01/11.

### Integridad, Git y Docker

estado-cierre.json y registros-qa-final.json confirman:1.263 fuentes anteriores comparadas, exactamente4 existentes cambiadas y2 nuevas; hashes iguales a la pausa; Nea desplegado coincide con fuentes.14 filas previas de Agenda y4 pagos previos conservados campo por campo. QA final18 filas/5 pagos lógicos,4 vigentes por170.000,5 atenciones realizadas,0 pagos lógicos duplicados y0 solapes activos incompatibles; ambos bloqueos retirados.

barberia_dev mantiene0 reservas/0 pagos/4 profesionales/3 servicios y los mismos conteos de credenciales. Es una comprobación de conteos, no un hash completo de toda esa base. Ninguna escritura de esta tarea se dirigió allí. QA3500/8500 usa barberia_fase5_http_test/esquema nea_fase5, sin claves LLM externas. La apertura sábado00:00, Corte45.000/5 y Diego activo son configuración ficticia QA conservada para reproducir H01.

Al retomar, Docker estaba apagado. Se inició Docker Desktop, que recuperó automáticamente contenedores según sus políticas existentes, incluidos Etapa2 y otros ajenos. No se crearon ni borraron contenedores, bases o volúmenes en esta reanudación. En Etapa2 se comprobaron mismos IDs e imágenes y estado healthy; **su hora de inicio cambió por el reinicio del motor**, por lo que no se afirma uptime continuo. QA queda healthy; desarrollo3400/8400 y auxiliares de tests siguen detenidos. Las imágenes QA previas se conservan en contenedores detenidos. No se alteró configuración Docker en la reanudación. En la sesión de corrección sí se construyeron/desplegaron imágenes QA y los fixtures probaron migraciones existentes en bases temporales; no se crearon migraciones nuevas.

Ambas copias dev siguen en feature/barberia-integracion-ia, con cambios Fase5 preexistentes conservados y estas seis rutas añadidas/modificadas. Vocero HEAD8b3e1b7d7d9c7f124d083be7966f06c77c5503fa; Nea HEAD249d05a78bc114fcef16e8ad8160abda362782ec. No están limpias; detalle exacto y staging en estado-cierre.json. Originales OneDrive siguen main/limpios: Vocero380ce97eef2150e56ff2d0d3a92ef33883fdb9e4 y Nea249d05a78bc114fcef16e8ad8160abda362782ec. Sin commits, ramas nuevas ni push.

### Riesgos restantes y recomendación

Las observaciones previas de alternativas que contradicen el selector y origen de Nea mostrado como Manual/Legado siguen abiertas, fuera de estas cuatro correcciones. Los umbrales/reglas de lenguaje requieren evaluación real: reconocer expresiones habituales no cubre todas las formulaciones posibles. El prompt y las guardas comunes conservan autoridad del backend, confirmación, titularidad y recuperación por identificador; el simulador no certifica que un LLM real las use correctamente en todas las conversaciones. Tampoco se certifican latencia, costos, reintentos de un SDK externo, entrega efectiva de WhatsApp ni operación de un equipo humano.

**Recomendación: autorizar primero una prueba controlada con un modelo real en QA, con alcance y presupuesto definidos por el usuario; todavía no iniciar Fase6/Meta/WhatsApp real.** No se ejecutó un modelo pagado, no hubo mensajes reales y no se implementaron planes ni interruptor Manual/IA activa. La tarea de corrección queda cerrada; se espera la decisión del usuario.

Evidencias: evidencias-revision-manual-2026-10-30/correcciones-finales-2026-10-31.48 capturas en total, traza.zip depurada de la sesión previa, logs de suites/builds, respaldos, hashes, diff y estados JSON. El borrador de pausa queda conservado como evidencia histórica.
