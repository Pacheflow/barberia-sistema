# Estado actual de Barbería CRM

Referencia vigente conciliada con Vocero `b648d1bdf9914ffd85f691afb3fcd51dba123cbd` y Nea `e84e75aeea06bf1ab058410163e0dd0adf7f3b43`. **Revisión documental posterior a la implementación; no una ejecución nueva ni una especificación previa a esos cambios.**


> **Actualización 22/12/2026 — v0.3 en Barberia System.** El código se mudó a este repo (monorepo `crm/` + `nea/`) y se podó lo que no se usa: Instagram, Messenger, TikTok, Zernio, la API de Conversiones y Anuncios, la agenda vieja con Google y Zoom, Embudo, Resultados y la guía de inicio. Verificado sobre el código podado: typecheck y lint en verde, 1450 tests unitarios en verde (124 archivos), `next build` correcto y los e2e reales de la barbería contra un servidor de prueba: roles 11/11, reservas en navegador 12/12, gestión en navegador 10/10. Nea quedó sin cambios. Antes de la poda, sobre `b648d1b`, también se habían corrido: 1785 tests y los mismos e2e, todo en verde.

## Implementación inspeccionada

| Área | Qué existe en código | Fuentes principales de Vocero |
|---|---|---|
| Profesionales y servicios | Catálogo, asignaciones, precios/duración, activación | `src/server/barberia/catalogo.ts` |
| Horarios y disponibilidad | Horario general/individual, excepciones, bloqueos y opciones del backend | `src/server/barberia/horarios.ts`, `disponibilidad.ts`, `bloqueos.ts` |
| Reservas | Crear, mover y cancelar con versión, intención/recibo y protección PostgreSQL | `src/server/barberia/reservas.ts`, `reservas-http.ts` |
| Gestión | Atenciones, cobros administrativos, correcciones e indicadores | `src/server/barberia/atenciones.ts`, `cobros.ts`, `estadisticas.ts` |
| Nea | Catálogo/disponibilidad y reservas propias; confirmación backend, handoff y recuperación | En Nea: `app/barberia.py`, `turn.py` |
| Meta F6A | Webhook firmado, persistencia/despacho, principal del canal, botones vinculados y entrega incierta | `src/server/barberia/whatsapp.ts`, `whatsapp-entrega.ts`, `src/server/whatsapp/entrada-segura.ts` |
| Diseño Piedra | Temas, tipografía, vocabulario por rubro, navegación, agenda y estados | `src/lib/vocabulario.ts`, `src/lib/temas.ts`, `src/components/`, `src/app/globals.css` |
| Rendimiento | SSE compartido por pestaña, sesión reutilizada por render, consulta de no leídos y paneles diferidos | `src/components/use-events.ts`, `src/lib/auth/session.ts`, `src/app/api/conversations/unread/route.ts`, `next.config.ts` |
| Equipo | Cuatro roles, alcance profesional, contraseñas temporales, revocación y auditoría | `src/lib/auth/permisos.ts`, `src/server/equipo/`, `drizzle/0032_roles_equipo.sql` |

Las rutas son relativas a Vocero salvo las calificadas como Nea; ambos repositorios se clonan como carpetas hermanas. Sigue siendo una barbería por instalación, Vocero como servidor del negocio, Nea separado y PostgreSQL como autoridad de reservas. El vocabulario de otros rubros no significa SaaS, varias empresas por instancia ni validación comercial de esos sectores.

## Evolución posterior a F6A

Después de `1d9ac2e` se incorporaron diez commits: ocho de diseño, uno de rendimiento (`315fbdd`) y uno de roles (`b648d1b`). Amplían el código descrito en los informes anteriores. La Parte 3 de roles no equivale a ejecutar Fase 6B de WhatsApp.

- Dueño, Admin, Recepción y Profesional ya están implementados. La decisión inicial de postergar los dos últimos deja de describir el código actual. Ver [roles y accesos](../roles-y-accesos.md).
- La migración 0032 incorpora auditoría, política del equipo, bloqueo/cambio de contraseña en membresía y vínculo `professional.user_id`. Su presencia en Git no demuestra que esté aplicada en cada base; esta revisión no consultó ni modificó bases.
- Las mejoras de rendimiento se comprobaron por lectura; no se midieron tiempos en esta actualización.
- Las capacidades `plan`, `negocio.borrar` y la columna `reception_finance_entry` no se presentan como planes comerciales, borrado de negocio, finanzas completas o interruptor Manual/IA ya disponibles. Son declaraciones o preparación parcial, no una demostración de esos flujos.

## Roles actuales

| Rol | Alcance principal |
|---|---|
| Dueño (`owner`) | Operación/configuración; gestiona Admin, Recepción y Profesional. No se documenta una transferencia de dueño implementada. |
| Admin (`admin`) | Operación/configuración; administra Recepción y Profesional sin gestionar al dueño u otros administradores ni promover cuentas a esos roles. |
| Recepción (`recepcion`) | Agenda, clientes y bandeja del negocio; atenciones/cobros operativos. Sin configuración, usuarios o totales generales. |
| Profesional (`profesional`) | Agenda, clientes e indicadores de su perfil; operación/cobros en ese alcance. Sin bandeja, bloqueos ni configuración. Ocupación ajena anonimizada opcional. |

Nea es un actor de servicio diferente: los roles humanos no lo convierten en administrador. Sus herramientas siguen limitadas al contacto/conversación verificados, sin cobros ni estadísticas financieras.

## Validación y límites

| Evidencia | Resultado registrado | Alcance |
|---|---|---|
| F5/Gemini, cierre 02/11/2026 | H01, creación, cambio y cancelación con Gemini real; Nea 650 aprobadas sin omisiones | Revisión/entorno de aquel cierre; no WhatsApp real |
| F6A, 02/11/2026 | Vocero 1542 aprobadas, tipos/lint/build; 20 escenarios Meta/PostgreSQL y regresiones | Adaptador offline y navegador con Meta simulado/Nea determinista |
| Publicación 16/12/2026 | Commits/privacidad comprobados; `docker compose config` de la receta compartida | Publicación y sintaxis; no instalación limpia completa |
| Piedra, rendimiento y roles posteriores | Código y pruebas incorporados en Git | Implementación inspeccionada; no se reejecutaron suites en esta actualización |
| Esta revisión documental | Enlaces, archivos permitidos e invariantes de código/configuración | Solo documentación; ningún servicio iniciado |

Vocero contiene 148 archivos `*.test.ts` en `tests/unit`: es un recuento de archivos, **no 148 pruebas aprobadas**. Hay pruebas de permisos, sesiones, páginas, APIs, alcance profesional, SSE y auditoría, además de `scripts/e2e-barberia-roles.mjs`. Su presencia no sustituye resultados. No se descartan ejecuciones realizadas en otros contextos; aquí no se adjunta ni se inventa una nueva acta del HEAD actual.

## Pendientes

1. Verificar el código final en QA y registrar resultados de roles, migración y regresiones cuando se autorice esa tarea.
2. Comprobar instalación limpia y actualización desde una base anterior, incluida 0032. El archivo no acredita aplicación efectiva ni backup/restore probado.
3. Realizar F6B oficial tras autorización y requisitos externos. Los casos reales preparados no tienen ejecución acreditada por estos informes; H01 anterior no equivale a H01 con WhatsApp auténtico.
4. Confirmar modelo, cuotas, privacidad, versión Graph y condiciones antes del siguiente uso externo; las autorizaciones históricas de consumo no son un presupuesto nuevo.
5. No declarar entregados planes, licencias, suscripciones o el interruptor comercial Manual/IA por existir campos o permisos reservados.

## Ubicación y uso

- Código: `C:\Proyectos\Barberia_crm_dev\vocero-barberia` y `nea-barberia`; rutas preservadas por montajes/builds.
- Documentación de trabajo: `documentacion/` e `informes/`, fuera de los repositorios. Este archivo dentro de Vocero es la referencia vigente; los informes conservan los resultados de su etapa.
- Evidencias locales: `C:\Proyectos\Barberia_crm_dev\evidencias`; laboratorio con montaje vigente: `validacion-ia-gratuita/`.
- [Guía para el compañero](../../LEEME_BARBERIA.md), [índice de informes](README.md), [roles](../roles-y-accesos.md) y [preparación Meta](FASE6B_PREPARACION_META.md).

Vocero: `feature/barberia-whatsapp-meta`. Nea: `feature/barberia-integracion-ia`. `main` conserva las bases originales. La publicación de esta revisión se comprueba por el commit y la rama de GitHub; no cambia las revisiones de código citadas ni equivale a una validación funcional nueva. No se activó Meta, Gemini ni HTTPS público.
