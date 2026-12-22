# Especificación funcional de Barbería — conciliación con la implementación actual

Revisión documental posterior a Vocero `b648d1b` y Nea `e84e75a`. La [referencia vigente](ESTADO_ACTUAL.md) distingue implementación y validación. Esta actualización no desarrolla funciones ni certifica pruebas nuevas.

## Cambio incorporado: equipo y roles

La decisión original de postergar Recepción y las cuentas de Profesionales fue superada por la implementación de Parte3. Hoy existen `owner`, `admin`, `recepcion` y `profesional`. Ver [matriz y reglas](../roles-y-accesos.md). La restricción owner/admin del cuerpo histórico ya no describe todas las operaciones actuales.

- Dueño/Admin configuran; Dueño gestiona Admin/Recepción/Profesional y Admin solo Recepción/Profesional, sin administrar cuentas superiores.
- Recepción opera agenda, clientes y bandeja del negocio; registra atenciones/cobros individuales sin totales generales ni configuración.
- Profesional opera su perfil vinculado, clientes asociados e indicadores propios; sin bandeja, bloqueos ni configuración. La política opcional muestra ocupación ajena anonimizada, sin autorizar operaciones sobre esos turnos.
- El profesional del catálogo puede existir sin cuenta; crear una cuenta de ese rol exige vínculo. Contraseñas temporales, bloqueo, cierre de sesiones, SSE filtrado y auditoría están implementados.
- El bot sigue limitado a conversación/reservas propias, sin administración ni herramientas de cobro.

Fuentes de Vocero: `src/lib/auth/permisos.ts`, `src/server/equipo/`, `src/server/barberia/alcance-http.ts`, `gestion-http.ts`, `drizzle/0032_roles_equipo.sql`. Se inspeccionaron sin iniciar el sistema ni aplicar0032.

## Entrega y aceptación actuales

Fases1–5 y preparación Meta F6A tienen implementación y evidencias históricas. WhatsApp oficial de extremo a extremo sigue pendiente de la prueba autorizada F6B; H01 con Gemini/simulador no la reemplaza. Las cifras antiguas de suites no certifican el HEAD con roles nuevos. Campos o permisos reservados no convierten planes, licencias, suscripciones o Manual/IA en funciones entregadas.

## Definición original de Etapa3.1 — archivo histórico íntegro

El cuerpo siguiente conserva el diseño anterior. «Sin implementación», «propuesto», owner/admin como único acceso y roles «posteriores» corresponden a aquella fecha; no al código actual. La conciliación anterior sustituye esas afirmaciones para la consulta vigente y conserva la trazabilidad de las decisiones.

---

# Especificación funcional — barbería V1.0

**Etapa 3.1 · 25 de octubre de 2026 · Alcance de V1.0 para revisión y aprobación. Sin implementación.** Sustituye las decisiones incompatibles de la etapa 3; no declara entregadas las capacidades diseñadas.

Raíz: `C:\Users\axele\OneDrive\Desktop\Barberia_crm`. Este documento se complementa con `ARQUITECTURA_BARBERIA.md`. Las rutas de evidencia se expresan respecto de esta raíz; las rutas calificadas como propuestas todavía no existen.

Base revisada: `ANALISIS_INICIAL.md`, `VALIDACION_LOCAL.md`, `vocero-crm/AGENTS.md`, `nea-agent/AGENTS.md` y código citado. Vocero v2.5.0, commit `380ce97eef2150e56ff2d0d3a92ef33883fdb9e4`; Nea v2.0.2, commit `249d05a78bc114fcef16e8ad8160abda362782ec`, ambos en `main`.

Convenciones: **Base** identifica decisiones solicitadas por el usuario; **Propuesta** identifica recomendaciones adicionales pendientes de aprobación; **Verificado** identifica comportamiento presente en código o reproducido en la etapa 2. Nada descrito como diseño está disponible todavía.

## 1. Objetivo y alcance

**Base V1.0:** administrar una barbería por instalación, varios profesionales y un servicio por atención, con reservas manuales y automatizadas por WhatsApp mediante Nea. Cada servicio tiene precio y duración persistentes; cada profesional tiene disponibilidad propia y puede ofrecer varios servicios. Un mismo servicio puede ser realizado por varios profesionales. Se incluyen atenciones sin turno, finalización, cobros básicos y estadísticas operativas.

**Condición obligatoria de lanzamiento:** reserva, reprogramación y cancelación autorizada deben funcionar de extremo a extremo con WhatsApp oficial y un modelo IA reales. Un hito manual, una simulación o una suite con mocks no constituyen la V1.0 terminada. Desarrollar primero el núcleo manual es un orden de trabajo interno, no una versión comercial reducida.

Vocero conserva clientes, conversaciones, bandeja y conexión oficial con WhatsApp. La agenda se amplía dentro de Vocero; PostgreSQL decide qué reservas existen y protege los intervalos. Nea interpreta solicitudes y utiliza APIs: no calcula disponibilidad ni confirma por su cuenta.

El panel conserva operación manual cuando la IA está apagada o hay una caída externa; esta degradación no elimina la condición de lanzamiento anterior. No habrá otro backend de reservas. El calendario y los reportes usan `America/Asuncion`.

Principio obligatorio de alcance: toda función resuelve un problema cotidiano identificado. Agenda evita conflictos; profesionales y catálogo determinan quién puede atender; WhatsApp permite reservar sin llamada; clientes conserva continuidad; gestión permite conocer trabajo realizado y dinero efectivamente registrado. No añadir un CRM empresarial ni un ERP.

**Verificado:** ya existen reservas manuales, reprogramación, cancelación, estados, bloqueos, ofertas de horarios y componentes de calendario. Actualmente su capacidad es global, sin profesionales ni catálogo de servicios. No se propone reconstruir contactos, autenticación o mensajería. Evidencia: `vocero-crm/src/lib/db/schema.ts`, `vocero-crm/src/server/agenda/service.ts`, `vocero-crm/src/components/bookings/`, `nea-agent/app/crm.py`.

## 2. Tipos de usuarios y acceso

| Actor | Alcance propuesto |
|---|---|
| Propietario / administrador | Configurar negocio, profesionales, catálogo, horarios, usuarios y todas las reservas. Mantener las atribuciones actuales de Better Auth. |
| Recepción, posterior a V1.0 | Futuro acceso limitado a reservas, condicionado a aislamiento integral. No se implementa su rol/grant en el núcleo V1.0. |
| Profesional con cuenta restringida, posterior a V1.0 | Futuro acceso a su propia agenda. No se habilita con permisos genéricos de CRM como sustituto. |
| Profesional sin cuenta | Recibe reservas y tiene horarios; lo administra el dueño/administrador en V1.0. |
| Cliente por WhatsApp | Consultar catálogo y disponibilidad, gestionar únicamente sus propias reservas mediante su conversación verificada. No tiene acceso administrativo. |
| Nea | Cuenta de servicio con acciones limitadas; no equivale a propietario ni puede elegir libremente un contacto. |

**Alcance V1.0:** acceso del propietario/administrador. Recepción y cuentas restringidas de profesionales quedan para una versión posterior, con controles en páginas, APIs y eventos. Una cuenta de CRM no implica automáticamente permiso de agenda. No crear esas tablas/permisos futuros por anticipación.

**Verificado:** `withAuth` resuelve sesión y organización, pero no establece todos estos permisos; `canConfigure` reconoce `owner` y `admin`. El SSE actual transmite eventos de toda la organización. No sería suficiente ocultar menús para aislar a profesionales. Evidencia: `vocero-crm/src/lib/api.ts`, `vocero-crm/src/lib/auth/roles.ts`, `vocero-crm/src/lib/auth/session.ts`, `vocero-crm/src/app/api/events/route.ts`.

## 3. Funcionalidades por módulo

### 3.1 Profesionales

- Registrar nombre visible, estado activo y servicios habilitados. No exigir cuenta, correo ni contraseña para crear un profesional.
- Editar datos y asignaciones, consultar su calendario y configurar horario semanal propio, jornadas divididas, descansos y excepciones por fecha.
- No exigir cuenta de equipo; reservar el vínculo opcional a una cuenta para la futura fase de permisos restringidos.
- Desactivar sin borrar historia. Impedir nuevas reservas con ese profesional; mostrar las reservas futuras que requieren atención. No cancelarlas automáticamente.
- Si se decide cambiar de profesional una reserva, validar habilitación, horario y ocupación del nuevo destino y conservar la trazabilidad.

**Propuesta:** no permitir eliminación física de profesionales que tengan historia. No incluir documentos personales, comisiones ni pagos.

### 3.2 Servicios

- Crear y editar nombre, descripción opcional, precio en guaraníes, duración, estado y profesionales habilitados.
- Añadir una sola clasificación configurable «Cuenta como corte de cabello», sí/no. Un servicio «Corte + barba» es un servicio del catálogo y cuenta como un corte si está marcado; no son dos prestaciones ni dos cortes. Guardar el valor histórico al confirmar la atención.
- Presentar importes exactos y duración legible; impedir publicación sin precio y duración válidos. Precio gratuito requiere decisión explícita, no un valor cero de relleno.
- Desactivar sin perder reservas anteriores. Cambiar precio o duración afecta nuevas reservas; no reescribe las ya confirmadas.
- Primera versión: un precio y una duración por servicio, iguales para todos sus profesionales. Tarifas diferentes por barbero y combinaciones de servicios quedan fuera.

**Base V1.0:** precio en guaraníes (PYG), sin decimales en la interfaz. **Recomendación pendiente:** duración en minutos enteros entre 5 y 600. Confirmar catálogo, importes y límites antes de programar. La base de conocimiento del agente podrá describir servicios, pero el precio vigente se obtiene del catálogo estructurado. La clasificación de corte y los cambios de precio/duración no reescriben historia.

### 3.3 Horarios, descansos y bloqueos

**Base:** diferenciar horario general del establecimiento de horario de cada barbero. La disponibilidad efectiva requiere que ambos estén abiertos.

- Semana recurrente con varios tramos por día; un descanso recurrente se representa separando tramos, por ejemplo 09:00–12:00 y 13:00–18:00.
- Un profesional puede heredar explícitamente el horario general o usar uno propio. Un horario propio vacío significa cerrado; no significa heredar.
- Una excepción por fecha reemplaza el horario semanal de esa capa, o declara el día cerrado. Una excepción del profesional no puede abrir fuera del horario del local.
- Las ausencias y bloqueos excepcionales ocupan un intervalo para uno, varios o todos los profesionales. Una ausencia de día completo usa los límites de ese día en la zona del negocio.
- Registrar motivo interno, autor, período y profesionales afectados. No revelar al cliente motivos privados como enfermedad o gestiones personales.
- Un bloqueo no puede cruzar citas ni otros bloqueos del mismo profesional. Mostrar conflictos y exigir resolverlos antes; no cancelar ni mover citas automáticamente.
- Al incorporar un profesional deben aplicarse los bloqueos futuros definidos para todo el establecimiento antes de habilitar su agenda.
- Cambios de horario que dejarían citas futuras fuera de jornada deben mostrar esas citas y rechazarse hasta resolverlas, o conservar una excepción explícita y auditada aprobada por el dueño. Recomendación inicial: rechazar y resolver primero.

**Propuesta:** no gestionar tramos semanales que crucen medianoche como un único tramo. Dividirlos entre dos días; las reservas usan instantes reales y pueden consultarse aunque atraviesen el inicio de un rango.

### 3.4 Disponibilidad

Entrada: servicio, fecha o rango acotado y profesional específico o «Cualquiera disponible». Salida: opciones reales con fecha completa, inicio, fin, duración, precio, moneda y profesional o conjunto elegible.

La búsqueda considera local abierto, jornada del profesional, excepciones, servicios habilitados, citas, descansos, ausencias, bloqueos, antelación mínima y horizonte máximo. Las reglas se aplican igual al panel y al bot, incluyendo creación y reprogramación.

**Recomendaciones iniciales configurables:** paso de búsqueda de 15 minutos, antelación mínima de 0 minutos para permitir reservas cercanas, horizonte de 30 días desde la fecha local de hoy y margen entre citas de 0 minutos. Son recomendaciones de esta definición, no configuración aplicada. Duración y paso son conceptos distintos. Reservas futuras web/IA comparten esta política; la atención inmediata de mostrador tiene un comando específico autorizado que admite empezar ahora sin exigir la grilla ni la antelación futura, conservando jornada y no solapamiento.

«Cualquiera» autoriza asignar uno de los profesionales elegibles para la misma hora aceptada; nunca cambiar silenciosamente de hora ni servicio. Propuesta de desempate: menor cantidad de citas activas del día y luego identificador estable. No constituye un cálculo de comisiones ni garantiza reparto comercial equitativo.

Una opción mostrada no retiene capacidad. **Propuesta:** caducidad de 10 minutos. Al confirmar se recalcula; si ya está ocupada, se ofrecen alternativas y se solicita nueva aceptación. Una consulta parcial o fallida no se presenta como «no hay horarios en todo el día».

### 3.5 Reservas e historia

Una reserva confirmada identifica cliente, servicio, profesional asignado, inicio, fin, duración, precio, moneda, margen, origen y estado. Conserva los nombres y condiciones aceptadas aunque luego cambie el catálogo. Cada cambio deja autor, fecha, motivo y valores anteriores/nuevos.

Operaciones: crear, consultar, listar próximas, filtrar por fecha/profesional/estado, reprogramar, cancelar, confirmar asistencia y registrar realización o ausencia. La cancelación conserva la fila y su historia.

**Propuesta:** reprogramar conserva precio, duración y margen históricos. Cambiar el servicio no es una reprogramación en el MVP: requiere cancelar y crear otra reserva con aceptación explícita. Cambiar de profesional mantiene servicio y condiciones, requiere profesional habilitado y registra ambos nombres en historia.

Las citas importadas pueden tener datos comerciales desconocidos: mostrarlos como legado, sin inventar un servicio o precio. Se pueden consultar/cancelar con autorización. Para mover una cita sin clasificación suficiente, el dueño debe revisar y completar la asociación verificable conservando la historia; la IA deriva ese caso a humano.

La asistencia confirmada es una marca independiente (`attendanceConfirmedAt` en el contrato propuesto), no significa que el servicio ya se realizó ni libera/ocupa capacidad adicional.

| Estado actual | Acción | Resultado y condiciones propuestas |
|---|---|---|
| Sin reserva | Crear | `agendada`, únicamente después del commit. |
| `agendada` | Confirmar asistencia | Sigue `agendada`; registra quién y cuándo. Repetir no duplica acciones. |
| `agendada` | Reprogramar | Sigue `agendada`; cambia intervalo y opcionalmente profesional en una sola transacción. Mantiene el identificador. |
| `agendada` | Cancelar | `cancelada`; libera capacidad y registra motivo/actor. |
| `agendada` | Registrar realización | `realizada`, desde el comienzo del servicio; no antes. |
| `agendada` | Registrar ausencia | `no_show`, después del fin más tolerancia configurable. |
| `cancelada` | Cancelar de nuevo | Respuesta estable, sin nueva cancelación ni notificación duplicada. |
| Estado terminal | Reprogramar/reactivar | Rechazado como operación ordinaria V1.0. Una nueva cita exige nueva operación aceptada; corregir un error de resultado es una acción distinta, exclusiva owner/admin, con motivo e historial. |

**Propuestas a aprobar:** ausencia después del fin + 10 minutos; cancelación y reprogramación del cliente permitidas antes del inicio, sin penalización automática. El administrador puede registrar una cancelación tardía de una cita todavía agendada con motivo. La corrección de una realización/ausencia requiere una acción específica auditada, no borrado ni reactivación libre; si hay cobro válido debe resolverse primero. No se implementan multas, señas ni lista de espera.

### 3.6 Panel web

Reutilizar el marco, temas, tokens y componentes de Vocero. Navegación V1.0: **Inicio, Agenda, Clientes, WhatsApp y Configuración**. Barberos, Servicios, Horarios, información del negocio, IA y recordatorios pertenecen a Configuración. Agenda es el centro operativo; Inicio contiene el único resumen del negocio.

- Agenda: acción principal «Reservar», acción secundaria «Atender sin turno» y bloqueo en menú contextual; navegación de fecha, «Hoy», selector de vista y filtro de profesional. Identificar manual/WhatsApp, sin turno, en curso y realizado sin depender solo de color.
- Inicio: resumen del día, cortes realizados, turnos programados para hoy, cobros efectivos y próximos turnos; selector Hoy/Semana/Mes para estadísticas. Rotular por separado «Reservas recibidas» por fecha de creación y «Turnos del período» por fecha programada.
- WhatsApp: bandeja existente, conversación y toma humana. Configuración de modelos/APIs queda separada de la atención cotidiana. Ocultar en navegación de barbería pipeline, atribución publicitaria, Laboratorio y reportes genéricos no pertinentes; mantener su código y dependencias. Ocultar no sustituye permisos ni apaga workers: cada superficie y bandera se revisa antes del futuro despliegue.
- Escritorio: vista diaria con columnas por profesional y vista individual semanal; si hay muchos, seleccionar un grupo visible en lugar de comprimirlos todos. Propuesta: hasta cinco columnas simultáneas.
- Móvil: agenda del día o lista por profesional, con el mismo flujo; no una semana de muchas columnas ilegibles.
- Reserva en panel lateral: cliente y servicio → profesional o cualquiera → fecha y opciones reales → resumen con importe y duración → «Confirmar reserva».
- Formularios breves; horas y asignación de servicios en secciones secundarias. No exigir completar campos ajenos a la tarea.
- Distinguir cargando, vacío, cerrado, sin profesionales habilitados, falta de permisos y fallo de consulta. Mantener datos del formulario ante conflicto y permitir elegir otra opción.
- Acciones destructivas explican la reserva o bloqueo afectado. Teclado, foco visible, etiquetas, errores junto al campo y estados que no dependan solo del color.
- Mostrar `America/Asuncion` en la agenda y fechas completas en los resúmenes; no exponer códigos técnicos de base de datos al usuario.

Evidencia de interfaz reutilizable: `vocero-crm/src/components/bookings/`, `vocero-crm/src/components/settings/agenda-client.tsx`, `vocero-crm/src/components/ui/`, `vocero-crm/src/lib/nav.ts`, `vocero-crm/src/app/globals.css`.

### 3.7 Atención con Nea

Nea podrá consultar catálogo y precios; obtener profesionales habilitados; buscar opciones; listar las reservas del contacto; crear, reprogramar y cancelar la reserva expresamente seleccionada; y transferir a una persona.

Reglas obligatorias: nunca obtener precios operativos de texto libre o memoria; nunca crear un horario no devuelto por la API; nunca tratar una oferta como reserva; nunca decir «confirmada» por una intención o un timeout. Una respuesta confirmada incluye el identificador y los datos realmente persistidos. Si el resultado es incierto, consultar/reintentar la misma operación, sin crear otra.

**Propuesta de autorización natural verificable:** Vocero prepara el resumen canónico y botones oficiales «Confirmar turno», «Confirmar cambio» o «Cancelar turno», según la operación, más una salida «Volver». Cada botón lleva un identificador opaco asociado a una intención, conversación, contacto, reserva/versión y condiciones concretas. La ingesta conserva ese identificador y valida el mensaje real firmado y no repetido; el texto visible del botón por sí solo no autoriza nada. No pedir códigos numéricos como experiencia habitual.

Una respuesta escrita «sí» o «confirmo» puede llevar a mostrar el botón para un toque; no se ejecuta una mutación solo por interpretación del LLM. Si el botón no puede entregarse o verificarse, derivar a humano o reabrir una confirmación verificable; no cambiar silenciosamente a un booleano de IA. Los códigos dejan de ser la propuesta principal. Detalles del payload y entrega se validarán en la fase real de WhatsApp.

Si el cliente tiene varias citas, mostrar una lista y exigir selección explícita; no mover automáticamente «la próxima». Si acepta «cualquiera», el resumen debe decirlo; la respuesta final identifica el asignado. Falta de comprensión, identidad dudosa, permiso insuficiente, caída de API/LLM o petición de una persona terminan en transferencia, sin inventar resultados.

**Verificado:** el bot estándar crea y reprograma, pero su API no permite cancelar; las herramientas adicionales ligadas a `agenda_v2` corresponden al adaptador Cloud. El argumento `dia_confirmado` deja un registro de texto, no una verificación determinista del consentimiento. Evidencia: `vocero-crm/src/app/api/bot/bookings/route.ts`, `nea-agent/app/crm.py`, `nea-agent/app/crm_brains.py`, `nea-agent/app/tools.py`.

### 3.8 Clientes y atenciones sin reserva

Reutilizar contactos: nombre y teléfono cuando exista, próximas citas, historial de atenciones, cancelaciones, ausencias y acceso a conversación. No exigir contraseña ni portal al cliente. Unir alta manual e identidad WhatsApp solo con identificación verificada; compartir teléfono no demuestra que dos personas sean la misma. No fusionar contactos ni impedir reservas de familiares por número compartido. El cliente de WhatsApp puede gestionar citas explícitamente vinculadas a esa identidad verificada, nunca citas de otros contactos por indicar un ID.

Mostrador: elegir profesional, servicio y cliente existente/nuevo u «Ocasional», más momento real. No crear un contacto ficticio compartido para todos los ocasionales ni exigir teléfono. Usar la misma entidad de atención/booking, con origen `walk_in`, no una agenda paralela.

- **En curso:** comenzar ahora con duración estimada del servicio. Ocupar ese intervalo realmente, validar jornada/descansos/bloqueos y la exclusión con otras citas. No exigir antelación mínima ni que el inicio coincida con la grilla de futuros turnos. No permitir simular «sin turno» para reservar una fecha futura y eludir políticas.
- **Finalizada, cargada después:** exigir inicio/fin reales y guardar por separado cuándo se cargó el registro. Confirmar precio acordado y clasificación que correspondían a esa atención; el catálogo actual es una sugerencia, no prueba del precio pasado. Si se declara otro precio histórico, registrar motivo y autor, sin alterar catálogo ni cobros. No inventar una reserva anticipada. Aplicar protección de intervalos, aun en registros retrospectivos, y rechazar conflictos hasta resolverlos de forma auditada.
- **Demora:** antes de superar el final estimado, ampliar intervalo mediante el mismo comando seguro. Si ya venció la estimación y la atención sigue abierta, el profesional queda no ofertable hasta actualizar/finalizar; alertar al dueño. Un conflicto no mueve ni cancela las siguientes citas automáticamente.
- **Finalizar:** una acción conserva servicio/profesional/precio/clasificación históricos, comienzo y fin reales, estado realizada y actor. Registrar cobro en el mismo panel con un selector «Cobrar ahora» opcional; finalizar no obliga a marcar cobrada. Si se solicita finalizar y cobrar juntos, éxito transaccional conjunto, sin medias operaciones.

La finalización de una cita reservada tampoco crea otra atención: actualiza el mismo registro. Correcciones de una realización equivocada requieren motivo, historial y versión; si hay cobro válido, primero corregir/anular ese cobro de forma controlada. No borrar ni reabrir libremente estados terminales.

### 3.9 Cobros básicos

Problema resuelto: saber qué dinero se registró efectivamente, sin confundir agenda con caja contable.

- Un cobro simple por atención realizada, con importe PYG entero positivo, medio efectivo/transferencia/tarjeta y fecha/hora efectiva de cobro. Sin adelantos ni pagos divididos. «Cobrado» deriva de la existencia de ese cobro válido, no de un checkbox independiente.
- Permitir cobrar una atención pasada y que aparezca como ingreso en el período del cobro, no en el de la reserva ni el de realización.
- Proponer por defecto el precio histórico; si el importe difiere, exigir motivo de descuento/ajuste. Guardar el precio acordado y el importe efectivamente cobrado como hechos distintos.
- Un precio gratuito explícito no requiere un cobro ficticio de cero ni cuenta como ingreso. No crear automáticamente un cobro por marcar realizada.
- Crear/corregir/anular requiere permisos de dueño/admin, idempotencia y versión. Un reintento o doble clic no duplica cobros. La misma atención no admite dos cobros vigentes.
- Corregir importe, medio, fecha o anular conserva versiones, motivo, actor y momento de registro. La anulación corrige un error de carga; no representa un reembolso bancario ni una salida de caja. Revalidar una corrección conserva el único registro lógico de cobro.
- Reportes muestran la versión vigente válida del cobro; corregir una fecha/importe o anular puede recalcular un período anterior. Mostrar actualización y permitir consultar historial; no prometer cierres contables inmutables.

### 3.10 Gestión del negocio: definición de indicadores

Inicio incluye Hoy, Semana y Mes. Propuesta: semana lunes–domingo y mes calendario; períodos actuales se muestran «hasta ahora», sin mezclar turnos futuros con atenciones realizadas. Todos los límites son fechas locales America/Asuncion convertidas a intervalos UTC `[inicio,fin)`. Para períodos pasados se usa el intervalo completo. No almacenar contadores duplicados.

| Indicador | Definición y fecha que manda |
|---|---|
| Servicios realizados | Cantidad de atenciones de servicio con estado realizada, contadas una sola vez por ID y con `performedAt` (fin real) en el período. Incluye sin turno, con/sin cliente y cobradas/no cobradas. Excluye bloqueos, pruebas, canceladas y ausencias. |
| Cortes realizados | Subconjunto anterior cuyo snapshot «Cuenta como corte» es verdadero. Una atención cuenta como máximo un corte, incluso «Corte + barba». Cambios del catálogo no reclasifican historia. |
| Reservas recibidas | Cantidad de reservas anticipadas efectivamente creadas con `createdAt` en el período, por ID; incluyen las después canceladas o movidas. Excluye walk-ins, bloqueos y pruebas. Reprogramar no suma otra reserva. |
| Reservas canceladas | Cantidad de reservas anticipadas que pasaron a cancelada, según su `cancelledAt` efectivo, una vez por ID. No usar su fecha programada o creación para este indicador. Una corrección auditada del estado puede recalcularlo. |
| Ausencias | Citas con resultado `no_show`, por fecha del inicio programado al que no asistió; excluir canceladas, bloques y walk-ins. Registrar además cuándo se marcó la ausencia. |
| Turnos del período / Reservas del día | Reservas anticipadas por inicio programado en el período, mostrando estados y separando canceladas. Se distingue de reservas recibidas. No sumar walk-ins como si fueran reservas previas. |
| Ingresos registrados / Cobros efectivos | Suma exacta de importes de cobros válidos de atenciones realizadas, según `paidAt` efectivo en el período. No sumar precio de reservas, importe de leads ganados, ni atenciones impagas o cobros anulados. Sin integración bancaria: es dinero declarado cobrado por el administrador. |
| Servicios cobrados | Cantidad de atenciones con cobro válido cuya fecha efectiva de cobro está en el período. Puede diferir de servicios realizados del período. |
| Realizados pendientes de cobro | Atenciones realizadas en el período sin cobro válido a la fecha de consulta; excluir cortesías gratuitas explícitas y mostrar el alcance «estado actual». No llamarlo ingresos. |
| Reservas por WhatsApp / manuales | Desglose de reservas recibidas por origen de creación inmutable: whatsapp_ai, whatsapp_human o panel_manual; total WhatsApp suma los dos primeros. Operador que reserva desde una conversación conserva whatsapp_human; iniciar desde el panel es panel_manual. No deducir origen por teléfono ni por una edición posterior. Walk-ins se muestran aparte. |
| Rendimiento por barbero | Servicios/cortes realizados por `performedAt` y profesional que prestó la atención; reservas atendidas = solo el subconjunto con reserva previa y realizada. Ausencias por inicio programado y profesional de esa cita. Cobros por `paidAt`, atribuidos al profesional snapshot de la atención. Agrupar por ID estable, mostrar nombre histórico cuando proceda y etiquetar renombres, sin partir al mismo barbero en dos totales. Son columnas con bases temporales explícitas, no un ranking de rentabilidad. |
| Servicios más realizados | Agrupar atenciones realizadas por ID de servicio histórico, con nombre histórico visible y cantidad, por `performedAt`. Mostrar todos en lista breve o top con total y «otros»; nunca sumar importes como si fueran cobros. |

Una reserva creada el lunes para el viernes, realizada el viernes y cobrada el sábado aporta una reserva recibida el lunes, un servicio/corte el viernes y un cobro el sábado. Una atención sin turno finalizada ayer y cargada hoy cuenta como realizada ayer; si se cobra hoy, genera ingreso hoy. La fecha de carga permanece en auditoría. Cancelar nunca aumenta cortes; ausencia no aumenta realización; una atención impaga puede aumentar servicios pero no ingresos.

Fuentes originales revisadas: `vocero-crm/src/server/analytics/sales.ts` calcula cierres de leads y su monto actual, no cobros; `vocero-crm/src/server/analytics/period.ts` y `shared.ts` aportan períodos/zona y agregación; `vocero-crm/src/components/results/` aporta tarjetas y selectores. Se reutilizan esas piezas sin duplicar dashboards ni renombrar «Ganado» como dinero cobrado. Nuevos indicadores operativos requieren datos nuevos de atención/cobro.

### 3.11 Recordatorios: mejora planificada separada

Diseñar un único recordatorio antes de cada turno, activable por el dueño, inicialmente apagado; recomendación pendiente: 2 horas antes y consentimiento/opt-out del cliente registrado. No son campañas ni requisito bloqueante de las reservas por IA.

Si la ventana de servicio está abierta, usar el transporte permitido; fuera de ella, solo una plantilla aprobada de la categoría/idioma apropiados, sin inventar texto libre ni prometer entrega. Reprogramar invalida el trabajo anterior y agenda uno nuevo; cancelar lo suprime. Deduplicar por reserva/versión/tipo. Si ya pasó el momento, no enviar atrasado; registrar fallo/omisión y mostrarlo al dueño sin alterar la reserva.

Dependencias: conexión oficial, número autorizado, permisos, política de consentimiento, plantilla aprobada y condiciones de Meta. El estándar Nea no incluye recordatorios de citas: `nea-agent/AGENTS.md`, `nea-agent/app/tools.py`, `nea-agent/app/crm_brains.py`; sí existen sincronización/envío de plantillas en `vocero-crm/src/server/whatsapp/templates.ts`.

Los costos dependen de mensajes entregados, categoría/mercado y condiciones vigentes de Meta, más consumo del modelo IA e infraestructura. No se fijan tarifas ni se promete gratuidad; revisar [precios oficiales de WhatsApp](https://business.whatsapp.com/products/platform-pricing) antes del piloto. Recordatorios no necesitan LLM. Un impedimento externo de plantillas se registra y permite lanzar el núcleo V1.0 si todos sus requisitos obligatorios funcionan.

## 4. Reglas del negocio e integridad

| ID | Regla |
|---|---|
| R01 | Una instalación, una barbería; todos los datos siguen ligados a organización. |
| R02 | Un servicio y un profesional concretamente asignado por reserva confirmada. «Cualquiera» es una preferencia de búsqueda, no un recurso nulo. |
| R03 | Local y profesional deben estar disponibles durante el servicio y su margen reservado. Propuesta: el margen también cabe dentro de jornada. |
| R04 | No pueden coexistir citas/bloqueos ocupantes solapados del mismo profesional, aunque lleguen simultáneamente desde canales diferentes. |
| R05 | Se permiten dos profesionales distintos a la misma hora; no hay una capacidad global de una sola cita. |
| R06 | Intervalos semiabiertos: terminar a las 10:30 permite empezar a las 10:30 si el margen es cero. |
| R07 | Antelación y horizonte se validan nuevamente para reservas futuras de panel/bot. Mostrador inmediato/registro retrospectivo tiene acciones explícitas owner/admin, sin eludir ocupación ni falsificar una reserva anticipada. |
| R08 | Precio, duración y profesional aceptados quedan en historia. Cambiar configuración no altera condiciones de citas existentes. |
| R09 | Reintentar la misma intención produce el mismo resultado, no otra reserva. Ediciones concurrentes exigen la versión vigente. |
| R10 | Canceladas y ausencias no consumen capacidad futura; realizadas conservan su ocupación histórica. Los datos de laboratorio no alteran la agenda real. |
| R11 | Activar/desactivar, modificar horarios y bloquear no elimina citas ni cambia estados automáticamente. |
| R12 | El cliente solo opera sobre sus citas, usando identidad resuelta por Vocero, nunca un contacto libre indicado por Nea. |
| R13 | La aplicación anuncia éxito únicamente después de confirmar la transacción en PostgreSQL. |
| R14 | Una atención se guarda una sola vez; finalizar, cobrar o reintentar no crea otra ocupación ni suma otro servicio. |
| R15 | Realizada no implica cobrada. Un único cobro lógico por atención; correcciones auditadas, sin pagos parciales. |
| R16 | Sin servicio/cliente no se inventan hechos: walk-in ocasional puede no tener contacto; reporte usa instantes reales, origen y snapshots. |

**Regla V1.0:** permitir múltiples reservas del mismo cliente/identidad cuando corresponda; un número compartido no impone una prohibición global. No crear exclusión de intervalos por teléfono/contacto en V1.0. La garantía obligatoria es por profesional; idempotencia y consumo de intención/oferta evitan duplicados del mismo intento. Aclarar destinatario cuando se pide para otra persona, sin dar acceso a otros contactos por afirmar un nombre.

## 5. Flujos de reserva

### F01 — Reserva manual

1. Operador autorizado selecciona o registra un cliente con las funciones existentes de Vocero.
2. Selecciona servicio y barbero o cualquiera; ve precio y duración vigentes.
3. Consulta fecha y elige una opción del backend.
4. Revisa resumen y confirma. El navegador mantiene una clave de operación para reintentos.
5. Servidor verifica permisos, oferta, condiciones, versión, horario y ocupación; guarda reserva, historia y resultado de operación atómicamente.
6. Solo tras commit muestra el identificador y actualiza la agenda. Un conflicto conserva el formulario y ofrece opciones nuevas.

### F02 — Reprogramación

1. Seleccionar una reserva agendada concreta y consultar su versión.
2. Buscar opciones con la duración y margen históricos; opcionalmente elegir otro profesional habilitado.
3. Aceptar fecha/profesional y condiciones conservadas.
4. Actualizar el mismo registro de forma atómica. Si el destino falla, conservar íntegramente la cita anterior.

### F03 — Cancelación

Seleccionar reserva → revisar resumen y alcance → confirmar con permisos adecuados → cambiar a cancelada y registrar historia → actualizar agenda. En WhatsApp exigir autorización del cliente vinculada a esa reserva y versión. Si ya estaba cancelada, devolver el mismo estado; no una segunda acción.

### F04 — Bloqueo o ausencia

Elegir uno/varios/todos los profesionales, período y motivo → mostrar conflictos → si hay alguno, no aplicar cambios parciales → resolver las citas/bloqueos indicados → confirmar → crear ocupación por cada profesional en una sola transacción. Retirar un bloqueo libera sus intervalos y conserva historia.

### F05 — WhatsApp con IA, obligatorio antes del lanzamiento V1.0

Mensaje recibido por Vocero → despacho firmado a Nea → consulta de catálogo y preferencias → opciones reales → selección → resumen canónico y botón de intención → respuesta interactiva verificable del cliente → ejecución del mismo motor → respuesta con ID, fecha, hora, servicio y barbero persistidos → aparece en Agenda. Si la oferta venció o cambió precio/horario, presentar una nueva propuesta y pedir nueva aceptación. Mover/cancelar exige seleccionar la cita concreta y su botón correspondiente. Validar este flujo con WhatsApp e IA reales.

### F06 — Asistencia y resultado

Consultar agenda del día → seleccionar cita propia o autorizada → confirmar asistencia sin cerrar la cita → registrar realizada desde su inicio, o ausencia después del límite aprobado. Registrar versión y autor; rechazar estados terminales incompatibles.

### F07 — Mostrador, finalización y cobro

«Atender sin turno» → profesional/servicio/cliente u ocasional → «Empezar ahora» o «Cargar atención finalizada» con horas reales → validación e inserción única → finalizar conservando hechos → opcional «Cobrar ahora», importe/medio/fecha y motivo si ajuste → commit de la operación solicitada → Inicio e historial actualizados. Cobrar después usa la misma atención, no una nueva. Corregir cobro exige seleccionar registro/versión, revisar motivo y guardar nueva revisión sin duplicar ingresos.

## 6. Casos de uso

| ID | Actor / situación | Resultado esperado |
|---|---|---|
| CU01 | Dueño registra un barbero sin cuenta | Puede asignarle servicios y horario y recibir reservas. |
| CU02 | Dueño configura un servicio con dos barberos | Ambos aparecen habilitados; otros no. |
| CU03 | Dueño reserva a dos clientes a las 10:00 con barberos distintos | Ambas operaciones pueden confirmarse. |
| CU04 | Web y WhatsApp intentan intervalos que se cruzan del mismo barbero | Solo una operación incompatible confirma; la otra recibe conflicto. |
| CU05 | Cliente elige cualquiera y uno se ocupa antes de confirmar | Otro elegible puede asignarse para la misma opción autorizada; si no queda ninguno, nueva oferta. |
| CU06 | Dueño aumenta duración de un servicio | Citas anteriores mantienen duración/precio; nuevas usan los vigentes. |
| CU07 | Se mueve una cita histórica de 60 minutos | Validación y ocupación siguen siendo de 60 minutos, aunque el servicio actual dure 30. |
| CU08 | Barbero pide ausencia con citas existentes | Se señalan conflictos; no se ocultan ni cancelan esas citas. |
| CU09 | Cliente tiene varias citas y quiere cancelar una | Selección inequívoca; ninguna otra cambia. |
| CU10 | Se pierde la respuesta HTTP después del commit | El reintento con la misma clave recupera la reserva existente. |
| CU11 | Miembro sin atribuciones V1.0 intenta agenda o cobros | Acceso denegado; no habilitar acceso restringido futuro con rol CRM genérico. |
| CU12 | Nea no puede consultar el CRM | No ofrece datos inventados; deriva a humano. |
| CU13 | Cliente ocasional llega sin turno | Una sola atención en curso ocupa capacidad y permite finalizar/cobrar, sin contacto ficticio. |
| CU14 | Atención realizada ayer se cobra hoy | Servicio ayer, ingreso hoy; fecha de carga separada. |
| CU15 | Cobro con importe equivocado o doble clic | Corregir con motivo/versiones o recuperar la misma operación; nunca dos cobros. |
| CU16 | Cliente toca un botón antiguo después de mover su cita | Versión/intención obsoleta rechazada; nueva confirmación. |
| CU17 | Se cambia qué servicio cuenta como corte | Solo afecta futuras confirmaciones; historia y reportes pasados conservan snapshot. |

## 7. Validaciones y errores

- Rechazar fechas inexistentes, timestamps sin zona/offset en APIs de instantes, intervalos vacíos/invertidos, duración fraccionaria, importes inválidos y tramos semanales superpuestos. Mostrar el campo que necesita corrección.
- Validar servicio y profesional activos y relacionados; pertenencia a organización; permiso y propiedad de la cita; rango máximo de consulta y paginación completa.
- Diferenciar «no hay opciones», «local cerrado», «profesional no habilitado» y «consulta temporalmente fallida» sin revelar agenda privada.
- Ante oferta vencida, precio cambiado, reserva modificada o slot ocupado: no confirmar; actualizar y pedir nueva elección. Nunca reducir duración para hacer caber una reserva.
- Si falla la escritura o se revierte una transacción, no emitir confirmación ni dejar cambios parciales. Si falla la entrega del mensaje tras commit, la reserva existe; reintentar la entrega con deduplicación, no crear otra.
- No borrar clientes con reservas activas ni perder historia al borrar contactos/conversaciones. La retención y anonimización se definirán antes de producción.

El contrato técnico propuesto distingue 401 no autenticado, 403 sin permiso, 404 recurso fuera de alcance/no existente, 409 conflicto, 422 datos/reglas inválidos y 503 indisponibilidad temporal. La interfaz traduce códigos a acciones comprensibles.

**Verificado:** el índice actual protege solo el mismo inicio global, y la etapa 2 reprodujo bloqueo cruzado, reprogramación con duración incoherente y horizonte manual omitido. La eliminación de contacto tiene una guarda para citas futuras, pero su FK de reservas usa cascada y puede perder historia pasada. Evidencia: `VALIDACION_LOCAL.md`, sección D; `vocero-crm/src/lib/db/schema.ts`; `vocero-crm/src/server/inbox/eliminar.ts`.

## 8. Criterios obligatorios de aceptación y entrega V1.0

Todos los criterios siguientes son obligatorios. Las fases 1–4 entregan incrementos internos; no autorizan declarar terminada la V1.0 comercial. El plan detallado de siete fases está en `ARQUITECTURA_BARBERIA.md`.

| ID | Evidencia de aceptación requerida |
|---|---|
| AC01 | Registrar varios barberos sin cuentas individuales y activar/desactivar sin borrar historia. |
| AC02 | Horario propio, jornada dividida, descanso y excepción por fecha funcionan por profesional, intersectados con horario general. |
| AC03 | Catálogo persistente PYG con duración, clasificación de corte y relación muchos a muchos; snapshots inmutables ante cambios de catálogo. |
| AC04 | Disponibilidad real respeta jornada, duración, margen, aviso, horizonte y ocupaciones carry-in en America/Asuncion; misma lógica panel/IA. |
| AC05 | Dos barberos distintos pueden confirmar atenciones simultáneas. |
| AC06 | Carreras en PostgreSQL real con inicios distintos del mismo barbero no dejan solapes; citas/bloqueos/walk-ins y movimientos comparten protección. |
| AC07 | Crear manualmente, consultar, mover, cancelar, bloquear y registrar asistencia/resultado; reprogramar 60 minutos conserva duración y no invade obstáculo a los 30. |
| AC08 | Cliente real completa una reserva por WhatsApp con modelo IA real; ID y datos existen tras commit. |
| AC09 | Cliente real reprograma por WhatsApp la cita explícitamente elegida, conservando condiciones históricas y la anterior si falla el movimiento. |
| AC10 | Cliente real cancela por WhatsApp una cita propia después de autorización interactiva verificable. |
| AC11 | Confirmaciones de las tres operaciones reflejan datos persistidos; ningún timeout, oferta o afirmación del modelo se presenta como éxito. |
| AC12 | Reservas WhatsApp aparecen en Agenda con su origen, profesional, servicio y cliente correctos. |
| AC13 | Handoff e intervención humana funcionan cuando se solicitan o hay fallos; no repetir efectos al recuperar el despacho. |
| AC14 | Registrar mostrador inmediato y atención retrospectiva, con cliente u ocasional; en curso ocupa capacidad, no elude citas y no se cuenta como reserva anticipada. |
| AC15 | Finalizar una atención una sola vez, con tiempos reales, profesional, servicio, precio y clasificación; no duplicar servicios ni alterar catálogo histórico. |
| AC16 | Cobrar solo realizada, un cobro simple por atención con importe/medio/fecha; reintentos concurrentes no duplican; corrección/anulación requiere versión, motivo e historial. |
| AC17 | Hoy/Semana/Mes dan servicios, cortes, reservas, cancelaciones, ausencias y cobros según la semántica 3.10. Impagas, anulados, pruebas y bloques nunca inflan ingresos/cortes. |
| AC18 | Desgloses por profesional y servicio coinciden con el total y distinguen atenciones con/sin reserva, servicios cobrados y reservas por origen. |
| AC19 | Reinicio del entorno de ensayo conserva clientes, catálogo, horarios, atenciones, cobros, intenciones e historia; backup restaurado y verificado. |
| AC20 | Permisos owner/admin y bot, alcance de contacto, firma, caducidad, revisiones e idempotencia pasan pruebas; no habilitar roles restringidos futuros. |
| AC21 | Inicio/Agenda/Clientes/WhatsApp/Configuración funcionan en celular y escritorio, por teclado, con estados de carga/error y sin perder formularios por conflicto. |
| AC22 | Docker puede construir y ejecutar cada incremento en entorno aislado; instalación limpia reproducible y migraciones nuevas no alteran las históricas. |
| AC23 | Pruebas reales PG cubren exclusión, grupos atómicos, snapshots, intervalos retrospectivos, estados, recibos y cobros. Los mocks originales no sustituyen esa evidencia. |
| AC24 | Antes del lanzamiento se validan reserva, movimiento, cancelación, duplicados y handoff de extremo a extremo con un número autorizado, WhatsApp oficial y modelo real; piloto y guía de uso documentados. |

Aceptación adicional para reportes: fixture con reserva creada en un día, atención en otro y cobro en un tercero; walk-in retrospectivo; una cancelación; una ausencia; una impaga; un descuento; un cobro anulado/corregido. Verificar exactamente fechas, conteos e importes, sin JOIN que multiplique filas por revisiones.

**Recordatorios — mejora separada:** verificar activación/desactivación, consentimiento, ventana/plantilla, reprogramación/cancelación y deduplicación si se habilitan. Una plantilla pendiente/rechazada permite documentar el impedimento y dejar recordatorios apagados; no sustituye ni reduce AC08–AC13/AC24. La falta de WhatsApp o IA reales sí impide declarar V1.0 terminada.

## 9. Exclusiones iniciales y funciones posteriores

Fuera de V1.0: varias sucursales, SaaS multiempresa, varias barberías por instancia, inventario, facturación electrónica, contabilidad/caja contable, gastos, comisiones, nómina, conciliación bancaria, fidelización/puntos, campañas masivas/marketing complejo, Instagram/Messenger y otros canales adicionales, Zoom/reuniones virtuales, pagos online, señas/adelantos/pagos divididos, aplicación nativa, portal del cliente, sincronización de calendarios externos, lista de espera, varias prestaciones por reserva, precio distinto por barbero y reportes financieros avanzados.

Un servicio de catálogo denominado «Corte + barba» con un precio/duración únicos no es una combinación de varios servicios en la reserva. El registro manual de un cobro con medio «Tarjeta» o «Transferencia» no procesa tarjetas ni se conecta a bancos.

Para después de V1.0: cuentas restringidas de profesionales/recepción, permisos avanzados, importación compleja de negocios con historia real y otras ampliaciones justificadas. No crear tablas/mecanismos solo para esas posibilidades. Mantener diseño de preservación para cuando haya datos reales; no bloquear un MVP nuevo con datos ficticios por construir todo el migrador de legado.

Recordatorios: mejora planificada V1.0 condicionada a requisitos externos, explícitamente separada de lo obligatorio. Funciones originales fuera de alcance se ocultan/desactivan de manera segura en el futuro; no se elimina código original ni se utiliza su existencia para ampliar el producto.

## 10. Decisiones comerciales y de producto revisadas

La definición V1.0 está fijada por el pedido de etapa 3.1. Las recomendaciones que siguen no quedan automáticamente aprobadas por haber figurado en la etapa 3. Resolver las que afectan cada fase antes de programarla; los detalles de recordatorios no bloquean diseñar el núcleo.

| ID | Estado y decisión revisada | Recomendación pendiente cuando corresponda |
|---|---|---|
| D01 | PYG y duración configurable dentro de V1.0. Catálogo/importes todavía no fijados. | PYG entero; duración 5–600 min; catálogo del dueño, precio cero solo cortesía explícita. |
| D02 | Paso inicial 15 min, horizonte inicial 30 días configurables; antelación configurable que permita cercanía. | Aviso inicial 0 min, margen 0 min configurable; margen dentro de jornada. Confirmar límites superiores y valores iniciales. Mostrador tiene comando propio. |
| D03 | Reprogramación/cancelación autorizadas obligatorias; política temporal aún comercial. | Cliente antes del inicio; ausencia después del fin +10 min; sin penalidades automáticas. |
| D04 | Revisada: múltiples reservas por cliente/número permitidas cuando corresponda. | Sin exclusión por contacto/teléfono en V1.0; evitar duplicados por operación/intención. Aclarar beneficiario sin fusionar identidades. |
| D05 | Barbero elegido o cualquiera disponible, obligatorio. | Menos citas activas del día y desempate estable entre candidatos aceptados; aprobar antes del motor. |
| D06 | Dueño/admin en V1.0; recepción/cuentas restringidas posteriores. | No implementar grants/vínculos de acceso futuros en el núcleo. |
| D07 | Consentimiento validado en backend, obligatorio; sustituir código como experiencia habitual. | Botón oficial ligado a intención y mensaje auténtico; respuesta escrita ambigua solo solicita botón/handoff. Oferta/intención 10 min propuestos. |
| D08 | Precio/duración/clasificación históricos obligatorios. | Conservar términos al mover; reasignación explícita elegible; cambio de servicio implica nueva atención/reserva aceptada. |
| D09 | Instalación nueva con datos ficticios primero; no migrador complejo obligatorio para MVP. | Preflight y preservación obligatorios antes de tocar datos reales; asignación humana y unknowns explícitos, sin borrar filas para activar. |
| D10 | Bloqueos/horarios deben respetar citas existentes. | Rechazar cambio incompatible hasta resolver; extensión de atención en curso tampoco puede pisar cita activa. |
| D11 | Minimizar datos y preservar trazabilidad. | Definir retención/anonimización y período retrospectivo permitido antes de producción. No crear contacto genérico para ocasionales. |
| D12 | Clasificación mínima de corte e indicadores con semántica 3.10. | Booleano por servicio; semana lunes–domingo, mes calendario, atención atribuida al fin real. Aprobar convención de corte de períodos. |
| D13 | Cobro simple y corrección trazable obligatorios. | Un registro lógico vigente por atención; ajuste distinto del precio con motivo; reportes recalculan períodos corregidos. Sin reembolsos/contabilidad. |
| D14 | Atención inmediata/retrospectiva incluida. | Inicio inmediato fuera de grilla permitido; exigir horas reales al cargar finalizada; demora vencida hace no ofertable al barbero hasta resolver. Aprobar límites de retrospectiva. |
| D15 | Recordatorio deseable, separado del gate IA. | Apagado por defecto, uno a 2 h, consentimiento/opt-out y plantilla aprobada cuando corresponda. Confirmar costo vigente y configuración al habilitarlo. |

Ninguna función adicional entra por anticipar usos hipotéticos. La revisión y aprobación de estos documentos precede a la implementación; esta etapa solo modifica estos dos archivos.
