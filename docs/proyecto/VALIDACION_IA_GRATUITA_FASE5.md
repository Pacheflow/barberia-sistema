# Cierre de Fase 5 — estado vigente aprobado

**02/11/2026 · America/Asuncion · FASE 5 APTA PARA PREPARAR FASE 6. H01 APROBADO.** No se activó ni inició WhatsApp real.

La cancelación pasó con **Gemini real, gemini-3.5-flash-lite**. Se verificaron reserva propia, resumen/botón, permanencia activa antes de confirmar, una sola cancelación persistida, Agenda, historial y liberación del horario. La pérdida controlada de respuesta y el reenvío del mismo evento recuperaron el resultado sin otra operación ni nueva inferencia. Una referencia ajena fue rechazada y permaneció intacta.

Se completó un nuevo recorrido de atención, cobro ficticio de **Gs. 45.000**, estadísticas e historial. Tras los últimos ajustes se repitió con código estable otra cadena completa de **crear → reprogramar → cancelar**, conservando la misma referencia. No se aprueba H01 por una cancelación aislada. Detalle y límites metodológicos: [CORRECCION_FUNCIONAL_GEMINI.md](CORRECCION_FUNCIONAL_GEMINI.md).

Se corrigieron únicamente tres aspectos de Nea: descarte idempotente de propuestas ya inactivas; formato de retroalimentación que Gemini rechazaba con400; cierre del turno con la respuesta terminal verificada para impedir que otra generación la contradiga. Las guardas de identidad, botón, titularidad, idempotencia y transacciones permanecen. El aviso de IA se diagnosticó, pero no se modificó: solo consulta credenciales del CRM e ignora la configuración externa de Nea.

**Nea: 650 pruebas aprobadas, 0 omitidas** con PostgreSQL de pruebas aislado. Vocero sin cambios en esta corrida; sus 1519 pruebas aprobadas corresponden a la validación anterior, no a una ejecución nueva hoy.

Tanda autorizada: **66 solicitudes, 64 respuestas y 2 errores iniciales** (timeout y400 diagnosticado). Tokens conocidos 287.928 entrada/2.645 salida; los tokens fallidos y el costo monetario no informados permanecen desconocidos. Sin402/429 ni reintentos de red. Mismo proyecto Free Tier sin facturación confirmado por el propietario. Ninguna sustitución por proveedor determinista.

Integridad: cada cancelación tiene una fila física, un comando y un evento; cero solapamientos. Atención/cobro anteriores y reserva de control ajena sin cambios. Dueño 0/0; QA histórico 18 reservas/5 pagos, sin cambios; QA Gemini termina 5 reservas/2 pagos. Hoy/Semana: 1 servicio,1 cobro 45.000,3 reservas recibidas,2 cancelaciones; Mes: 2 servicios,2 cobros 90.000,5 reservas recibidas,2 cancelaciones. Sin pendientes de cobro ni ausencias.

**Nea real y auxiliares quedaron detenidos** después de guardar la traza. Web QA3600 disponible; originales y Etapa2 conservados; árboles de desarrollo con cambios sin commit. Sin commits/push/Meta ni implementación de Fase6.

Evidencias: `validacion-ia-gratuita/cierre-cancelacion-20261102/` (capturas y estados, métricas, SQL, integridad, fuentes oficiales, Git/Docker, diff y respaldos). Los resultados anteriores se conservan íntegros debajo. La recomendación permite preparar una prueba oficial posterior bajo instrucciones nuevas; no autoriza enviar datos reales ni mensajes a WhatsApp.

---

## Histórico íntegro anterior al cierre del 02/11/2026

# Validación funcional Gemini — estado vigente parcial

**01/11/2026 · America/Asuncion. No iniciar Fase6.** Respuestas genéricas corregidas y repetidas con datos reales. Reserva y reprogramación comprobadas con Gemini. El recorrido principal llegó a atención, cobro ficticio45.000PYG, estadísticas e historial en navegador visible.

**Cancelación real FALLIDA. H01 sobre la revisión final NO APROBADO:** el modelo volvió a preparar una propuesta tras el botón y después recibió400. La protección adicional de confirmación pasó regresión local, pero falta repetirla con Gemini y volver a comprobar H01 sobre ese código final. El cuerpo del400 no se capturó; su causa específica continúa no verificada.

Suite final Nea: **635aprobadas,0omitidas**, incluidas las31PGantes omitidas. Vocero: **1519aprobadas**, typecheck/lint y compilación final aprobados. No se modificó disponibilidad ni transacciones PostgreSQL.

Tanda autorizada40+15+8=63máximas:59solicitudes registradas,58respuestas y1error400; hasta3anteriores no verificables por permisos de la trazaQA. Máximo conservador62de63. Tokens registrados501.419entrada/2.953salida; restantes/costo monetario desconocidos. Mismo Gemini FreeTier sin facturación confirmado por el propietario; ninguna activación de pago.

QA Gemini termina2reservas/1pago: una realizada/pagada y otra reprogramada/agendada sin cancelar. Dueño0/0 e histórico18/5 sin cambios. **Nea de IA real y auxiliares detenidos**, trazas persistidas; originales y Etapa2 conservados. Sin commits/push/Meta/WhatsApp real.

Detalle, causas verificadas y límites: [CORRECCION_FUNCIONAL_GEMINI.md](CORRECCION_FUNCIONAL_GEMINI.md). Evidencias: `validacion-ia-gratuita/funcional-01/`, capturas/estados en `navegador/`, suites, métricas, SQL, Git, Docker, respaldos y hashes. No se cuenta la auditoría determinista histórica como una nueva auditoría Gemini.

La próxima verificación necesita autorización externa acotada: cancelación con la guardia final, diagnóstico depurado del400 si reaparece y H01 completo con la revisión final. No se cambia de proveedor ni se inicia Fase6 automáticamente.

---

## Histórico íntegro previo a esta corrección

# Validación de IA gratuita — cierre parcial vigente

**01/11/2026 · Corrección de metadata Gemini APROBADA. Validación funcional real PARCIAL: fallos de conversación y H01 BLOQUEADO. Fase6 no iniciada.**

La clave ya está guardada y sus permisos y acceso se verificaron. Se utilizó realmente gemini-3.5-flash-lite medianteGemini DeveloperAPI en un proyectoFreeTier sin facturación vinculada, confirmado por el propietario. No hacen falta más claves para retomar este proveedor.

Se corrigieron solo app/llm.py, app/turn.py y se añadió tests/test_metadata_proveedor.py enNea.89regresiones relacionadas y596pruebas completas aprobadas;31casosPG omitidos en esa corrida. El smoke real corregido pasó sus dos solicitudes, sin el control alternativo que antes conservaba el mensaje delSDK.

QA exclusivo3600/8600, basebarberia_fase5_llm_free_test, esquema nea_llm_free, sin copiar datos previos. En navegador visible se comprobaron catálogo real, horario habitual, derivaciones humanas y respuesta segura a dos503. Se detectaron dos respuestas genéricas incorrectas al reutilizar conocimiento del hilo; no se corrigieron automáticamente. La propuesta deH01 fue real y todavía no había reserva; su confirmación quedópendiente en el navegador y no se guardó como confirmada. H01NO APROBADO.

Resumen de observaciones acotadas:5APROBADAS,2FALLIDAS; profesionalesdel día, contextoB yH01 parciales/bloqueados. No es una matriz completa de la evaluación. El resto de casos sin ejecutar se detalla en el informe. Los51casos previos siguen siendo una auditoría determinista histórica, no51pruebas conLLM real.

Consumo persistido de las cinco conversacionesQA:28solicitudes,26respuestas y2errores;114.416tokens de entrada y874de salida reportados. Se usaron solo datos sintéticos. Tokens de errores y costo monetario porrespuesta no informados se conservan como desconocidos. No se activó ningún pago, recarga o modelo con tarifa de pago.

NeaQA real y el auxiliar de tests quedaron detenidos para evitar consumo posterior. Vocero3600 yPostgreSQL permanecen; QA3500/8500, dueño yEtapa2 se conservaron. Nueva base termina0reservas/0pagos; ningúncommit/push. Falló la copia de la traza temporal completa; el ledger sí se recuperó íntegro y las latencias faltantes no se inventan.

Detalle de cambios, resultados, causas, evidencias y límites: [CORRECCION_METADATA_GEMINI.md](CORRECCION_METADATA_GEMINI.md). Evidencias: validacion-ia-gratuita/correccion-metadata/cierre-validacion-01. Se conservaron16capturas, sus estados, conversaciones sintéticas, intenciones, consumo, hashes y diff.

**Recomendación: no iniciarFase6.** Antes de otra evaluación final, corregir con alcance explícito la política de respuestas fundamentadas, diagnosticar la confirmación pendiente y completar las pruebas visibles de confirmación, contexto, reprogramación/cancelación, titularidad eH01. El siguiente trabajo no requiere volver a crear las claves ni reiniciar la auditoría desde cero.

---

## Informes anteriores íntegros — HISTÓRICO

# Gemini gratuito — primera pasada y fallo de compatibilidad identificado

**01/11/2026 · America/Asuncion · Clave válida / modelo real comprobado / continuación con Nea BLOQUEADA por fallo reproducido.** Este es el estado vigente; los registros anteriores se conservan íntegros debajo como historial.

## 1. Qué se comprobó realmente

El propietario guardó la clave Gemini y confirmó expresamente que el proyecto aparece Free Tier y no tiene facturación vinculada. El script corregido verificó permisos privados y recuperación DPAPI; la consulta de metadata autenticada respondió models/gemini-3.5-flash-lite. No se mostró la clave, no se copiaron sus valores a argumentos, variables Docker ni evidencias y no se usó la clave OpenRouter. No se verificó facturación mediante una API administrativa: esa condición proviene de la confirmación del propietario, no del endpoint de metadata.

**Proveedor:** Gemini Developer API directa. **Modelo solicitado y efectivo en las tres respuestas útiles:** gemini-3.5-flash-lite. **Base:** https://generativelanguage.googleapis.com/v1beta/openai/. Se utilizó el OpenAiLlm existente de Nea, dentro de un proceso Python independiente de su imagen QA, y su definición real de barberia_catalog. No se creó otro agente ni se sustituyó el proveedor del servicio QA histórico.

El precio cero corresponde al nivel gratuito del modelo/proyecto confirmado. No se activó facturación, compraron créditos ni seleccionaron alternativas pagadas. Gemini no devolvió costo monetario por respuesta: el campo reportedCost se conserva NULL. No se atribuye un costo reportado cero que la respuesta no incluyó. Las llamadas se limitaron al modelo gratuito y sin herramientas pagadas, audio, grounding o fallback. [Precios oficiales](https://ai.google.dev/gemini-api/docs/pricing).

## 2. Solicitudes y resultados

| Corrida | Paso | Resultado | Entrada/salida reportadas | Latencia |
|---|---|---|---|---|
| Smoke inicial | Solicitud de precio con herramienta disponible | Respuesta real; barberia_catalog({}) válido |82/12 |994ms |
| Smoke inicial | Devolver resultado sintético al modelo | HTTP400; no quedó detalle del cuerpo en esta corrida |No reportadas |375ms |
| Reproducción02 | Mismo pedido de lectura | Respuesta real; barberia_catalog({}) válido; tool_call incluye extra_content |82/12 |1584ms |
| Reproducción02 | Formato reconstruido como Nea, incluyendo tools | HTTP400: Function call is missing a thought_signature in functionCall parts |No reportadas |404ms |
| Reproducción02, control | Conservar el mensaje assistant original del SDK | Respuesta en español: El corte cuesta40.000PYG y dura aproximadamente30minutos |159/25 |1254ms |

**Gemini total:5 solicitudes de Chat Completions,3 respuestas útiles,2 errores400,2 llamadas reales de herramienta emitidas/validadas.** Los tokens reportados suman323entrada/49salida sobre las tres respuestas exitosas; las dos fallidas permanecen desconocidas, no se suman como cero. Dos corridas de una misma consulta sintética, no cinco conversaciones del sistema. No hubo429 en Gemini directo ni agotamiento de cuota observado. La cuota restante de Gemini no fue informada por estos endpoints. Los cuatro rechazos previos de OpenRouter pertenecen a otro proveedor/registro y no se confunden con este contador.

En cada corrida se inhabilitaron los reintentos propios (`RETRIES=0`) y del SDK (ya max_retries=0), se fijaron modelo,45s de timeout,512tokens máximos y temperatura0. La reproducción tuvo tope de tres solicitudes incluyendo el control, sin reintentos automáticos. No hubo nuevas inferencias después del diagnóstico.

**Importante:** la herramienta fue emitida por el modelo, pero el arnés devolvió un fixture sintético local de Corte40.000PYG/30min. No consultó ni ejecutó APIs Vocero/PostgreSQL. El QA histórico tiene otra configuración de Corte; no se presenta40.000 como su precio real ni se considera aprobada la consulta de datos del backend. No hubo reservas, cambios ni cancelaciones.

## 3. Fallo reproducido, capa responsable y causa

**Clasificación:** compatibilidad del cliente/orquestación de Nea con Gemini, impacto alto para continuar conversaciones con herramientas; no es evidencia de un error del motor de reservas ni de falta de capacidad de function calling del modelo.

Archivos actuales que lo sustentan:

- `nea-barberia/app/llm.py:36–39`: ToolCall solo define id/name/arguments.
- `nea-barberia/app/llm.py:354`: `_parse` construye ese objeto y descarta extra_content recibido del SDK.
- `nea-barberia/app/turn.py:770–783`: `_llm_loop` reconstruye assistant.tool_calls con id/type/function y vuelve a perder cualquier metadata específica del proveedor.

Reproducción exacta: system pide consultar catálogo antes de informar precio; user pregunta cuánto cuesta un corte; el modelo devuelve barberia_catalog con argumentos{} y metadata extra_content; el arnés usa el mismo parse de Nea y reconstruye el assistant como turn.py, añade el resultado sintético y mantiene la herramienta declarada en la siguiente solicitud. Gemini rechaza el mensaje por falta de thought_signature. Por tanto, el problema no se explica simplemente por la ausencia de tools en la segunda llamada del primer arnés.

Control: mismo cliente, modelo, resultado de herramienta y esquema; solo se conserva el assistant original del SDK, sin reconstruirlo eliminando metadata. La solicitud siguiente funciona y devuelve precio/duración del fixture en español. El control no se aplicó al producto: sirve para aislar causalmente la pérdida de metadata.

Las evidencias registran los nombres de campos recibidos, **no el contenido de la firma opaca**. No se decodificó razonamiento ni se fabricó una firma. La [documentación compatible OpenAI de Gemini](https://ai.google.dev/gemini-api/docs/openai) señala soporte de thought signatures; la [guía vigente](https://ai.google.dev/gemini-api/docs/thinking) explica que son estado cifrado requerido para preservar continuidad. La evidencia causal principal es la comparación con y sin el mensaje original; no se extrapolan formatos de otra API a la nuestra.

## 4. Resultado de aceptación y alcance visual

| Comprobación | Estado |
|---|---|
| Almacén de clave seguro y metadata autenticada |APROBADO |
| Modelo efectivo Gemini real y tool call válida |APROBADO, limitado al smoke |
| Respuesta española basada en resultado sintético conservando metadata |APROBADO como control del arnés |
| Compatibilidad del intercambio actual de Nea con Gemini |FALLIDO, reproducidoHTTP400 |
| Datos obtenidos realmente de PostgreSQL por Vocero |NO EJECUTADO en esta evaluación real |
| Bloques conversacionalesA–H en navegador visible |NO EJECUTADOS, dependencia del cliente incompatible |
| H01 con modelo real |NO EJECUTADO; no aprobado |

No se sustituyeron pruebas visuales por HTTP: únicamente se hizo el smoke preliminar autorizado de compatibilidad. No se abrió el simulador para mostrar respuestas deterministas como si fueran Gemini. No hay capturas de conversaciones reales del sistema porque aún no se recorrieron. La auditoría anterior51APROBADOS sigue siendo determinista; no se modifica por estos resultados.

## 5. Integridad y seguridad

No se modificó código fuente de Nea, Vocero, los repositorios originales, reservas, confirmaciones, titularidad ni permisos. Solo se crearon auxiliares y evidencias fuera de repositorios. La inyección fue por stdin desde el lector DPAPI de Windows al proceso independiente Python; no se dejó la clave en Docker env/archivos ni en los logs. El servicio3500/8500 conserva proveedor determinista, imágenes/IDs y base histórica. No se creó el QA3600/8600, no hubo builds, migraciones, cambios de contenedores, reinicios o escriturasSQL/CRM. Se verifican Git, hashes y conteos al cierre en estado-cierre.json.

No se enviaron contactos, nombres, teléfonos o mensajes de clientes reales. Solo el prompt y fixture sintéticos indicados. El Free Tier puede utilizar contenido para mejorar productos segúnGoogle; no se prometeZDR ni medición monetaria porrespuesta. La comprobación del Free Tier fue declaración del propietario; no se inspeccionaron otras cuentas/credenciales para acceder a facturación.

## 6. Próximo paso concreto antes de más pruebas

Respetando la instrucción «Durante la primera pasada no modificar automáticamente el código», **no se corrigió Nea automáticamente**. La corrección necesaria debe conservar metadata opaca original de tool_calls durante parsing y reconstrucción dentro del mismo turno, sin convertirla en argumentos de negocio, sin alterar tools/permisos/confirmación y sin inventar firmas ni saltar su validación.

Alcance propuesto: representación ToolCall y `_parse` de app/llm.py; serialización assistant.tool_calls de app/turn.py; pruebas unitarias de conservación/aislamiento de metadata y regresión sin metadata. No cambiar backend ni motor de disponibilidad, no nuevo agente. Primero una prueba automatizada del ciclo sin red; luego repetir el smoke real y recién después preparar QA separado y continuar bloquesA–H/H01 visibles. No conservar ni registrar firmas en logs generales; evaluar solo la metadata necesaria para el intercambio del proveedor.

Esto requiere autorizar una corrección acotada del cliente de Nea antes de continuar; no se propone instalar otro SDK ni cambiar a un modelo pagado para ocultar la incompatibilidad. **Fase6 no está lista ni iniciada.** Sincommits, push, Meta, WhatsApp real, planes ni interruptorManual/IA.

Evidencias: validacion-ia-gratuita/ejecucion-gemini-01. Se conservan el resultado inicial fallido y el arnés/resultado de la reproducción, identificados por separado. El archivoPython del primer arnés fue editado para la reproducción y no se presenta como una copia histórica exacta; su resultadoJSON sí se conserva íntegro. El estado anterior «pendiente claveGemini» queda histórico y ya no representa el presente.

---

## Registros anteriores íntegros — HISTÓRICO

# Ruta elegida: Gemini gratuito — pendiente de clave

**01/11/2026 · Decisión expresa del propietario: evaluarGemini gratuito con otra clave.** OpenRouter queda sin nuevas inferencias; no se modificó su privacidad ni se habilitó entrenamiento. El estado y las evidencias de sus cuatro rechazos se conservan debajo.

El candidato ahora es **gemini-3.5-flash-lite**, medianteGemini DeveloperAPI directa y la base compatible https://generativelanguage.googleapis.com/v1beta/openai/. La [ficha oficial](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) declara function calling, salida estructurada y1.048.576tokens de entrada; [precios](https://ai.google.dev/gemini-api/docs/pricing) publica entrada/salida gratuitas en FreeTier. Esto no prueba todavía una llamada real de herramientas desdeNea ni confirma la cuota de nuestra cuenta.

La clave está asociada a un proyectoGoogle. **Se debe usar un proyecto exclusivo FreeTier sin facturación vinculada**, sin recargas ni créditos de prueba de pago. Una clave nueva dentro de un proyecto pagado no lo vuelve gratuito. No se habilitará facturación ni se confiará en un presupuesto de gasto como bloqueo automático. El propietario crea personalmente la clave en [Google AI Studio](https://aistudio.google.com/apikey) y verifica la etiquetaFreeTier del proyecto. Si la aplicación exige activar pago, detener ese paso. Fuentes: [claves](https://ai.google.dev/gemini-api/docs/api-key), [niveles de facturación](https://ai.google.dev/gemini-api/docs/billing).

Para guardarla fuera deGit y separada deOpenRouter, ejecutar enPowerShell:

```powershell
& 'C:\Proyectos\Barberia_crm_dev\validacion-ia-gratuita\Configurar-ClaveGemini.ps1'
```

Pegar únicamente en la entrada oculta local. El script usa DPAPI/ACL, no sobrescribe claves y guarda `.local-ia-gratuita/gemini-key.xml`. No crea .env ni realiza inferencias. No enviar la clave porchat. El modo-Estado solo informa presencia; el modo-VerificarConexion consulta metadata del modelo con x-goog-api-key sin generar texto. Esa metadata **no verifica facturación ni tool calling**, por lo que antes de inferencia sigue siendo necesaria la comprobación del proyectoFreeTier. No se leyó ni modificó el contenido de la claveOpenRouter para preparar este auxiliar.

Configuración propuesta en politica-gemini-qa.json, aún **inactiva**: modelo y basefijos, solo herramientas deBarbería, sin plugins/grounding/audio, máximo2solicitudes de smoke,0reintentos automáticos,45s/512tokens y detención ante429. Se reutilizará OpenAiLlm del proyecto. Los filtros provider.only/max_price deOpenRouter no son una garantía deGemini y no se copiarán a suAPI. La gratuidad se asegura usando proyectoFreeTier/modelo elegible, sin habilitar ningún mecanismo pagado. [CompatibilidadOpenAI](https://ai.google.dev/gemini-api/docs/openai).

El nivel gratuito puede utilizar el contenido para mejorar productos, según la documentación deGoogle; se enviarán exclusivamente datos sintéticos. ElegirGemini no equivale a retencióncero ni a habilitar nuevos permisos de privacidad enOpenRouter. No se han aceptado términos ni creado recursos en nombre del usuario.

**Estado:** claveGemini ausente al comprobar presencia;0solicitudesGemini/0conversacionesGemini/0herramientasGemini. H01real y los bloquesA–H siguenNO EJECUTADOS. No se creó el nuevoQA ni se modificó el código producto, Docker, PostgreSQL o las auditorías aprobadas. AuxiliarPowerShell validado sintácticamente y-Estado=False; guardado real/conectividad pendientes.

Siguiente paso del propietario: crear y guardar la claveGemini del proyectoFreeTier y avisar «claveGemini guardada; proyecto sin facturación». No hace falta compartir su contenido. Luego se verificará la conexión, el nivel de uso y el smoke antes de preparar y recorrer elQA separado en navegador visible. Fase6 sigue sin iniciar.

---

## Registro anterior conservado — OpenRouter y preparación

# Validación IA gratuita — estado vigente tras configurar la clave

**01/11/2026 · America/Asuncion · BLOQUEADA EN SMOKE EXTERNO; evaluación conversacional NO EJECUTADA.** Este bloque reemplaza el estado anterior de falta de clave. El informe de preparación se conserva íntegro debajo como historial, sin reinterpretar sus resultados.

## Resultado comprobado

La clave DPAPI guardada por el propietario autentica correctamente en OpenRouter. No se mostró ni se copió a repositorios, argumentos, variables Docker, capturas o archivos de evidencias. Solo se leyó el archivo autorizado `.local-ia-gratuita/openrouter-key.xml`; no se buscaron otras credenciales. La cuenta se identifica como free tier.

Se intentaron los dos candidatos mediante **la clase OpenAiLlm real de Nea y sus schemas de herramientas**, cargados en un proceso Python independiente dentro de la imagen QA existente. No se sustituyó el agente en ejecución. El arnés fija modelo y proveedor, max_tokens512, temperatura0, timeout45s, precio máximo0 para prompt/completion/request, data_collectiondeny, fallbackfalse y require_parameterstrue. Anula los reintentos propios (`RETRIES=0`); el SDK ya tenía max_retries0. Se ofreció únicamente barberia_catalog. El eventual resultado de catálogo era sintético y local, sin escrituras ni llamadas CRM. Como no hubo respuesta aceptada, ni siquiera se alcanzó ese paso.

| Candidato | Intentos totales | Resultado conservado de la segunda pasada | Tool calls | Estado |
|---|---:|---|---:|---|
| nvidia/nemotron-3.5-lightning:free / nvidia/nvfp4 |2 |HTTP404: No endpoints found matching your data policy (Free model training). Configure: https://openrouter.ai/settings/privacy |0 |BLOQUEADO por compatibilidad de política/ruta; no evaluar comprensión |
| google/gemma-4-31b-it:free / google-ai-studio |2 |HTTP429: Provider returned error; metadata identifica Google AI Studio; Retry-After ausente |0 |BLOQUEADO por rechazo del proveedor; plazo/causa interna no determinados |

**Total4 intentos HTTP de Chat Completions,0 respuestas útiles,0 herramientas emitidas,0 conversaciones completadas,0 reservas/cambios/cancelaciones.** No hay modelo principal definitivamente seleccionado ni modelo efectivo de generación comprobado: las solicitudes fueron rechazadas. No convertir estos impedimentos en fallos funcionales de Barbería ni en aprobaciones de tool calling.

La primera pasada tuvo dos intentos y su persistencia falló porque Set-Content no acepta-NoClobber. Quedaron observadas las clases NotFoundError yRateLimitError, pero se perdió el detalle que existía solo en memoria del proceso. Se conservó esa limitación en smoke-interrumpido.json; no se inventaron tokens/latencia/causas. Se corrigió el auxiliar a creación atómica FileMode.CreateNew y se verificó sintaxis PowerShell/Python. Tras varios minutos de espera se hizo una segunda pasada explícitamente acotada a dos solicitudes, separada en intento-02. Sus respuestas depuradas sí quedaron guardadas. No hubo repetición infinita, fallback pagado ni eliminación de guardas para obtener éxito.

El log heredado de Nea puede decir que se retiraron ajustes y se reintentará tras el mensaje que menciona provider. En este arnés RETRIES=0 y la envoltura vuelve a imponer la política en cada envío: **no se realizó ese reintento ni se retiró el filtro de privacidad**. La cantidad se mide en el envío instrumentado, no por esa frase genérica del log. No se cambió el código de Nea para silenciarla.

## Cuota, costo y medición

Consulta autenticada posterior guardada en cuota-tras-smoke.json: usage totalUSD0, usage diarioUSD0, cuota gratuita usada0/límite50/restante50. El servicio no reflejó los cuatro rechazos en ese contador; se registran **cuatro intentos locales** por separado. No se afirma agotamiento diario. El429 de Google no demuestra que haya que comprar créditos ni permite deducir un tiempo de espera.

No hubo cargos reportados para esta clave, compras, recargas ni facturación. Por respuesta de inferencia, costo/tokens estánNULL porque no hubo completion válida; no se fabrican tokens0 ni se equipara metadata ausente con costo reportado0. La evidencia adicional del contador autenticado sí reporta consumo monetario0. Infraestructura local no equivale a infraestructura gratuita.

Segunda pasada: rechazoNVIDIA394ms; rechazoGoogle436ms, medidos de envío a excepción. Son latencias de error, **no latencias de generación**. La primera pasada no tiene métricas conservadas. Sin respuesta aceptada, el identificador efectivo del modelo no se puede certificar.

## Alcance visual, H01 y entorno

Los bloquesA–H yH01 conLLM real quedan **NO EJECUTADOS por dependencia del smoke**. No se abrió una conversación visual para presentar respuestas del proveedor determinista como si provinieran de un modelo externo. HTTP se usó solamente en la prueba preliminar de compatibilidad autorizada; no reemplaza los casos visuales pendientes. Sin capturas nuevas de conversaciones, porque no existieron.

No se creó todavía el QA lógico3600/8600/barberia_fase5_llm_free_test. Primero debe funcionar una ruta gratuita compatible; después se aplicarán las guardas/medición al proceso Nea separado y se probará en navegador visible. El simulador histórico3500/8500 sigue determinista y disponible, con mismas imágenes/IDs. No hay nada que revertir allí. No se cambiaron Docker, bases, esquemas, .env, configuración del dueño ni Etapa2. El proceso independiente del smoke terminó, sin servicio ni clave persistida dentro del contenedor.

El cierre de integridad registra mismos HEAD/ramas/estado de Git de los cuatro repositorios y hashes intactos de las seis rutas de correcciones. Fuentes del producto modificadas en esta ejecución:0. Consultas de cierre de PostgreSQL mantienen QA18filasAgenda/5pagos/cero credencialesIA/ceroMeta y dueño0reservas/0pagos/ceroIA/ceroMeta. Son conteos, no hash de todas las tablas. No hubo escrituras CRM/SQL. Los51 casos deterministas anteriores no se alteran ni se certifican otra vez como casosLLM reales.

## Alternativas gratuitas evaluadas, sin activarlas

**Gemini directa:** la documentación oficial ofrece modelos con nivel gratuito, function calling y compatibilidad OpenAI por https://generativelanguage.googleapis.com/v1beta/openai/. No se asume que cualquier modelo sea gratuito ni que el endpointGoogle deOpenRouter equivalga a una claveGemini directa. Falta una clave propia del propietario, confirmar proyecto sin facturación, elegibilidad/modelo exacto/cuota y smoke. No se buscó una clave en otras aplicaciones ni se creó cuenta/proyecto. El nivel gratuito puede usar contenido para mejorar productos; tampoco se presumeZDR. Fuentes: [precios](https://ai.google.dev/gemini-api/docs/pricing), [compatibilidad](https://ai.google.dev/gemini-api/docs/openai), [herramientas](https://ai.google.dev/gemini-api/docs/function-calling). No se implementó un segundo adaptador.

**Ollama local:** equipo observadoRyzen7 5700U,8núcleos/16hilos,16.48GB de RAM física, gráfica integradaRadeon y≈300GB libres enC. El campoWMI AdapterRAM informa512MB y no certifica la memoria utilizable ni aceleraciónGPU. Ollama no está instalado. Un candidato pequeño para un ensayo posterior sería qwen3:4b, que el catálogo oficial declara con herramientas; no se probó español/latencia/argumentos. La RAM se comparte con Windows/Docker; no se recomienda cargar un31B en este equipo sin evaluar memoria efectiva. Instalar y descargar modelo requiere una decisión adicional; no se descargó nada. Fuentes: [modelo](https://ollama.com/library/qwen3:4b), [tools](https://docs.ollama.com/capabilities/tool-calling), [compatibilidad](https://docs.ollama.com/api/openai-compatibility). No se confunde Ollama local con suAPI cloud.

## Pendientes y decisión necesaria

OpenRouter sigue siendo la primera opción prevista. Para continuar hay dos caminos inmediatos:

1. **Conservar la privacidad actual y probar Gemma más adelante**, en una nueva corrida identificada y acotada, tras comprobar disponibilidad. No hay garantía de recuperación del proveedor ni hora de reposición conocida.
2. **Revisar con el propietario la privacidad de los modelos gratuitos** para evaluarNVIDIA. El error exige revisar las preferencias de la cuenta y la elegibilidad; además la petición actual utiliza data_collectiondeny. No basta prometer que activar una casilla lo resolverá. Permitir proveedores que utilicen contenido puede ampliar el tratamiento de datos; una opción de cuenta puede afectar otras llamadas gratuitas. Solo el propietario debe decidirlo y operar el ajuste oficial. No se cambió ni se cambiará silenciosamente ese filtro; cualquier prueba posterior debe seguir usando exclusivamente datos sintéticos y precio0.

Si se descartan esos caminos, evaluarGemini directa con una clave propia, o autorizar una instalación local pequeña deOllama. No implementar las tres alternativas ni usarOpenCode comoAPI.

**No se recomienda iniciar Fase6:** falta un smoke exitoso, evaluación conversacional visible, confirmaciones/titularidad/errores yH01 conLLM real. No existen fallos críticos nuevos comprobados del backend: su comportamiento simplemente no fue evaluado aquí con un modelo que haya respondido. Sincommits, push, Meta, WhatsApp real, planes comerciales ni interruptorManual/IA.

Evidencias nuevas en validacion-ia-gratuita/ejecucion-01: auxiliares, primer intento limitado, resultado completo depurado delintento-02, cuota autenticada, cierreGit/Docker/PostgreSQL y huellas de archivos. La preparación anterior se conserva como historia; sus frases «falta clave» ya no describen el estado vigente.

---

## Preparación anterior íntegra — HISTÓRICO

# Validación de IA gratuita — Fase5

**01/11/2026 · America/Asuncion · PREPARACIÓN COMPLETADA / PRUEBAS EXTERNAS PENDIENTES DE CLAVE.**

No se utilizó todavía un modelo real. No se considera satisfecha la validación ni se aprueba H01 con LLM real. Se conserva por separado la auditoría determinista de51 aprobados. No se inició Fase6.

## 1. Resultado actual

| Aspecto | Hecho comprobado en esta sesión |
|---|---|
| Proveedor previsto | OpenRouter; ningún proveedor de inferencia utilizado todavía |
| Candidato principal provisional | NVIDIA Nemotron3.5 Lightning, `nvidia/nemotron-3.5-lightning:free` |
| Segundo candidato para comparación pequeña | Google Gemma4 31B, `google/gemma-4-31b-it:free` |
| Selección definitiva | Pendiente del smoke test de herramientas/español; no se selecciona por popularidad ni se presume calidad |
| API Key | Necesaria; ausente en variables externas de los dos contenedores QA, cero filas ai_credentials en QA y no existe el archivo específico preparado |
| Conexión real de Nea | NO EJECUTADA; sigue usando proveedor determinista |
| Conversaciones externas probadas |0;0 aprobadas,0 fallidas; bloquesA–H yH01 NO EJECUTADOS por falta de clave |
| Herramientas emitidas por un LLM externo | Ninguna; soporte operativo todavía no verificado |
| Solicitudes de inferencia / tokens |0; tokens y latencia no aplican/no reportados; no se inventan valores |
| Cuota de cuenta | No consultada, falta autenticación. No se constató agotamiento |
| Costo de tokens en esta sesión |0: no hubo inferencias, recargas ni facturación |
| Cambios de código producto | Ninguno; solo auxiliares/documentación externos a los repositorios |

La consulta pública del catálogo y sus endpoints no es una conversación ni demuestra function calling real. Se hicieron cuatro GET directos de metadata pública en total (dos consultas de catálogo y dos endpoints), además de lectura de documentación; no se usó una clave ni se consumió una solicitud de Chat Completions. Estado/evidencias: `validacion-ia-gratuita/estado-inicial.json` y `catalogo-candidatos.json`.

## 2. Continuidad y documentos revisados

Se revisaron FASE5_RESULTADOS.md, el resultado vigente e historial conservado de REVISION_MANUAL_F1_F5.md, CORRECCIONES_FINALES_F1_F5.md, ESPECIFICACION_FUNCIONAL.md y ARQUITECTURA_BARBERIA.md de documentacion, AGENTS.md de ambas copias dev y la constitución de Vocero. Las especificaciones de etapa3.1 describen diseño; FASE5_RESULTADOS contiene antecedentes de28/10. Para estado de ejecución prevalecen cierre01/11, código y contenedores efectivos. No se reutiliza como resultado actual el modelo pagado candidato mencionado en el documento Fase5.

Las seis rutas de correcciones finales coinciden SHA256 con cambios-codigo.json del cierre. No se reaplicaron parches ni se repitió desde cero la auditoría anterior. El motor de reservas no se modificó.

## 3. Auditoría del cliente real de Nea

| Área | Verificado en código y límites encontrados |
|---|---|
| Selección | app/main.py `_llm_del_arranque`: BARBERIA_SIMULATOR tiene prioridad absoluta e inyecta BarberiaSimulatorLlm. Sin simulación, modo cloud usa su aislamiento propio; en raíz sin LLM_API_KEY usa LlmPorElCrm; con clave propia usa OpenAiLlm. No basta cambiar LLM_MODEL en el QA actual. |
| BaseURL/clave/modelo | app/config.py acepta LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, con aliases legacy. OpenAiLlm usa AsyncOpenAI Chat Completions. OpenRouter previsto: https://openrouter.ai/api/v1 y un ID exacto :free. No dejar el modelo por defecto al desactivar simulación: QA conserva gpt-5.4-mini como variable inactiva bajo el doble determinista. |
| Prompt/negocio | app/profile.py lee perfil/KB del CRM conTTL300s y fallback. app/prompt.py y turn.py forman instrucciones/contexto. Catálogo, precios y disponibilidad proceden de herramientas de Vocero; KB no sustituye autoridad transaccional. |
| Historia | app/turn.py persiste entrantes y usa recent_messages; HISTORY_WINDOW predeterminado10 mensajes, no10 conversaciones completas. Dentro de un turno conserva tool_calls/resultados en el loop. Entre turnos reconstruye historia user/assistant; no debe asumirse que el registro íntegro de herramientas persiste en el prompt. Esto requiere prueba de contexto real. |
| Herramientas | app/barberia.py `schemas` define12 funciones, incluyendo handoff. app/tools.py despacha al runtime Barbería. turn.py corre hasta5 rondas secuenciales, valida con el runtime y devuelve resultados al LLM. app/crm.py llama APIs de Vocero, nunca PostgreSQL de reservas directamente. |
| Argumentos/salida | llm.py `_parse` admite content vacío con tool_calls; JSON inválido se convierte a{} y el runtime valida campos/tipos/enum. Además Vocero valida DTOs/permisos. tools.py `finalize_reply` en Barbería devuelve barberia_reply canónica o una aclaración segura, no texto libre de éxito del modelo. |
| Confirmaciones | barberia_prepare no reserva; barberia_execute consulta una intención confirmed/consumed. Solo botón de canal correlacionado autoriza. Recuperar ejecución consumida porGET no produce unPOST nuevo. app/barberia.py, src/server/barberia/agente.ts y simulador.ts. |
| Respuestas incompletas | Sin content ni herramientas hay reintento; MAX_TOOL_ROUNDS limita el loop; turno inválido puede volver a pedir respuesta y luego derivar. No se inspecciona explícitamente finish_reason=length/tool call truncado como categoría diferenciada. |
| Timeout/reintentos | LLM_TIMEOUT_SECONDS configurable,45s por defecto. SDK max_retries=0; cliente tiene2 reintentos propios (3intentos). Retries usan1s/2s y no distinguen429/Retry-After. No es adecuado activar la evaluación gratuita sin acotar/revisar este comportamiento. |
| Límite de tokens | El cliente actual NO envía max_tokens ni expone un tope de salida por configuración. max_tokens en el catálogo no significa que Nea lo envíe. El timeout no es un límite de tokens ni de solicitudes. |
| Routing | LLM_PROVIDER_SORT y LLM_REASONING_EFFORT son opciones; `_quiza_por_los_extras` puede retirarlas tras error. No hay configuración nativa para only/allow_fallbacks/max_price/require_parameters. Las guardas obligatorias de costo no deben ponerse en un bloque que luego se elimine silenciosamente. |
| Consumo | llm.py genera usage_events por intento con UUID, fecha, modelo solicitado, proveedor etiquetado, tokens si reportados y resultado/basis. app/barberia_usage.py y PgStore guardan outbox y entregan metadata al CRM idempotentemente. El acumulador usage de instancia cuenta respuestas con usage; para intentos usar eventos/outbox. |
| Medición pendiente | El ledger guarda modelo solicitado, no resp.model/provider efectivo, y no guarda latencia ni costo reportado de OpenRouter. No atribuir el mismo nombre a modelo efectivo sin observar respuesta. Se requiere captura de metadata limitada en el arnés QA antes de comparar. |
| Handoff/errores | turn.py reconoce petición humana en perfil Barbería antes del LLM; conserva entrante/hilo, emite acuse y deriva. Pausa/ventana CRM bloquean operaciones. `_fallo_barberia` consulta resultado potencial y emite mensaje seguro/handoff. Dependencia del modelo para variantes no cubiertas debe probarse sin nuevas reglas literales. |

Se reutilizará OpenAiLlm y el turno existente; no hay motivo para construir otro agente, motor conversacional o backend. Cambios generales que eventualmente se requieran para configuración/observabilidad deberán quedar delimitados y probados; **todavía no se aplicaron**.

## 4. Catálogo y selección provisional

Consulta pública01/11/2026, guardada con fechaUTC y datos completos de los dos candidatos:

| Candidato | Contexto declarado | Precio entrada/salida | Parámetros declarados | Endpoint público actual |
|---|---:|---|---|---|
| nvidia/nemotron-3.5-lightning:free |1.000.000 |0/0 |tools,tool_choice,max_tokens |Nvidia, tag nvidia/nvfp4 |
| google/gemma-4-31b-it:free |262.144 |0/0 |tools,tool_choice,max_tokens |Google AI Studio, tag google-ai-studio |

Ambos exponen Chat Completions y tool_choice auto/required/function según metadata del endpoint. **Declarado no equivale a probado:** español, argumentos estructurados, fiabilidad y disponibilidad para nuestra cuenta están pendientes. Lightning se propone primero por su orientación a tareas con herramientas y contexto; Gemma es una comparación limitada. No se usará openrouter/free ni un arreglo de modelos de fallback.

Fuentes primarias: [catálogo](https://openrouter.ai/api/v1/models), [endpoint Lightning](https://openrouter.ai/api/v1/models/nvidia/nemotron-3.5-lightning:free/endpoints), [endpoint Gemma](https://openrouter.ai/api/v1/models/google/gemma-4-31b-it:free/endpoints), [colección gratuita](https://openrouter.ai/collections/free-models).

## 5. Clave: mecanismo preparado y pasos del propietario

Auxiliar fuera de Git: `C:\Proyectos\Barberia_crm_dev\validacion-ia-gratuita\Configurar-ClaveOpenRouter.ps1`.

1. El propietario abre [OpenRouter Keys](https://openrouter.ai/settings/keys), crea personalmente una clave exclusiva deQA sin comprar créditos ni activar facturación. No pegarla en el chat. No se automatizó cuenta/login/creación de credenciales.
2. En su PowerShell normal, ejecuta:

```powershell
& 'C:\Proyectos\Barberia_crm_dev\validacion-ia-gratuita\Configurar-ClaveOpenRouter.ps1'
```

3. Pega la clave únicamente en la entrada oculta local. El script cifra SecureString mediante DPAPI del usuarioWindows, guarda `C:\Proyectos\Barberia_crm_dev\.local-ia-gratuita\openrouter-key.xml` y limita acceso de la carpeta a ese usuario ySYSTEM. Rechaza sobrescribir una clave existente. No edita .env, no configura contenedores ni llama a modelos.
4. Para verificar presencia, sin leer/mostrar su valor:

```powershell
& 'C:\Proyectos\Barberia_crm_dev\validacion-ia-gratuita\Configurar-ClaveOpenRouter.ps1' -Estado
```

5. Opcionalmente, comprobar autenticación/cuota con **solo GET /api/v1/key**, sin inferencia:

```powershell
& 'C:\Proyectos\Barberia_crm_dev\validacion-ia-gratuita\Configurar-ClaveOpenRouter.ps1' -VerificarConexion
```

Este último paso descifra solo en memoria, fijaHTTPS/host, rechaza redirects, limita20s, no reintenta y muestra solo éxito/HTTP y campos de cuota permitidos. No imprime clave, cabeceras, respuesta cruda ni errores completos. Campos ausentes no equivalen a cero. La protección DPAPI depende de conservar la misma cuentaWindows/equipo; no es un archivo portable. No copiarlo a los repositorios ni a evidencias compartidas. Nunca pasar la clave como argumento de shell/Docker, ni imprimir docker inspect completo.

**Pruebas del auxiliar realizadas:** análisis sintáctico PowerShell sin errores y modo-Estado:False. Guardado con clave real y conectividad autenticada NO EJECUTADOS. No se creó archivo de credencial ni se modificaron ACL de carpetas existentes en esta sesión: esos pasos ocurren cuando el propietario ejecute el guardado.

## 6. Configuración de evaluación y entorno propuesto

`validacion-ia-gratuita/politica-qa.json` es una **política declarativa, NO una configuración activada**. Contiene modelo exacto, proveedor fijo por candidato, precio máximo0 para prompt/completion/request, fallbackfalse, require_parameterstrue, data_collectiondeny, sin audio/plugins pagados,0 reintentos automáticos, máximo4 solicitudes iniciales y512tokens de salida del smoke. Estos parámetros aún deben cablearse al cliente/armentoQA conservando el mismo OpenAiLlm y demostrarse en la solicitud efectiva antes de inferencia. [Routing oficial](https://openrouter.ai/docs/guides/routing/provider-selection).

Se propone un QA adicional local3600/Vocero y8600/Nea, DB `barberia_fase5_llm_free_test` y esquema `nea_llm_free`, con datos sintéticos nuevos. **No se creó todavía.** Verificar puertos, nombre de base y red antes de crear, sin restaurar mensajes/usuarios reales ni fixtures históricos. Conservar3500/8500 para regresiones deterministas.

Configuración reproducible prevista para la nueva instancia: LLM_BASE_URL=https://openrouter.ai/api/v1; LLM_MODEL=IDexacto:free; LLM_PROVIDER_LABEL=openrouter-free-qa; LLM_TIMEOUT_SECONDS=45; LLM_TRANSCRIBE_MODEL vacío; BARBERIA_SIMULATOR=false solo en NeaLLM. Vocero conserva su adaptador de identidades/botones sintéticos BARBERIA_SIMULATOR=on y todas las guardas/flags de Barbería. LLM_API_KEY se inyectará desde el almacén cifrado, nunca desde un archivo versionado. Sin clave válida el arranque debe fallar cerrado, sin caer al proxy/modelo por defecto.

**Límites del simulador actual:** src/components/barberia-simulator.tsx anuncia siempre «proveedor determinista», sin selector; main.py también fija el doble cuando su flag estrue. El adaptadorHTTP existe independientemente de ese proveedor. src/server/barberia/simulador.ts limita hosts de despacho a nea o barberia-dev-nea-qa-fase5. No basta copiar contenedores con nombres arbitrarios. Preparar red/alias privados permitidos (sin cambiar allowlists del negocio), identificación visible correcta del proveedor y verificación de salud/solicitud efectiva antes de pruebas. No se ha cambiado la UI para ocultar esta limitación.

Para volver al determinista **ahora no hay nada que revertir**: el3500/8500 original siguió activo sin cambios. En la futura instancia exclusiva, terminar su ejecución y volver a3500/8500; no sustituir el contenedor histórico ni reutilizar sus conversaciones. Si se desea reutilizar la instancia nueva en determinista, habrá que verificar primero las guardas de main.py de base/host; no se presume que cualquier nombre funcione.

## 7. Plan acotado de ejecución pendiente

Primero GET/key y revalidación de precio/endpoint, luego hasta dos inferencias pequeñas de lectura por candidato (máximo4 en total). Reutilizar schemas/cliente de Nea; verificar una tool_call real de catálogo con argumentos válidos y una respuesta en español basada en resultado sintético. No mutar reservas en la comparación. Elegir un único modelo según resultado observado. Registrar su modelo/provider efectivo y descartar respuestas de otro modelo.

Después navegador visible en QA exclusivo: bloquesA–H de la solicitud, conservando contexto, IDs, propuestas previas, botón/verificación, titularidad, ausencia de escritura antes de confirmar, dobleconfirmación, handoff y errores. En el modelo real «timeout proveedor» no es un disparador fiable: las fallas deben inyectarse de forma controlada sobre el transporte propio y rotularse como simuladas, nunca como caída real del proveedor. HTTP/SQL complementan, no sustituyen los recorridos visibles.

Finalmente H01 con servicio corto y reloj real en fixture nuevo: reserva→Agenda→asistencia→inicio/fin→cobro→estadísticas/ficha; luego mover y cancelar propia, mismoID. Si se ejecuta de noche/domingo, preparar jornadaQA explícita y conservarla como evidencia, sin tocar el reloj ni el negocio del dueño. No aprobar H01 por texto del modelo.

| Grupo solicitado | Estado actual |
|---|---|
| A preguntas frecuentes |NO EJECUTADO: falta clave |
| B contexto entre mensajes |NO EJECUTADO: falta clave |
| C lenguaje natural paraguayo |NO EJECUTADO: falta clave |
| D reservas/confirmación/idempotencia |NO EJECUTADO: falta clave |
| E reprogramación |NO EJECUTADO: falta clave |
| F cancelación propia/ajena |NO EJECUTADO: falta clave |
| G atención humana/negaciones/identidad |NO EJECUTADO: falta clave |
| H seguridad/fallas |NO EJECUTADO con modelo real: falta clave |
| H01 integral real |NO EJECUTADO: falta clave |

No se generaron capturas de conversaciones nuevas: todavía no hubo tales operaciones. La captura H-ficha-recarga del cierre previo es antecedente determinista, no evidencia de esta evaluación.

## 8. Cuotas y medición prevista

Para cuenta sin compras, la colección oficial indica20 solicitudes/minuto y50/día para :free; intentos fallidos también cuentan. No se comprará saldo para elevar el límite. Consultar cuota efectiva en GET/key, contar solicitudes deAPI separadas de mensajes humanos y detener ante429 conservando Retry-After/progreso. Cambiar de modelo/cuenta/clave no es una solución para evadir cuota. [Colección](https://openrouter.ai/collections/free-models), [límites](https://openrouter.ai/docs/api_reference/limits).

La lista completa probablemente requiera varios días de cuota; no se promete una sesión completa dentro de50 solicitudes. El loop actual permite varias llamadas por mensaje. Antes de ejecutar se necesita presupuesto global de solicitudes verificable, sin concurrencia automática ni seguimiento que consuma cuota fuera de prueba. Los costos no reportados se marcan desconocidos; un precio público0 no reemplaza comprobar el uso/costo de cada respuesta autenticada. Si hay costo no cero, modelo inesperado o precio cambiado, detener y no enviar otra solicitud.

Por conversación registrar solo metadata: identificador sintético, modelo solicitado/efectivo y proveedor, intentos, latencia, tokens cuando reportados, costo reportado, errores/Retry-After, nombres de herramientas y resultado verificado/IDs. Sin claves ni prompts enteros en logs generales. Las evidencias controladas de QA podrán conservar conversación sintética; no se comercializa ni factura consumo.

## 9. Privacidad y condiciones

OpenRouter distingue su propio almacenamiento opcional y el del proveedor final; documenta excepciones legales/CSAM y controles separados para proveedores gratuitos. Por eso no se promete retencióncero. No se modificaron ajustes de la cuenta del propietario. [Data Collection](https://openrouter.ai/docs/guides/privacy/data-collection), [Provider Logging](https://openrouter.ai/docs/guides/privacy/provider-logging).

Los términos de prueba deNVIDIA enlazados porOpenRouter contemplan uso de contenido/metadata para mejorar productos/modelos y prohíben introducir cierta información personal. No se encontró un plazo concreto de retención en ese documento; no se inventa. Su alcance exacto frente al endpoint contratado porOpenRouter debe confirmarse; no se supone que anonimización equivalga aZDR. Solo datos ficticios, no datos de clientes/negocio real. [ProveedorNVIDIA](https://openrouter.ai/provider/nvidia), [términos enlazados](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf).

La política propuesta exige data_collectiondeny; si el endpoint gratuito no es elegible, el smoke debe detenerse, no retirar el filtro silenciosamente ni habilitar entrenamiento para hacerlo pasar. ParaGemma solo se verificó metadata y el enlace general de términos del proveedor; privacidad/retención específicos siguen pendientes antes de enviar datos. No se incorporó GeminiAPI directa niOllama por anticipación. Si ambos candidatos fallan elegibilidad/herramientas, evaluar esas alternativas gratuitas y documentar; no activar unaAPI pagada.

## 10. Integridad, Docker y Git

QA histórico sigue3500/8500 healthy, mismas imágenes/IDs del cierre. DB barberia_fase5_http_test con18filasAgenda y5pagos; cero filas ai_credentials ymeta_credentials. Nea usa esquema nea_fase5, simuladortrue, sin claves externas; Vocero simuladoron. PostgreSQL healthy. Consultas solo de lectura. barberia_dev conserva0reservas/0pagos/0credencialesIA/0Meta. Esto verifica conteos, no un hash completo de todas sus tablas. No se escribió en bases, no hubo migraciones, reinicios, builds ni cambios de Docker en esta tarea.

Ambas copias dev permanecen feature/barberia-integracion-ia, con trabajo previo sincommit. HEADVocero8b3e1b7d7d9c7f124d083be7966f06c77c5503fa; HEADNea249d05a78bc114fcef16e8ad8160abda362782ec. OriginalesOneDrive limpios/main, HEADVocero380ce97eef2150e56ff2d0d3a92ef33883fdb9e4 yNea249d05a78bc114fcef16e8ad8160abda362782ec. Estado exacto inicial/final enJSON. No se modificaron fuentes de ninguno de los cuatro repositorios, .env, Etapa2, dependencias niDockerfiles. Sincommits/push.

Archivos nuevos de esta tarea, fuera de repositorios: este informe; carpeta validacion-ia-gratuita con Configurar-ClaveOpenRouter.ps1, politica-qa.json, inspeccionar.py, estado-inicial.json, catalogo-candidatos.json y verificación final/auxiliares de preparación. El staging de esos mismos archivos está en OneDrive/Desktop/Barberia_crm/preparacion-ia-gratuita. No se creó openrouter-key.xml.

## 11. Decisión y siguiente paso

**La validación real queda pendiente, no aprobada ni fallida.** El siguiente paso del propietario es crear la clave y guardarla con el script local; después avisar solamente «clave guardada». No enviarla porchat. Al retomar: comprobar autenticación, completar/corroborar guardas y medición QA sin segundo agente, aislar fixtures, comparar herramientas sinmutaciones y recién entonces recorridos visibles/H01.

No se recomienda autorizar todavíaWhatsApp real: los51 casos deterministas no sustituyen los bloques externos niH01real. Persisten además observaciones previas sobre origenManual/Legado y alternativas/selector; se revalidarán sin corregirlas automáticamente en la primera pasada. No se implementaron planes, facturación, interruptorManual/IA niFase6.
