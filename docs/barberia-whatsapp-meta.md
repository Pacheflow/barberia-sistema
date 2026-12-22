# WhatsApp oficial — preparación Fase 6A

02/11/2026. Canal preparado para pruebas offline. **No es una prueba de WhatsApp real, ni autoriza Fase 6B.** No se creó una app Meta, registró número, abrió túnel, aceptó condiciones ni habilitó facturación. La ejecución de Nea con Gemini sigue detenida.

## Arquitectura reutilizada y límites

WhatsApp Cloud API → webhook Vocero → evento cifrado durable → ingesta/identidad/Inbox → outbox de despacho HMAC → Nea → herramientas HTTP de Barbería → mismos comandos PostgreSQL. Respuestas siempre por Vocero/cliente Graph existente. No otra agenda, base de reservas ni bot. Nea nunca recibe el token Meta.

Se reutilizan `src/server/webhooks/{recibir,eventos,worker,procesar}.ts`, `src/server/inbox/{identity,ingest,send,status,window}.ts`, `src/server/dispatch/`, `src/server/whatsapp/{credentials,connect,templates,template-events}.ts`, `src/lib/meta/client.ts`, `src/server/barberia/agente.ts`, `reservas.ts` y las intenciones/recibos F5. Nea conserva `app/dispatch*`, `turn.py`, `barberia.py`, `crm.py`, `barberia_usage.py` y sus gates.

## Entrada, identidad y consentimiento

GET `/api/webhooks/wa/<VERIFY_TOKEN>`: modo subscribe, token y challenge obligatorios; token de ruta y query con comparación segura. POST requiere App Secret, `X-Hub-Signature-256` y HMAC-SHA256 sobre bytes originales antes de parsear. Falta de secreto:503; firma ausente/incorrecta:401; estructura inválida:400; receptor/WABA desconocidos o lote mixto:404; error de persistencia:503. No seguir redirecciones públicas para exponer otras rutas.

`entrada-segura.ts` valida estructura y todos los receptores, sin elegir el primer tenant de un lote mixto. El cuerpo original y su firma se cifran AES-GCM en el evento existente; al procesarlo se vuelve a comprobar firma, organización y conexión. Los eventos históricos sin sobre autenticado no crean autoridad de Barbería. No se guardan tokens de botones en claro dentro de los nuevos eventos durables. Los mensajes/propuestas que ve el modelo contienen resumen e identificadores públicos, sin capacidades.

`barberia/whatsapp.ts` usa el remitente autenticado y los resolutores existentes. Un contacto nuevo del canal obtiene principal inmutable. Un contacto existente necesita principal WhatsApp previo y coherente. La coincidencia con una ficha manual sin prueba se deriva a persona, sin acceso a reservas antiguas. Resolver teléfono/BSUID contra dos contactos diferentes se rechaza para verificación humana; no se fusionan. Un nombre o teléfono escrito por cliente/modelo no identifica otra persona. Para una ficha manual, el dueño debe verificar y asociar de forma auditada antes de habilitar acceso a su historia; **no se implementó una herramienta de fusión ni un bypass para este piloto**.

Mensaje entrante, prueba de consentimiento, ventana/unread y deuda de despacho se confirman juntos. Los IDs de mensaje son únicos. Replay alterado se rechaza; duplicado igual no despacha otra vez. La ventana usa máximo temporal, evitando que un evento atrasado la retroceda. El outbox y los leases existentes sobreviven a una caída después del commit. SSE se publica después del commit.

La oferta usa botones reply oficiales: Confirmar/Volver. Token aleatorio cifrado/hash, intención, contacto, conversación, contexto del mensaje de entrega y vencimiento deben coincidir. La BD vuelve a exigir la prueba; un sí, rótulo, booleano o respuesta LLM no confirma. Crear/mover/cancelar usa las transacciones originales y sus recibos; cualquier reintento usa la misma intención/operationKey. Handoff/pausa revocan propuestas. Un botón inválido/vencido queda en bandeja y no despacha automáticamente una mutación; requiere propuesta nueva o intervención humana.

## Entrega incierta y estados

Intención y mensaje saliente se guardan antes de hablar con el transporte. Una reclamación durable permite un solo intento de entrega de ese botón. Si se pierde el acuse, no se repite el POST a Meta. Se conserva pendiente/failed con explicación, sin anunciar éxito. Una respuesta auténtica del mismo remitente con la capacidad exacta puede recuperar el wamid perdido y confirmar; si no hay esa prueba, revisión humana/propuesta nueva. Si el proceso cae antes de enviar tras la reclamación, tampoco se inventa entrega: queda para revisión. Esta política prioriza evitar duplicados sobre reintentar automáticamente mensajes inciertos.

No se promete exactly-once de red. La garantía exactly-once corresponde al comando/recibo en PostgreSQL. El envío de texto general conserva la política histórica de Nea; podría repetirse un texto ante un resultado de transporte incierto, sin repetir una reserva. No se añadieron campañas ni recordatorios.

Estados de entrega separados de entrantes: pending→sent→delivered→read; un failed tardío no pisa delivered/read. Un acuse delivered/read auténtico puede recuperar failed. La actualización comprueba el estado leído para evitar carreras. Un acuse que precede al guardado del wamid se reintenta con el evento durable; si nunca aparece el mensaje, se agota y se señala para revisión en salud/ajustes. Fallo de entrega no revierte ni vuelve a crear la reserva.

Si Nea está caído, el despacho durable reintenta según la política existente y termina en handoff; el entrante permanece en Inbox. Si el proveedor falla durante el turno, Nea conserva el acuse seguro y handoff F5. Si hubo posible escritura, consulta por intención/recibo antes de repetir. Ningún fallo confirma un turno inexistente.

## Aviso de IA y origen

`ai/aviso.ts` distingue credenciales CRM y salud/fuente declarada del cerebro. Nea sano con llave propia no se marca inoperante por falta de llave en Vocero. Cerebro caído, proveedor CRM ausente/pausado, fuente desconocida y modo determinista tienen mensajes diferenciados. El health es conectividad/configuración declarada, **no prueba saldo, vigencia de la clave ni disponibilidad efectiva del proveedor externo**; los fallos de turno siguen visibles mediante handoff. No se añadió interruptor comercial.

Agenda utiliza `creation_channel`: WhatsApp·IA, WhatsApp·Atención humana, Panel manual, Sin turno o Legado. Los datos F5 de simulación conservan su origen lógico WhatsApp·IA; ese rótulo no convierte una prueba en un envío real. Se corrigió la presentación, no los hechos históricos.

## Configuración que realizará personalmente el propietario en Fase 6B

1. Abrir [Meta Developers](https://developers.facebook.com/apps/) con su propia cuenta. Crear/seleccionar una app de prueba compatible con WhatsApp Business Platform. El propietario acepta condiciones/permisos y crea los activos; no usar números comerciales ni otra cuenta por conveniencia.
2. En el panel WhatsApp/API setup o Getting Started de esa app, localizar WABA y número **de prueba**. Obtener WABA ID y Phone Number ID (no confundirlo con el número visible). Agregar/verificar personalmente el destinatario de prueba permitido. Los rótulos/límites exactos del panel deben comprobarse allí: parte de la documentación actual exige iniciar sesión.
3. Obtener el Access Token de prueba y comprobar en el panel vigencia/permisos `whatsapp_business_messaging` y `whatsapp_business_management`. Un token temporal no sirve como secreto permanente de producción. No pegarlo en chat, capturas, terminal con eco ni Git.
4. Obtener App Secret en configuración básica de la app y guardar el secreto en la configuración segura de runtime de **Vocero**, no en Nea ni en una variable del frontend. Configurar `META_APP_SECRET`. Mantener `ENCRYPTION_KEY` privada y persistente para el cifrado del CRM. No crear archivos .env de credenciales dentro de repositorios.
5. Generar un Verify Token largo, aleatorio e independiente del Access Token/App Secret. Configurar `META_WEBHOOK_VERIFY_TOKEN` en Vocero; ese mismo valor va en la verificación Meta y en el segmento privado de callback. No exponerlo en logs de acceso.
6. Solo tras autorizar F6B, preparar la instancia de ensayo con Graph oficial y `META_GRAPH_API_VERSION=v26.0`, `BARBERIA_CATALOGO=on`, `BARBERIA_AGENT=on`, `AGENDA=on`, `BARBERIA_META_SIMULATOR=off`, `BARBERIA_SIMULATOR=off`. Conservar allowlist explícita de destinatarios en `ALLOWED_WA_IDS`; no vaciarla para hacer pasar una prueba. No reutilizar las credenciales ficticias ni conectar una clave real al arnés determinista.
7. En Ajustes→WhatsApp, el propietario configurará WABA ID, Phone Number ID y token. Vocero cifra el token por organización. **Guardar/probar conexión y suscribir puede llamar a Meta: no hacerlo durante F6A.** App Secret/Verify Token son configuración servidor y no se deben enviar al chat.
8. Mantener `APP_BASE_URL` con el origen privado de administración y configurar `META_WHATSAPP_WEBHOOK_BASE_URL=https://<origen-publico-del-proxy-limitado>` en Vocero. Solo se admite origen HTTPS sin usuario/contraseña, ruta, query ni fragmento; no se cambia el login ni otros canales. Sin esta variable se conserva el comportamiento anterior. Configurar el callback HTTPS público limitado a `/api/webhooks/wa/<VERIFY_TOKEN>`; verificar challenge y suscribir el campo `messages` de la WABA/app correspondiente. La suscripción debe corresponder a la misma app que firma con ese App Secret. No suscribir cuentas ajenas. Comprobar permisos y recursos realmente asignados en el panel.
9. Tras autorización de envío y límite de uso Gemini, encender Nea de prueba con proveedor autorizado, identidad allowlisted y seguimiento desactivado. Un mensaje escrito por el destinatario al número de prueba abre la ventana. Probar texto→propuesta→botón→Agenda→mover→cancelar→repetición→handoff; observar acuses reales. Cerrar la automatización y exposición al terminar. No afirmar aprobación por ver solo HTTP200.

No se garantiza que todas las cuentas dispongan del mismo número de destinatarios, límites, permisos o activos gratuitos. La cifra habitual de cinco destinatarios de prueba **no pudo revalidarse en la documentación oficial accesible sin login**; confirmar el límite mostrado en el panel antes de la conectividad real. No registrar ni migrar el número comercial para resolver un bloqueo del número de prueba.

## Documentación oficial y costos (consulta 02/11/2026)

- [Colección oficial Meta de Cloud API](https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api): activos, tokens, permisos y referencias de inicio. Se reutiliza el transporte HTTP existente; no instalar SDK ni importar la colección con secretos.
- [Changelog oficial del SDK de Meta](https://github.com/meta/facebook-ios-sdk/blob/main/CHANGELOG.md): release18.1.1 cambió el default Graph a v26.0. Es evidencia primaria de esa versión en el ecosistema Meta. El [changelog Graph](https://developers.facebook.com/docs/graph-api/changelog/) devolvió429; no se afirma haber leído su lista completa ni que v26 sea la última disponible para cada cuenta. Se fija v26 para el ensayo preparado; verificar en el panel/changelog compatibilidad Cloud y fecha de retirada antes de F6B. El default legacy del núcleo sigue v25; no se actualizó globalmente por inferencia.
- [Documentación oficial de inicio](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started) exigió login. No se eludió. [Botones](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages/) también devolvió429. La [referencia oficial archivada del SDK WhatsApp](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/messages/interactive/) confirma el formato reply/button e IDs, pero no sustituye la comprobación actual de Meta en F6B.
- [Precios oficiales WhatsApp Business Platform](https://whatsappbusiness.com/products/platform-pricing/): la página accesible describe cobro por mensaje entregado, categoría y destino; mensajes de servicio en ventana de24h sin cargo. No se fijó una tarifa local ni prometió costo cero para toda la operación. [Documentación de precios](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) requiere login. Confirmar tarifas/condiciones efectivas del activo en el panel, sin activar facturación automáticamente.

La ventana de servicio se renueva con cada entrante. Texto libre y botones de esta integración solo se envían dentro de la ventana permitida; fuera, la puerta existente rechaza y no recurre a un texto libre alternativo. Reabrir contacto requiere plantilla aprobada y condiciones/consentimiento de Meta, mediante los módulos existentes. Plantillas pueden tener costo según categoría/mercado/ventana. No se añadieron marketing, recordatorios ni envíos proactivos. Los límites de envío y destinatarios son los de la cuenta, y deben verificarse antes de un piloto.

## HTTPS: plan, sin despliegue

Preferir un proxy de entrada aislado en una red de prueba, con TLS válido, que solo reenvíe GET/POST a la ruta exacta del webhook. Un túnel temporal autorizado, si se elige después, apunta **al proxy limitado**, nunca al puerto administrativo de Vocero. No se contrató ni eligió un proveedor externo de túnel.

El proxy local de QA3700 muestra administración y arnés SOLO en loopback y **no sirve como entrada pública**: no apuntar un túnel a3700,3600,3500 ni3300. Crear el proxy limitado descrito aquí únicamente con autorización F6B.

El proxy debe devolver404 para `/`, `/login`, `/api/bot/*`, `/api/dev/*`, `/api/events`, `/settings/*`, media, health y cualquier otra ruta; rechazar otros métodos, limitar cuerpo1MiB, tiempos/conexiones y preservar cuerpo crudo y cabecera de firma. No reescribir ni parsear JSON antes de HMAC. Desactivar/redactar logs de URL/query/cuerpo/firma. PostgreSQL/Nea siguen solo en redes privadas sin puertos públicos; interfaz administrativa ligada a loopback o acceso privado. Probar el allowlist de rutas desde fuera antes de poner credenciales reales.

En F6B: autorizar proveedor/exposición/tiempo/destinatarios; respaldo y baseline de QA; crear proxy/túnel; verificar TLS y bloqueo de rutas; challenge; configurar suscripción; mandar solo pruebas autorizadas desde número de prueba; comprobar estados y fallos; documentar y cerrar túnel/automatización. El cierre real de F6B requiere evidencia del teléfono/Meta y de la BD; F6A no la sustituye.


## Resultado local y ramas de contenido

Las entradas de texto y button_reply de Barbería usan la prueba autenticada descrita arriba. Los adjuntos soportados conservan la ingesta/media de Inbox, con despacho IA suprimido y derivación para revisión; una transcripción no es consentimiento. Se comprobó esa rama en PostgreSQL, además del recorrido visual de texto y botones.

La QA visible se ejecutó con núcleo de negocio compilado en producción y arnés separado de desarrollo sobre la misma base sintética; los mocks de la aplicación de producción permanecen cerrados. Una compilación en frío de Next dev había excedido el timeout del CRM y derivó sin reservar: no era una validación de Meta ni un caso feliz. Los resultados, limitaciones y evidencias están en el informe raíz FASE6A_RESULTADOS.md. Al cierre Nea y el arnés quedan detenidos, sin uso de proveedor externo. No exponer el proxy local de QA a Internet.
