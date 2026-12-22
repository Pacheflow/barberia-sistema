# Fase 6A — preparación de WhatsApp Cloud API

Fecha: 02/11/2026 · Proyecto: `C:\Proyectos\Barberia_crm_dev`.

**Resultado: preparación técnica offline comprobada. WhatsApp real NO EJECUTADO. Fase 6B NO iniciada ni autorizada por este informe.** Se usaron exclusivamente datos sintéticos, Meta simulado con firma auténtica de fixture y Nea determinista. No se llamó a Gemini, no se abrió un túnel ni se configuraron activos reales de Meta.

## 1. Estado de Fase 5 y commits locales

Se leyeron los informes locales vigentes, no las copias parciales del chat: `FASE5_RESULTADOS.md`, `VALIDACION_IA_GRATUITA_FASE5.md`, `CORRECCION_FUNCIONAL_GEMINI.md`, `REVISION_MANUAL_F1_F5.md` y `CORRECCIONES_FINALES_F1_F5.md`. Arquitectura y especificación se localizaron en la raíz original de OneDrive, y solo se leyeron. Se cumplieron AGENTS y constitución de los repositorios de desarrollo.

La F5 documentaba H01 con Gemini real aprobado y creación, cambio y cancelación verificadas. Se cotejaron los hashes finales de Nea y el código sucio, se revisaron secretos/archivos ajenos y se repitieron las suites antes del commit: Vocero **1.519 pruebas**, typecheck y lint; Nea **650 pruebas, sin omisiones**. Los commits incluyen la F5 acumulada que ya estaba sin confirmar; no solamente el último ajuste Gemini. No se reescribió ese trabajo.

| Repositorio | Commit local de cierre F5 | Rama de trabajo actual |
|---|---|---|
| vocero-barberia | `e9f8e1645a0aed1d8e6752a33e3ede8bfd528d1d` | `feature/barberia-whatsapp-meta` |
| nea-barberia | `e84e75aeea06bf1ab058410163e0dd0adf7f3b43` | `feature/barberia-integracion-ia` |

No se necesitó cambiar Nea en F6A, por eso no se creó allí una rama adicional. No hubo push. Evidencia: `evidencias-fase6a/auditoria-base-fase5.json` y logs de base.

## 2. Auditoría del WhatsApp existente

Vocero ya tenía cliente Graph, cifrado por organización, conexión/suscripción WABA, plantillas, Inbox, identidad teléfono/BSUID, estados, ventana de atención, webhooks persistentes y despacho durable. Se inspeccionaron `src/server/whatsapp/`, `src/lib/meta/client.ts`, `src/server/inbox/`, `src/server/webhooks/` y `src/server/dispatch/`.

Faltaba trasladar de manera comprobable la autoridad del canal autenticado al principal de Barbería y a sus intenciones F5. La ruta antigua admitía firma opcional cuando faltaba App Secret, la entrada genérica no aportaba esa prueba y las confirmaciones del simulador no constituían botones Meta correlacionados. El estado failed podía degradar acuses posteriores/anteriores. El callback dependía del mismo origen que el login. Esos puntos se adaptaron sin sustituir la agenda ni el transporte.

## 3. Componentes reutilizados

- `src/server/webhooks/{recibir,eventos,worker,procesar}.ts`: persistencia, leases, reintentos y errores.
- `src/server/inbox/{identity,ingest,send,status,window}.ts`: contactos, conversaciones, envío único por cliente Graph y reglas del canal.
- `src/server/dispatch/`: HMAC, deuda durable y entrega a Nea.
- `src/server/whatsapp/{credentials,connect,templates,template-events}.ts`: credenciales cifradas, WABA y plantillas.
- `src/server/barberia/{agente,reservas}.ts`: herramientas, permisos, confirmaciones, recibos y transacciones ya aprobadas. No se modificó el motor de disponibilidad.
- Nea conserva sus contratos de despacho, CRM, turnos, herramientas, consumo simulado y handoff. No se le entrega el token Meta ni acceso directo nuevo a PostgreSQL.

Arquitectura conservada: **WhatsApp → Vocero → Nea → proveedor IA → herramientas Vocero → comandos PostgreSQL**. En esta prueba, ambos extremos externos fueron sustituidos explícitamente por fixtures locales.

## 4. Componentes desarrollados

Se completó el ciclo de especificación previo en `specs/068-barberia-whatsapp-meta/{spec,plan,tasks}.md`. Inventario íntegro y hashes: `evidencias-fase6a/auditoria-final.json`.

| Responsabilidad | Archivos principales |
|---|---|
| Validar entrada y sobre cifrado | `src/server/whatsapp/entrada-segura.ts`, ruta webhook WA |
| Identidad, prueba y despacho atómicos | `src/server/barberia/whatsapp.ts`, `src/server/dispatch/outbox.ts` |
| Botones oficiales y entrega correlacionada | `src/lib/barberia-whatsapp.ts`, `src/server/barberia/whatsapp-entrega.ts`, `agente.ts` |
| Monotonía y resolución coherente | `src/server/inbox/{identity,status,ingest}.ts` |
| Aviso y origen visibles | `src/server/ai/aviso.ts`, `src/server/bot/status.ts`, `src/lib/brain-status.ts`, componentes de aviso/Agenda |
| Callback público independiente | `src/lib/env.ts`, `src/server/whatsapp/webhook-url.ts`, `.env.example` |
| Arnés exclusivamente QA | `src/server/barberia/meta-simulador.ts`, `src/app/api/dev/barberia/meta/route.ts`, página/componente Meta |
| Pruebas | `tests/unit/barberia-whatsapp.test.ts`, `webhook-publico.test.ts`, `status-monotonic.test.ts`, `scripts/test-barberia-meta-db.ts` |

No hay nuevas dependencias, cambios de lockfile, esquema o migraciones de producto. No se añadieron planes, interruptor Manual/IA, campañas ni recordatorios. Los scripts auxiliares de ejecución/evidencia están fuera de los repositorios de desarrollo; no son un instalador de producción.

## 5. Webhooks

GET `/api/webhooks/wa/<VERIFY_TOKEN>` exige modo subscribe, token de ruta/query y challenge válido. POST recibe bytes, comprueba firma, parsea/valida estructura y **todos** los Phone Number ID/WABA contra una misma organización antes de aceptar. No decide el destino tomando solo el primer elemento.

Respuestas comprobadas: challenge válido200; query inválida403; ruta incorrecta404; firma ausente/mala401; secreto servidor ausente503; JSON/estructura inválidos400; receptor desconocido/lote mixto404; persistencia fallida503. El acuse de recepción no equivale a reserva. El cuerpo válido se guarda como sobre cifrado en el evento existente, luego el worker lo procesa asíncronamente y revalida firma, organización y conexión.

Límite aplicativo1MiB comprobado tras leer el cuerpo. El futuro proxy debe limitarlo **antes** de cargarlo para impedir consumo de memoria excesivo. No se construyó todavía ese ingreso público.

## 6. Seguridad de firmas y secretos

HMAC-SHA256 obligatorio para WA sobre bytes originales; formato de cabecera estricto y comparación de tiempo constante. El cambio opcional/obligatorio de `isValidSignature` conserva otros canales. No se reserializa JSON antes de firmar. Se probó Unicode y alteración de un byte. El sobre AES-GCM liga firma/cuerpo a la organización y mantiene capacidades de botones fuera del JSON persistido en claro; adulteraciones fallan cerrado.

Access Token continúa cifrado con `ENCRYPTION_KEY` en Vocero. App Secret/Verify Token son secretos de runtime servidor, no del frontend ni de Nea. La rotación de App Secret/clave de cifrado requiere plan para los eventos pendientes: revalidarlos con otra clave puede hacer que queden en error; no rotar a ciegas. El token en la ruta obliga a redactar también logs de URL del proxy/plataforma. No se copiaron credenciales reales a las evidencias.

## 7. Identidad y titularidad

Solo el sobre autenticado puede crear la autoridad Barbería del canal. Para un contacto nuevo se fija el principal WhatsApp inmutable. Para uno existente se exige principal coherente; una coincidencia con ficha manual sin prueba se deriva a persona, sin tomar sus reservas. Teléfono/BSUID que resuelven a contactos diferentes se rechazan para verificación, sin fusionarlos ni inventar titularidad.

Nombre/teléfono escrito en texto y afirmaciones del modelo no autorizan acceso. El botón debe pertenecer al contacto/conversación originales. PostgreSQL sigue rechazando operaciones sobre reservas ajenas. Pruebas20 PG incluyen identidad ajena, ficha manual y acceso denegado. La asociación auditada por el dueño de una ficha manual queda como procedimiento pendiente, no se creó un bypass ni un módulo de fusión.

## 8. Confirmaciones

La propuesta persiste intención y mensaje, luego usa el transporte oficial existente para reply buttons Confirmar/Volver. La prueba exige capacidad aleatoria, intención, contacto, conversación, contexto de entrega, vigencia y estado. El modelo no recibe el token. «Sí», un rótulo o un ID escrito por la IA no confirma. Al procesar un button_reply válido se guarda prueba y despacho en la misma transacción que el mensaje.

Crear, mover y cancelar usan los mismos comandos transaccionales y recibos F3/F5. Confirmación repetida no duplica el comando. Handoff y pausa revocan propuestas. Botón vencido/ajeno/contexto incorrecto no muta; requiere nueva oferta o intervención. La interfaz muestra el resultado solo después del recibo confirmado.

## 9. Duplicados, reintentos y pérdida de respuesta

Message ID igual/contenido igual no genera otro despacho; replay con contenido alterado se rechaza. La intención/operationKey permite recuperar el resultado guardado antes de repetir. La prueba de integración ejercita respuesta perdida y recuperación con capacidad exacta del mismo remitente/contexto.

La entrega interactiva reclama una vez el envío en estado durable antes de la red. Ante acuse incierto devuelve error explicativo503 y no reenvía automáticamente el POST a Meta. Una respuesta auténtica con la capacidad correcta puede recuperar el wamid perdido. Sin ella: revisión humana/nueva propuesta. Una caída entre reclamar y enviar también necesita revisión; se prioriza evitar duplicados, no se promete entrega garantizada. **Exactly-once se refiere al comando en PostgreSQL, no a la red.** El envío textual general conserva la política histórica y podría repetir un texto si se perdió el acuse, sin repetir la reserva.

## 10. Estados y contenido

pending→sent→delivered→read; failed tardío no degrada delivered/read. Un acuse real delivered/read puede recuperar failed. Se usa comprobación del estado leído al actualizar. Si el acuse precede al guardado del wamid, el evento durable se reintenta; si el mensaje nunca aparece, termina en error visible para revisión. Fallo de entrega no crea ni revierte por sí solo una reserva.

Eventos antiguos no retroceden la última entrada ni revocan una oferta posterior. Entrantes y estados se procesan separados. Adjuntos soportados siguen el camino original de Inbox, se conservan y derivan sin IA automática: no se pierden por habilitar Barbería ni se usan transcripciones como consentimiento. Esta rama adicional se comprobó en integración PG; el recorrido visual fue de texto y botones.

## 11. Handoff y fallos

Se conservaron solicitud humana, pausa, contexto y revocación. Se comprobó visualmente «Quiero hablar con una persona»: acuse y conversación en atención humana, sin nueva automatización. El fallo determinista del proveedor dio explicación comprensible, no confirmó una reserva y derivó. No se llamó a un proveedor real para provocar un fallo.

Nea detenido: Inbox conserva el entrante y el outbox aplica sus reintentos/derivación existentes; no se afirma una reserva ni se fabrica un mensaje exitoso. El aviso global informa la conexión no comprobada. Este caso no promete respuesta instantánea al cliente si el proceso que debe redactarla está caído; el equipo debe revisar Inbox/errores de despacho.

## 12. Aviso de IA y origen

Causa: se evaluaban credenciales de proveedor guardadas en Vocero incluso cuando Nea usa su propia configuración. Ahora se distingue salud/fuente declarada del cerebro, CRM sin clave/pausado, fuente desconocida y simulación. Proveedor propio sano no produce el falso bloqueo CRM; cerebro caído y modo de pruebas siguen visibles. Health **no valida saldo, vigencia de la clave ni una inferencia externa**. Casos de fuente propia/CRM/caída están cubiertos en unitarias; navegador mostró simulación y luego Nea detenido.

Agenda y detalle leen `creation_channel`, con WhatsApp·IA/humana, panel, sin turno y legado. No se alteraron datos históricos para aparentar otra procedencia. Una etiqueta WhatsApp·IA en datos sintéticos indica el canal lógico, no WhatsApp real.

## 13. Pruebas ejecutadas

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Base F5 Vocero antes del commit | APROBADO:1519, lint/typecheck | `fase6a-vocero-base.log` |
| Base Nea, código sin cambios posteriores | APROBADO:650,0 omisiones | `fase6a-nea-base.log` |
| Vocero final, incluido callback separado | APROBADO:1542 en133 archivos; lint/typecheck | `fase6a-gates-definitivos.log` |
| Meta/PostgreSQL | APROBADO:20 escenarios | `fase6a-pg.log` |
| Regresiones PostgreSQL F1/F2/F3/F4/F5 | APROBADO:18/25/38/38/25 | logs `fase6a-test-barberia-*.log` |
| Compilación producción final | APROBADO: imagen final compilada y humo visible de lectura | `fase6a-build-cierre-definitivo.log` |
| Texto/propuesta/botón/Agenda/origen/historia | APROBADO, navegador visible | capturas10–24 y snapshots SQL |
| Solicitud humana/fallo simulado proveedor | APROBADO, navegador visible | capturas22/23 |
| Aviso con Nea parado | APROBADO, navegador visible | captura25 y humo final |
| Propietario/originales sin alteración | APROBADO | `integridad-verificada.json`, estados antes/después/cierre |

No sumar estas cifras como casos únicos: hay regresiones repetidas y pruebas de capas distintas. Se ejecutaron scripts de prueba propios del proyecto, no scripts de instalación externos. La base de Meta PG se llama `barberia_fase5_meta_test`; la visible `barberia_fase5_meta_http_test`; las regresiones se repitieron sobre PostgreSQL temporal aislado con migraciones actuales.

**Recorrido visible reproducible realizado:** abrir arnés local, identidad B sintética, consultar catálogo/disponibilidad, proponer Corte30min/40.000PYG con Carlos03/11 a10:00; consultar0 reservas antes del botón; confirmar; verificar1 reserva en Agenda y cliente; proponer Ana11:00 y confirmar; proponer cancelación y confirmar; comprobar historial cancelado. Resultado físico único `bk_9d5wmfi00olihwzxfdli`, versión1→2→3, estado cancelada. Hay exactamente un evento/comando de crear, uno de mover y uno de cancelar;0 cobros y0 solapamientos. En PostgreSQL11:00 local corresponde14:00 UTC. Después se probó caída de proveedor en B y solicitud humana en C.

**Incidencias conservadas, no ocultadas:** el servidor Next de desarrollo en frío excedió el timeout CRM/arnés, dejó derivaciones seguras y0 reservas en los primeros intentos. Se separó núcleo compilado de UI de fixture y se amplió el timeout local con error estructurado. Un intento de cancelación encontró el navegador en Inbox; no se presume causa ni se lo contabiliza aprobado. Se consultó el resultado y se reabrió el hilo sin añadir mensajes/revocar propuestas; luego se canceló una vez. La apertura de un hilo QA existente ahora es de solo lectura. La conexión de proxy inicial apuntó a un alias duplicado histórico y recibió403; no creó registros allí y se cambió a nombres únicos.

Una fixture histórica F3 tenía una función SQL vieja incompatible con su journal; se conservó sin reparar y se repitieron regresiones en PG temporal limpio, que aprobó. Los logs previos quedan como diagnóstico, no como resultado final. Los intentos iniciales agregaron fixtures en bases de pruebas históricas, nunca en la base del dueño. No afirmar que todas las bases auxiliares quedaron sin escrituras.

El recorrido visual se realizó con el núcleo compilado de la lógica textual; después se preservó además la rama de adjuntos y se separó el origen público del callback, verificadas en PG/unitarias. El humo final comprueba el artefacto final en lectura, sin repetir innecesariamente operaciones. No presentar un H01 nuevo con cobro: se probó el recorrido del canal, y H01 F5 conserva su evidencia previa.

## 14. Pruebas no ejecutadas

**NO EJECUTADO:** challenge desde Meta, suscripción real, token/Phone Number ID real, envío/recepción en teléfono, botones/rendición/códigos de error reales, plantillas y cobros de Meta, cuotas/capacidad de la cuenta, TLS/allowlist desde Internet, reinicio de una infraestructura pública, nueva inferencia Gemini o nuevo H01 financiero. No se hicieron porque corresponden a F6B o a uso externo adicional. No hay bloqueos internos de pruebas offline pendientes; la compatibilidad efectiva con la cuenta/versión de Cloud API se debe verificar en F6B.

## 15. Evidencias e integridad

Carpeta `C:\Proyectos\Barberia_crm_dev\evidencias-fase6a`. Incluye logs finales, inventario/hash, estados Git/Docker, snapshots SQL sin secretos y `navegador/` con capturas PNG/DOM y metadatos de red. Los PNG no fueron editados. No contienen claves reales. Los secretos ficticios se usan solo en fixtures, no sirven contra Meta.

`integridad-verificada.json` comprueba hashes de todas las tablas de dominio con organization_id en `barberia_dev`, iguales antes/después. Dueño:0 reservas/0 cobros, sin fixtures. QA HTTP anterior:18/5; Gemini QA anterior:5/2, conteos sin cambios. No se afirma igualdad fila a fila de esas dos QA antiguas solamente por sus conteos. Repositorios originales limpios. Nuevos eventos Meta cifrados y todos los registros de uso del recorrido con provider simulator/basis simulated.

## 16. Docker y aislamiento

Entorno nuevo en red interna `barberia_meta_qa`, sin ruta externa para núcleo/Nea/mock. PostgreSQL existente, **base QA separada**, sin copiar datos del dueño. Única exposición del visor local: `127.0.0.1:3700`, proxy sin credenciales. El núcleo de negocio corre como producción compilada; el arnés separado es development y sus endpoints dan404 incondicional en producción. Tres identidades sintéticas y allowlist explícita. Mock Graph no tiene salida real; claves ficticias únicamente en memoria/configuración de contenedor.

Al cierre: núcleo compilado final y proxy local activos; arnés development y Nea QA detenidos; Nea Gemini real detenido. Imagen `barberia-dev/vocero:meta-fase6a-cierre-20261102`, ID `sha256:3e5822ea1724831064077fe398c610db25ee9082570cfa5ef63f68ad8ea34ebb`. Se conservaron los contenedores anteriores detenidos para evidencia; no se borraron bases ni volúmenes. Los auxiliares de prueba se detuvieron. Las redes originales del auxiliar se restauraron. No se modificaron la instalación Etapa2 ni los servicios del dueño; el contenedor PostgreSQL se conectó adicionalmente a la red QA. Los estados/IDs/imágenes de Etapa2 constan en snapshots. Dockerfile y dependencias de producto no se modificaron.

El visor3700 **NO es una entrada pública segura**: incluye administración y arnés. Nunca apuntar a él un túnel. Reiniciar la automatización local exige habilitar deliberadamente los auxiliares QA; al cierre no queda Nea real consumiendo.

## 17. Git final

Vocero: rama `feature/barberia-whatsapp-meta`, HEAD F5 `e9f8e1645a0aed1d8e6752a33e3ede8bfd528d1d`, cambios F6 sin staging ni commits. Nea: rama F5 y HEAD `e84e75aeea06bf1ab058410163e0dd0adf7f3b43`, árbol limpio. `main` conserva Vocero `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4` y Nea `249d05a78bc114fcef16e8ad8160abda362782ec`. Upstream push protegido `disabled://upstream-push-prohibido`; no se hizo push a ningún destino.

Originales OneDrive vocero-crm y nea-agent siguen main, limpios, hashes originales. El escaneo final buscó patrones de claves privadas/proveedor y archivos locales ajenos; resultado sin coincidencias de los patrones revisados, sin candidatos ajenos; `git diff --check` correcto. Es un control acotado, no una certificación universal de ausencia de secretos. Las claves reales históricas de Gemini no se leyeron ni usaron. El detalle revisable de cada archivo se conserva en inventario final. La imagen no se marca con un SHA fuente falsamente limpio: los cambios F6 no están confirmados.

## 18. Configuración Meta pendiente y documentación oficial

Guía operativa detallada: `vocero-barberia/docs/barberia-whatsapp-meta.md`. Consulta oficial02/11/2026:

- [Colección Meta Cloud API](https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api): activos, permisos y contratos existentes.
- [Changelog SDK oficial Meta](https://github.com/meta/facebook-ios-sdk/blob/main/CHANGELOG.md): v26.0 existe y se adoptó en ese ecosistema. **No prueba que sea la versión más reciente/admitida en toda cuenta Cloud API.** Se fijó v26.0 en el ensayo aislado; default legacy globalv25 sin actualización especulativa.
- [Changelog Graph](https://developers.facebook.com/docs/graph-api/changelog/) y [botones actuales](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages/) devolvieron429; [inicio oficial](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started) requirió login. No se eludió el acceso. La [referencia oficial archivada](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/messages/interactive/) respalda el formato reply/button, no certifica las reglas actuales completas.
- [Precios oficiales](https://whatsappbusiness.com/products/platform-pricing/): precios por entregado según categoría/mercado y servicio en ventana24h sin cargo según la página accesible. No se prometió costo cero universal ni tarifa local fija. Confirmar precios efectivos en el panel antes de enviar.

La ventana24h se aplica con los gates existentes; fuera se exige plantilla aprobada, sin fallback de texto libre. Límites de destinatarios/número de prueba, cuotas y fechas de retiro de versión deben verificarse personalmente en el panel. La cifra habitual de cinco destinatarios **no se pudo revalidar** con las páginas accesibles. No dar por aprobado ese punto por memoria o tutorial. Verificar la versión Cloud API vigente es una puerta previa a conectar, no un permiso para usar un número comercial ni activar facturación.

## 19. Valores que debe conseguir el propietario

**No pegarlos en el chat.** Personalmente en Meta Developers, con cuenta propia: app de prueba compatible, WABA de prueba, Phone Number ID de prueba, destinatario verificado y Access Token con vigencia/permisos `whatsapp_business_messaging`/`whatsapp_business_management` aplicables; App Secret en configuración básica. Generar además Verify Token aleatorio independiente. Aceptar condiciones o activar facturación requiere decisión personal, no automatización.

| Dato | Configuración futura |
|---|---|
| WABA ID, Phone Number ID, Access Token | Ajustes→WhatsApp de Vocero, token cifrado por organización |
| App Secret | `META_APP_SECRET` solo runtime servidor Vocero |
| Verify Token | `META_WEBHOOK_VERIFY_TOKEN` runtime y mismo valor para challenge/callback Meta |
| Clave de cifrado persistente | `ENCRYPTION_KEY` protegida en servidor, conservar/respaldar sin exponer |
| Origen administrativo privado | `APP_BASE_URL`, mantener privado |
| Origen HTTPS público limitado | `META_WHATSAPP_WEBHOOK_BASE_URL`, origen sin ruta/usuario/query/fragmento |
| Versión Graph | `META_GRAPH_API_VERSION`, confirmar compatibilidad actual antes de fijar en F6B |
| Destinatarios permitidos | `ALLOWED_WA_IDS` explícita en Nea; nunca vacía para saltar un fallo |

Mantener los simuladores apagados en instancia real y usar Graph oficial. Nea conserva su proveedor autorizado y su límite de uso separado; no necesita token Meta. No guardar secretos en .env del repo, capturas o comandos con eco. Guardar/probar conexión/suscribir en Ajustes llama a Meta: **esperar autorización F6B**.

## 20. Preparación para Fase 6B y decisión recomendada

Recomendación: revisar el diff F6A y autorizar después un piloto acotado, no producción abierta. Primero el propietario completa/verifica activos de prueba, versión vigente y costos; luego autoriza duración, destinatarios, límite Gemini y exposición HTTPS. No se ejecutó ninguno de esos pasos externos.

1. Baseline/respaldo QA y comprobación de servicios, sin datos del dueño. No reutilizar el arnés determinista con claves reales.
2. Preparar proxy aislado con TLS válido que permita **solo GET/POST de la ruta exacta del webhook**. Otros paths/métodos404,1MiB previo a carga, límite de tiempo/conexiones, bytes/HMAC preservados, sin logs de URL/token/firma/cuerpo. DB y Nea privados. No se eligió ni contrató proveedor externo.
3. Si se autoriza túnel, apuntarlo a ese proxy restringido, **nunca a3700/3600/3500/3300 ni al login**. Probar desde fuera bloqueo de administración, `/api/bot/*`, `/api/dev/*`, SSE, media y salud antes de añadir claves reales.
4. Configurar origen público independiente y callback `/api/webhooks/wa/<VERIFY_TOKEN>` en la app correcta. Verificar challenge y suscribir `messages` de la WABA/número correctos. Probar firma mala/receptor ajeno, no solo HTTP200.
5. Autorizar y realizar desde destinatario de prueba: texto, propuesta/botón, reserva real en BD, cambio, cancelación, duplicado, titularidad, entrega/error y handoff. Guardar evidencia del teléfono y de la BD; sin marketing, recordatorios ni número comercial.
6. Cerrar túnel/automatización al terminar, revisar consumo/errores y decidir el siguiente paso.

Riesgos restantes: entrega incierta requiere revisión en lugar de reenvío ciego; vinculación de ficha manual requiere verificación humana; firma/clave rotadas con cola pendiente necesitan procedimiento; health no certifica proveedor; compatibilidad/límites Meta no son demostrables offline; UI QA en frío es lenta y se usa núcleo compilado. La base conserva comandos y aislamiento; no se sostiene una garantía de red exactly-once.

**No se inicia Fase6B, no hay mensajes reales, app Meta, condiciones aceptadas, número comercial, túnel, facturación, commits F6 ni push.** Esta entrega deja las modificaciones locales para revisión.
