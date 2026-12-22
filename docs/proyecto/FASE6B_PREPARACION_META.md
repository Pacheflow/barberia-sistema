# Fase 6B — preparación de la primera prueba oficial

02/11/2026 · America/Asuncion · Raíz: `C:\Proyectos\Barberia_crm_dev`.

**Preparación documental terminada. Fase 6B real NO EJECUTADA y NO declarada completa.** Este encargo no autoriza túneles, suscripciones, activación del canal, consultas autenticadas a Meta ni mensajes/inferencias reales. No se modificó código, configuración de contenedores, credenciales, migraciones, firewall ni repositorios. Se consultó documentación pública y se realizaron inspecciones locales de solo lectura; los únicos archivos nuevos son este informe, evidencia de inspección y plantillas de registro fuera de los repositorios.

## 1. Estado técnico de Fase 6A

Se revisaron `FASE6A_RESULTADOS.md`, los cierres vigentes al comienzo de `VALIDACION_IA_GRATUITA_FASE5.md` y `CORRECCION_FUNCIONAL_GEMINI.md`, instrucciones AGENTS/constitución y arquitectura/especificación. Los dos últimos documentos están en `C:\Users\axele\OneDrive\Desktop\Barberia_crm`, no en la raíz de desarrollo. Son diseño y decisiones; el funcionamiento se contrastó con código y evidencias posteriores. No se reinterpretaron los apartados históricos parciales de F5 como resultado vigente.

La inspección nueva cotejó los hashes del inventario fuente y los 65 archivos del manifiesto de evidencia F6A: **sin discrepancias**. Los árboles/HEAD concuerdan con el cierre anterior. Por ello se conservan estos resultados como **pruebas previas verificadas contra el estado actual**, no como suites reejecutadas en esta preparación:

| Validación previa | Resultado |
|---|---|
| Vocero final | 1.542 aprobadas en 133 archivos; tipos, lint y compilación aprobados |
| Nea, sin cambios F6 | 650 aprobadas, sin omisiones |
| Meta/PostgreSQL | 20 escenarios aprobados |
| Regresiones PG F1–F5 | 18/25/38/38/25 comprobaciones |
| Navegador F6A | Texto, propuesta, botón, crear/mover/cancelar, Agenda, origen, historial, handoff y fallo simulado |
| H01 F5 | Aprobado con Gemini real; todavía no con WhatsApp real |

No se repitieron operaciones visuales ni suites que requieren arrancar auxiliares, porque no cambió código. El recorrido F6A usa Meta simulado y Nea determinista; no acredita conectividad oficial.

Auditoría del contrato actual, sin reconstruir módulos:

| Punto | Evidencia en Vocero (rutas relativas a vocero-barberia) | Conclusión comprobada |
|---|---|---|
| GET challenge | `src/app/api/webhooks/wa/[webhookToken]/route.ts` | Token de ruta/query, modo subscribe, challenge y comparación segura |
| POST/firma | Misma ruta; `src/server/inbox/webhook.ts` | HMAC-SHA256 obligatorio sobre bytes originales antes de JSON; sin secreto503, firma inválida401 |
| Receptor/organización | `src/server/whatsapp/entrada-segura.ts` | Valida Phone Number ID/WABA y evita lotes cruzados; sobre cifrado/revalidado |
| Persistencia/duplicados | `src/server/webhooks/`; `src/server/barberia/whatsapp.ts` | Acuse después de persistir; worker durable; mensaje/prueba/despacho atómicos; replay alterado rechazado |
| Identidad/contacto | `src/server/inbox/identity.ts`; `barberia/whatsapp.ts` | Identidad del canal autenticado; ficha manual sin prueba deriva, no hereda reservas |
| Botones | `src/lib/barberia-whatsapp.ts`; `barberia/whatsapp-entrega.ts`; `barberia/agente.ts` | Reply buttons Confirmar/Volver; intención, contacto, contexto, vencimiento y uso único |
| Agenda | `src/server/barberia/reservas.ts` | Mismos comandos/recibos de F3/F5; modelo no escribe reservas directamente |
| Entrega/reintentos | `src/server/inbox/{send,status}.ts`; `whatsapp-entrega.ts` | Estados monotónicos, envío incierto visible, sin reenvío ciego del botón |
| Handoff/fallos | Despacho Vocero + `nea-barberia/app/{turn,barberia}.py` | Revoca propuestas y detiene herramientas; error no equivale a éxito |
| Origen/aviso | `src/components/bookings/agenda-barberia-client.tsx`; `src/server/ai/aviso.ts` | Origen persistido y estado de Nea, sin falso bloqueo por clave ausente en CRM |

El botón real deberá llegar como `interactive.button_reply`, con ID y contexto auténticos. Se traduce a la misma intención de backend, **nunca a «sí» del modelo**. Compatibilidad efectiva del payload de la cuenta/versión: pendiente de prueba oficial. Las pruebas unitarias `barberia-whatsapp.test.ts`, `status-monotonic.test.ts`, `webhook-publico.test.ts` y el guion `scripts/test-barberia-meta-db.ts` respaldan la preparación offline.

## 2. Versión de Meta: qué pudo verificarse

**v26.0 sigue siendo candidata; NO se certificó como última versión vigente ni su compatibilidad Cloud API para esta cuenta.** La instancia simulada la tiene fijada, mientras el default del código sigue v25.0. No se cambió ninguno.

El [changelog oficial del SDK Meta](https://raw.githubusercontent.com/facebook/facebook-ios-sdk/main/CHANGELOG.md) confirma adopción de Graph v26.0 en release18.1.1 del27/08/2026. Un SDK iOS no demuestra soporte de las operaciones WhatsApp utilizadas.

En esta consulta nueva, el [changelog Graph](https://developers.facebook.com/docs/graph-api/changelog/) y el [changelog WhatsApp enlazado por Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/changelog) devolvieron429. La [guía de inicio actual](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started) exigió login. Se detuvo la consulta de esos recursos; no se usaron cuentas ni mecanismos para saltar su acceso.

**Puerta obligatoria antes de conectar:** el propietario consulta esos changelogs con su sesión, comprueba versión soportada y fecha de retiro, y contrasta el ejemplo del panel con mensajes, reply buttons, webhooks, `subscribed_apps` y `webhook_configuration`. Registrar fecha/enlace/versión en la plantilla de prerrequisitos. Si v26.0 no aparece admitida, detener la conexión y revisar la versión compatible; no sustituir por un número supuesto ni usar el default inadvertidamente. No se puede completar esta verificación solo por una prueba contra mock.

## 3. Activos necesarios

Inventario para el piloto: cuenta propia de desarrollador; Business Portfolio; app de ensayo con caso de uso WhatsApp Business Platform; WABA y número **de prueba**; App ID; Phone Number ID y WABA ID; destinatarios autorizados; token y secretos; callback HTTPS restringido. La [colección oficial Meta](https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api) respalda portfolio/WABA/número y la ubicación general de sus valores en panel/WhatsApp Manager.

Seleccionar solamente activos de ensayo que el dueño controle. Si el panel exige crear un portfolio, verificaciones, términos o datos comerciales, el propietario decide y completa ese procedimiento. No se asume que una cuenta nueva tenga todo habilitado ni se registra/migra un número empresarial para destrabar una prueba. No se necesita introducir un BSP, una segunda agenda ni un SaaS multiempresa.

## 4. Activos ya disponibles

**Confirmados localmente:** adaptador F6A, imagen compilada, BD sintética Meta, contratos de Nea y arnés offline; clave Gemini protegida preparada en F5, con el proveedor real previamente probado. Solo se comprobó la existencia de su archivo protegido; no se recuperó ni verificó la clave en esta tarea.

La BD `barberia_fase5_meta_http_test` contiene una conexión **ficticia**, una reserva cancelada y0 pagos. La BD Gemini tiene5 reservas/2 pagos y ninguna conexión Meta. `barberia_dev` tiene0 reservas/0 pagos y ninguna conexión Meta; no se escribieron datos allí.

**No verificados en la cuenta del propietario:** portfolio, app, WABA, número, destinatarios, permisos y facturación. No se entró a Meta Developers ni se consultaron activos con un token. «No verificado» no significa que el propietario no los tenga.

## 5. Credenciales pendientes y protección

| Valor | Uso y destino futuro | Estado |
|---|---|---|
| Access Token de ensayo | Ajustes→WhatsApp de la nueva QA; cifrado AES-GCM por Vocero | No disponible/verificado para Meta real |
| App Secret | `META_APP_SECRET`, solo servidor Vocero | QA actual usa sustituto ficticio |
| Verify Token | Generación aleatoria independiente; `META_WEBHOOK_VERIFY_TOKEN` y handshake Meta | Crear uno nuevo para el piloto, no reutilizar fixture |
| App ID | Identificar app emisora/permisos; no es contraseña | Pendiente de panel; no hay nueva variable APP_ID obligatoria en el adaptador |
| WABA ID y Phone Number ID | Ajustes→WhatsApp, misma app/número de prueba | Solo IDs ficticios locales |
| `ENCRYPTION_KEY` | Cifrado de Vocero, persistente y respaldada de forma privada | Generar/proteger para la nueva QA; no publicarla |
| Credencial Gemini | Mecanismo protegido existente de F5 | Archivo DPAPI existente; vigencia, cuota y nivel actuales pendientes |
| Clave servicio bot/secretos de sesión | Comunicación privada Vocero–Nea/autenticación | Propios de la nueva QA, fuera del prompt y del control de versiones |

No pegar secretos en chat, capturas, terminal con eco, argumentos de procesos ni Git. No montar el XML DPAPI como si Linux pudiera descifrarlo: conservar el flujo de recuperación en Windows por el usuario autorizado e inyección en memoria usado en F5. Adaptar/validar ese flujo al piloto antes de encender Nea; no exportar la clave a un .env o variable persistente de Docker por comodidad. No se descifró ni movió la credencial ahora.

El token Meta solo lo guarda/usa Vocero, nunca Nea/Gemini. Guardar una conexión desde Ajustes puede probarla y registrar suscripciones: **no hacerlo todavía**. El callback lleva un segmento sensible; también hay que proteger logs de URL y no capturarlo completo.

## 6. Permisos y suscripciones

La documentación oficial Meta de la colección identifica `whatsapp_business_messaging` y `whatsapp_business_management`; `business_management` es condicional para consultar el portfolio, no un permiso a pedir indiscriminadamente. Revisar scopes, recursos asignados y caducidad en el panel propio. No ampliar permisos ni solicitar acceso avanzado/producción automáticamente.

El webhook debe corresponder a la app que firma con ese App Secret, con objeto WhatsApp Business Account y campo `messages`. El código además suscribe la app a la WABA y gestiona override de callback del número (`src/server/whatsapp/connect.ts`). Son dos verificaciones distintas: recibir un challenge o un evento de prueba no demuestra que el número enrute sus mensajes. No usar «Recuperar/forzar webhook» sobre un activo compartido ni sobrescribir overrides ajenos.

**Permisos del modelo comprobados en código:** `nea-barberia/app/barberia.py:schemas/execute` expone catálogo, profesionales, horarios, disponibilidad, ofertas, reservas propias, intenciones y handoff; valida nombres/argumentos y no tiene herramientas de cobro, reportes o edición de precios. `app/turn.py` selecciona ese contrato con perfil Barbería y limita un evento confirmado a la intención existente. El bot usa clave de servicio privada, no sesión de administrador. `vocero-barberia/src/server/barberia/{http,gestion-http}.ts` exige sesión owner/admin para catálogo, atención, pagos e indicadores. Para H01, esos pasos los realiza el operador en la web. El rate limit general del bot no sustituye el presupuesto del piloto.

## 7. Pasos del propietario en Meta Developers

**Recorrido guiado propuesto, no una pantalla de tu cuenta observada.** Los nombres de menú pueden variar; detenerse si el panel no ofrece activos de prueba. Las acciones siguientes no fueron realizadas por Codex.

1. Entrar personalmente en [Mis aplicaciones](https://developers.facebook.com/apps/). Completar login/2FA/registro de desarrollador si se solicita; revisar condiciones antes de aceptarlas.
2. Seleccionar una app dedicada a QA, o crear una de ensayo cuando decidas hacerlo. Buscar el caso de uso de conectar con clientes por WhatsApp; si aparece como producto, elegir WhatsApp. Evitar el flujo de proveedor/Solution Partner y números comerciales.
3. Seleccionar el portfolio propio solicitado por el asistente. Si falta o exige alta comercial/facturación, detenerse y decidir personalmente; no inventar datos.
4. Abrir WhatsApp→Configuración de API/API Setup o Getting Started. Elegir el número marcado **de prueba**. Anotar privadamente App ID, Phone Number ID y WABA ID, sin confundirlos con el teléfono visible.
5. En destinatarios/To, usar la opción de administrar/agregar destinatario, introducir el teléfono de ensayo y completar personalmente su verificación. No pulsar Enviar mensaje de prueba: también sería un envío real.
6. Revisar la versión Graph mostrada y los changelogs indicados en sección2. Registrar versión admitida, cuotas, máximo de destinatarios y condiciones del número. No se certifica «cinco» ni envío ilimitado.
7. Obtener el token de ensayo en el panel y revisar scopes/vigencia. En Configuración básica localizar App Secret. Guardar ambos en el mecanismo privado acordado, nunca aquí. La colección oficial diferencia tokens de usuario y sistema; no asumir que «permanente» significa irrevocable ni crear un usuario sistema productivo para esta preparación.
8. Detenerse ahí: **no configurar callback, suscribir, guardar credenciales en Vocero ni activar automatización todavía**. Se pueden comunicar por texto estados como «número de prueba disponible», versión y límites; no los valores secretos.
9. Solo después de autorización: preparar nueva QA, ingreso restringido y configuración privada; comprobar rutas bloqueadas desde fuera antes de dar a Meta el callback. Mantener `APP_BASE_URL` privado; usar `META_WHATSAPP_WEBHOOK_BASE_URL` para el origen HTTPS del webhook.
10. Con autorización de conexión, configurar callback `/api/webhooks/wa/<VERIFY_TOKEN>`, el Verify Token y campo `messages`; comprobar suscripción WABA/número de la misma app, sin forzar overrides ajenos. Antes del primer mensaje se requiere además autorización del presupuesto de Meta/Gemini.

El [Developer Hub oficial](https://whatsappbusiness.com/developers/developer-hub/) ofrece números de prueba gratuitos y enlaza la guía actual. Esta guía local no reemplaza las condiciones que aparezcan en el panel ni autoriza aceptarlas automáticamente.

## 8. Propuesta de HTTPS y entorno del piloto

**Propuesta para revisión, no desplegada:** nueva instancia QA con la imagen F6A, base exclusiva `barberia_fase6b_meta_test` y esquema Nea separado, catálogo/profesionales ficticios, una organización y operador de ensayo. No clonar datos del dueño ni convertir la QA interna en canal externo. Migraciones existentes se aplicarían solo a la base nueva después de aprobar el montaje, sin editar las históricas.

Flujo previsto: Meta → HTTPS temporal → proxy restringido → webhook de Vocero QA → despacho privado → Nea QA → Gemini autorizado; respuestas por el cliente Graph de Vocero. Mismos comandos de reservas; ninguna conexión entrante a Nea/PostgreSQL. El transporte HTTPS externo o infraestructura aislada se elegirá con el propietario; no se seleccionó, instaló ni contrató un proveedor.

Requisitos del ingreso:

- Permitir exclusivamente GET/POST de **una ruta exacta** `/api/webhooks/wa/<VERIFY_TOKEN>`. Rechazar rutas normalizadas alternativas, codificaciones ambiguas, otros métodos y redirecciones a administración. Dejar el query del challenge y los bytes/cabecera HMAC intactos.
- `/`, login, Ajustes, Inbox, `/api/bot/*`, `/api/dev/*`, health, SSE y media no se publican. HTTPS con certificado válido, límite1MiB antes de cargar el cuerpo, tiempos y conexiones limitados. Sin Basic Auth delante de Meta; la firma permanece obligatoria en aplicación.
- Proxy sin token Meta, clave Gemini ni acceso a PostgreSQL. Redes privadas, usuario mínimo, sin Docker socket ni montajes administrativos. Panel solo loopback/acceso privado, conservando sesión/roles.
- No registrar URI/query/cuerpos/Authorization/firma ni errores que los reproduzcan; conservar contadores y códigos sanitizados. Comprobar también logs del proveedor HTTPS, no solo los del proxy.
- Ruta de salida controlada de Vocero a Graph oficial y de Nea al relay Gemini autorizado. La red Meta actual es interna y no permite ambas salidas: planificarlas en el piloto separado, sin desaislar el mock ni habilitar Internet al arnés.
- Simuladores apagados: `WA_MOCK_ENABLED=false`, `BARBERIA_SIMULATOR=off`, `BARBERIA_META_SIMULATOR=off` en Vocero; `BARBERIA_SIMULATOR=false`, perfil Barbería y `FOLLOWUP_ENABLED=false` en Nea. Graph oficial y versión verificada explícita; nada de fallback a proveedor/modelo pagado. Allowlist de Nea no vacía y limitada a los teléfonos de ensayo con identidad canónica realmente recibida.

**No tunelizar3700,3600,3500 ni3300:** son paneles o el visor mixto. El3700 actual sí expone administración/arnés dentro de loopback y no cumple el filtro público. La referencia [oficial archivada de recepción](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/receivingMessages/) respalda HTTPS, pero no se copiarán su versión antigua ni sus ejemplos de logs con cuerpos.

Antes de conectar: probar matriz de bloqueo y límites localmente, luego desde fuera bajo autorización. Apagado rápido previsto: detener solo transporte HTTPS, luego Nea/egreso QA y retirar suscripción/callback **propios** si se autorizó su configuración; conservar BD/recibos/cola. No usar `down -v`, borrar volúmenes ni parar Etapa2. Si un envío quedó incierto, consultar su recibo antes de cualquier repetición. No se inició hoy ese procedimiento.

## 9. Riesgos de seguridad y límites reales

La allowlist de Nea controla automatización; no sustituye firma del webhook ni registro de destinatarios en Meta. La firma prueba procedencia de la app, no el nombre escrito en el chat. Repetición/caducidad/contexto se siguen comprobando en backend. Contacto manual ambiguo: atención humana, sin fusionarlo para hacer pasar el caso.

Un timeout de envío puede haber ocurrido después de guardar/entregar: no reenviar a ciegas. Exactamente una operación en PostgreSQL no garantiza exactamente un paquete en Internet. El claim único del botón prioriza seguridad y puede requerir revisión humana. No cambiar App Secret o clave de cifrado con eventos pendientes sin plan de rotación.

Un participante real necesariamente aporta su teléfono/WA ID al transporte Meta. Se usará alias QA y contenido ficticio; no datos del dueño/clientes. Antes de inferencias verificar qué campos llegan al proveedor y minimizar identificadores. El nivel gratuito puede usar contenido para mejorar productos según [condiciones/precios de Google](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite); no usar historias reales ni información financiera. Health de Nea no certifica cuota ni clave válida. Código/mock aprobados no prueban payloads, reglas y límites efectivos del activo real.

## 10. Costos, cuotas y presupuesto propuesto

| Concepto | Comprobado públicamente | Pendiente antes de enviar |
|---|---|---|
| Meta prueba | Developer Hub anuncia acceso gratuito a números de prueba | Disponibilidad/condiciones, límite de destinatarios y si el panel exige facturación en esta cuenta |
| Meta mensajes | [Precios oficiales](https://whatsappbusiness.com/products/platform-pricing/): depende de entrega/categoría/mercado; servicio dentro de ventana24h sin cargo | Condiciones exactas del activo; no promesa universal de costo cero ni tarifa local supuesta |
| Fuera de ventana | Gate existente rechaza texto libre; requiere plantilla aprobada adecuada | No se probarán campañas/recordatorios ni se comprará una plantilla para destrabar el piloto |
| Gemini | [Precios oficiales](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite): entrada/salida de gemini-3.5-flash-lite gratuitas en Free Tier | Confirmar proyecto aún Free Tier sin facturación, modelo disponible y cuota suficiente |
| Cuotas Gemini | [Límites oficiales](https://ai.google.dev/gemini-api/docs/rate-limits): RPM/TPM/RPD por proyecto, capacidad variable | Ver límites activos en [AI Studio](https://aistudio.google.com/rate-limit); no asumir15RPM/1000RPD ni usar límites batch como interactivos |
| Infraestructura | Ningún servicio contratado/activado en este encargo | Elegir solución compatible con costo autorizado; si exige tarjeta/pago, detenerse |

**Propuesta de tope, todavía NO autorizada:** 30 mensajes entrantes de participantes,60 salientes totales (IA, botones y manuales) y80 solicitudes externas Gemini, máximo120 minutos. Bloque inicial de conectividad: hasta4 entrantes/6 salientes manuales,0 Gemini; el resto queda para automatización después de comprobar recepción/entrega. Dos identidades participantes de QA para titularidad; si solo hay una, el caso ajeno queda NO EJECUTADO, no aprobado por simulación.

No se garantiza completar todos los escenarios con ese máximo. Las rondas de herramientas/corrección son solicitudes independientes y también cuentan, aunque correspondan a un solo mensaje. Un contador debe reservar presupuesto antes de la llamada y persistirlo entre reinicios; los contadores y corte global Meta/Gemini se deben validar antes de activar el piloto. El control de IA de F5 puede reutilizarse; el cliente Meta actual **no tiene ese tope global del piloto** y el rate limit de bot no lo implementa. Esta preparación define límites y registros, no afirma haber implementado un controlador nuevo.

Sin reintentos automáticos de generación/transporte incierto; detener ante402/429, cuota, credencial inválida, costo no previsto, falta de correlación, destinatario fuera de allowlist o reserva ajena accesible. Los reintentos durables de webhooks/despacho ya existentes se registran aparte y no autorizan repetir efectos ni exceder presupuesto de inferencia. No cambiar a otro modelo/cuenta para saltar un límite. Al alcanzar un tope se detiene automatización/egreso, se conserva Inbox/BD y se registra qué falta.

Se prepararon `prerrequisitos.csv`, `casos-preparados.csv` y `registro-solicitudes.csv` en evidencias. El registro está vacío a propósito. Campos: horaUTC, caso, etapa, identidad_alias, correlación seudonimizada, ordinal/contador, HTTP/error/categoría, tokens conocidos, duración, resultado/evidencia. Sin cuerpos, teléfonos, URLs sensibles, firmas o secretos. Tokens/costo no informados se marcan desconocidos, nunca0 supuesto.

## 11. Escenarios preparados, aún NO EJECUTADOS con Meta

La matriz CSV contiene22 casos. Todos parten de versión/permisos/presupuesto/TLS aprobados, QA ficticia y participantes verificados. Usar fecha/hora futura disponible al ejecutar; no copiar un horario histórico de F6A.

| Grupo | Casos y criterios de aprobación futura |
|---|---|
| A01–A05 Conectividad | Entrante real en Inbox; salida recibida en teléfono; identidad canónica; acuses sent/delivered/read o fallo explícito; replay de mismo webhook sin duplicados |
| B01–B04 Información | Servicios, precios y horarios coinciden con catálogo; disponibilidad consultada al backend y sin horarios inventados |
| C01–C07 Reservas | Propuesta sin reservar, texto inválido no confirma, botón vinculado crea una sola, Agenda/origen correctos, reprogramar mismoID/versión, cancelar después de botón, historial coherente |
| D01–D05 Seguridad | Reserva ajena intacta, botón repetido sin efecto extra, proveedor caído deriva sin falso éxito, solicitud humana detiene herramientas, respuesta perdida recupera recibo sin nueva reserva |
| E01 H01 | WhatsApp→Gemini→botón→reserva→Agenda; operador registra asistencia/atención realizada, un cobro ficticio y verifica estadísticas/historia; luego otra cadena de cambio/cancelación |

Para E01 usar una atención del día en una franja realmente disponible y esperar su inicio permitido: no falsear reloj ni saltar validaciones de servicio realizado. Cobro ficticio es un registro QA, no un cargo a tarjeta/banco. El bot no hace esa parte. Conciliar indicador por fecha local y0 solapamientos, un evento/recibo por operación, importe ficticio y revisiones. Un HTTP200 o texto del modelo no aprueba H01.

Replays y pérdida se preparan desde evidencia autenticada del canal de QA, conservada cifrada/restringida; no copiar capacidades en una planilla pública, no inventar una firma de Meta ni alterar la identidad para aparentar un evento real. Si no puede inyectarse una pérdida/replay de forma controlada y autorizada, marcar el caso NO EJECUTADO y conservar la cobertura offline previa, sin equipararla.

Estados futuros: **APROBADO, FALLIDO, BLOQUEADO, NO EJECUTADO**. Hoy los22 son NO EJECUTADO. El máximo de mensajes tiene prioridad sobre completar el listado; no ampliar automáticamente. Guardar capturas visibles del teléfono/CRM sanitizadas antes de compartir, snapshots de negocio y contadores. No reutilizar registros reales ni modificar `barberia_dev`.

## 12. Git

| Repositorio | Rama | HEAD | Árbol |
|---|---|---|---|
| vocero-barberia | feature/barberia-whatsapp-meta | `e9f8e1645a0aed1d8e6752a33e3ede8bfd528d1d` | Cambios F6A conservados; sin staging |
| nea-barberia | feature/barberia-integracion-ia | `e84e75aeea06bf1ab058410163e0dd0adf7f3b43` | Limpio |

Main conserva Vocero `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4` y Nea `249d05a78bc114fcef16e8ad8160abda362782ec`. Originales OneDrive enmain, limpios, mismos hashes originales. Upstream push deshabilitado en ambos (`disabled://upstream-push-prohibido`, protocolo never). No commits, ramas, staging, remotos nuevos ni push en esta preparación. No se editó ningún archivo dentro de los repositorios.

## 13. Docker

Inspección nueva guardada sin valores secretos en `evidencias-fase6b-preparacion-20261102/estado-verificado.json`.

| Servicio | Estado observado |
|---|---|
| barberia-meta-core | Activo/sano, imagen F6A `sha256:3e5822ea1724831064077fe398c610db25ee9082570cfa5ef63f68ad8ea34ebb`; producción, Graph mock, secreto ficticio, sin origen público |
| barberia-meta-acceso-local | Activo, solo127.0.0.1:3700; visor mixto, no publicar |
| barberia-meta-mock | Activo, red interna, sin puerto de host |
| barberia-meta-vocero (arnés) | Detenido |
| barberia-meta-nea | Detenido, determinista, allowlist3 sintética |
| barberia-gemini-vocero | Activo/sano, solo127.0.0.1:3600; imagen histórica F5, no usarla como artefacto F6A |
| barberia-gemini-nea | Detenido; modelo gemini-3.5-flash-lite; allowlist vacía en configuración histórica: **no encender así contra el canal real** |
| Auxiliares de pruebas | Detenidos |
| PostgreSQL desarrollo | Activo/sano, sin puerto de host; bases QA separadas |
| Etapa2 | Servicios originales activos; solo puertos locales; no se tocaron |

`barberia_meta_qa` es interna; `barberia_gemini_qa` no lo es. No confundir ausencia de puerto publicado con imposibilidad de salida a Internet. No se arrancó/detuvo/recreó ningún contenedor ni se cambió ninguna red en esta preparación. Los health antiguos unhealthy de contenedores detenidos no se presentan como fallos nuevos de servicios activos.

## 14. Requisitos pendientes y decisión

**La preparación está lista para revisión; la conexión real permanece condicionada.** Falta verificar versión Cloud API en documentación/panel autenticado; disponibilidad y pertenencia de activos de prueba; límites/tarifas/permisos; protección y vigencia de credenciales; aprobación del transporte HTTPS y destinatarios; montaje separado con egreso/allowlist mínimos; verificación del corte de presupuesto; prueba de rutas bloqueadas y posterior matriz real. No declarar compatibilidad de cuenta o costo cero por tener un mock aprobado.

No se necesita implementar otra agenda ni cambiar los contratos de reserva para preparar esa prueba. Si la documentación/payload real exige adaptar algo, registrar evidencia y revisar el alcance antes de cambiar código. El rechazo429 de documentación es una limitación de verificación, no un permiso para eludir controles ni un motivo para activar servicios.

### LO QUE CODEX YA PREPARÓ

- [x] Inspección del código/contratos y documentación vigente; continuidad F5/F6A verificada por hashes y Git.
- [x] Inventario local sin secretos, estado Docker/BD y distinción entre activos reales no verificados y fixtures.
- [x] Guía del propietario, propuesta de ingreso mínimo, apagado, presupuesto propuesto y22 casos con registro vacío.
- [x] Fuentes oficiales consultadas, límites de acceso declarados y ningún cambio de producto/servicios.

### LO QUE DEBO CONFIGURAR YO

- [ ] Entrar personalmente en Meta Developers y revisar condiciones.
- [ ] Seleccionar/obtener activos de prueba y destinatarios de ensayo; no número empresarial real.
- [ ] Verificar versión Cloud API soportada y límites/condiciones en el panel.
- [ ] Obtener/proteger credenciales fuera del chat/Git y comunicar solo estados no sensibles.
- [ ] Confirmar Gemini aún Free Tier sin facturación y revisar cuotas activas.

### LO QUE REQUIERE MI AUTORIZACIÓN

- [ ] Elegir transporte y montar el piloto separado con salida controlada.
- [ ] Publicar el ingreso HTTPS exacto y su tiempo de vida; nunca el panel.
- [ ] Configurar callback/suscripciones reales y probar credenciales contra Meta.
- [ ] Activar canal/Nea y aprobar destinatarios,30 entrantes/60 salientes/80 solicitudes Gemini o un máximo distinto explícito.
- [ ] Autorizar por separado cualquier ampliación o costo; no hay consentimiento de pago implícito.

### LO QUE SIGUE PENDIENTE PARA LA PRIMERA PRUEBA REAL

- [ ] Verificaciones externas anteriores y credenciales seguras listas.
- [ ] QA ficticia aislada con simuladores apagados, allowlist efectiva y controlador de presupuesto comprobado.
- [ ] HTTPS/TLS, firma, límite de cuerpo, sanitización y bloqueo externo de rutas administrativas comprobados.
- [ ] Ejecutar conectividad mínima autorizada, luego matriz/H01 con evidencias del teléfono, CRM y PostgreSQL.
- [ ] Cerrar exposición/automatización, conciliar uso/errores y decidir el siguiente paso.

**Se detiene aquí. No hay túnel público, webhook configurado en Meta, canal activado, mensajes reales, inferencias nuevas, facturación, commits ni push. Fase6B no está completada.**
