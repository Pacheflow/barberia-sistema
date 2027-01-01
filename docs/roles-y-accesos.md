# Roles, usuarios y alcance de Barbería CRM

Guía conciliada con Vocero `b648d1b`, escrita después de su implementación. [Estado vigente](proyecto/ESTADO_ACTUAL.md). Describe reglas inspeccionadas en código; no es una ejecución nueva de los casos.

## Matriz de acceso

| Función | Dueño | Admin | Recepción | Profesional |
|---|---|---|---|---|
| Ver/operar agenda | Todo el negocio | Todo el negocio | Todo el negocio | Su perfil vinculado |
| Reservar, mover, cancelar y registrar atenciones | Sí | Sí | Sí | Dentro de su alcance |
| Registrar cobros operativos y consultar su historial | Sí | Sí | Sí | Dentro de su alcance |
| Bloquear/desbloquear horarios | Sí | Sí | Sí | No |
| Ver todos los clientes | Sí | Sí | Sí | Solo clientes con reserva no de prueba de su perfil, en cualquier estado |
| Importar clientes | Sí | Sí | Sí | No |
| Bandeja WhatsApp | Sí | Sí | Sí | No |
| Eliminar conversaciones | Sí | Sí | No | No |
| Configurar catálogo, precios, horarios, marca, agente y conexiones | Sí | Sí | No | No |
| Gestionar usuarios | Sí, con límites indicados abajo | Solo Recepción/Profesional | No | No |
| Resumen e indicadores de todo el negocio | Sí | Sí | No | No |
| Resumen de su profesional | Consulta el negocio | Consulta el negocio | No | Sí, recortado a su perfil |
| Mi perfil/cambiar contraseña propia | Sí | Sí | Sí | Sí |

Cobrar una atención no significa procesar una tarjeta/transferencia bancaria ni editar precios del catálogo. Se conservan las validaciones de atención realizada, importe/motivo, versión, idempotencia y alcance. Recepción puede operar cobros individuales pero su Inicio no solicita resumen ni muestra totales del negocio. Profesional tiene resumen propio, no indicadores generales.

Fuentes: `src/lib/auth/permisos.ts` (`TABLA`, `alcanceDe`), `src/server/barberia/gestion-http.ts`, `cobros.ts`, `reservas.ts`, `src/server/contacts-alcance.ts`, `src/components/bookings/inicio-barberia.tsx`. El menú no sustituye las autorizaciones de backend.

## Cuenta y perfil profesional

El profesional del catálogo puede existir sin cuenta. Para crear o convertir una cuenta a rol Profesional, el servicio exige elegir un perfil del mismo negocio y rechaza uno vinculado a otra cuenta. El índice parcial `professional_org_user_uq` impide varios perfiles vinculados a la misma cuenta dentro del negocio. Al pasar a otro rol se suelta el vínculo. Un estado legado/inconsistente sin perfil no obtiene agendas por defecto.

Con `professionalsSeeOthers=false`, solo recibe su agenda. Si Dueño/Admin habilita «Los profesionales ven la grilla de los demás», aparecen ocupaciones ajenas como «Ocupado»: se descartan cliente, servicio, precio, notas y conversación y se usa referencia sintética. Esto no autoriza modificaciones ajenas. La búsqueda profesional de clientes tiene consulta mínima y límite propios, no es un listado global.

Fuentes: `src/server/equipo/usuarios.ts`, `src/server/barberia/alcance-http.ts`, `reservas-queries.ts` (`comoOcupado`), `src/server/contacts-alcance.ts`, `drizzle/0032_roles_equipo.sql`.

## Gestión de usuarios

Configuración→Usuarios permite a Dueño/Admin listar cuentas/perfiles, ver auditoría, crear cuentas con contraseña temporal y gestionar los objetivos autorizados.

- Dueño crea/asigna Admin, Recepción y Profesional. El flujo ordinario no ofrece asignar un Dueño nuevo ni gestionar una cuenta Dueño como cualquier otra.
- Admin solo gestiona Recepción y Profesional: no modifica dueño/otros administradores ni asciende cuentas a esos roles.
- Nadie cambia su propio rol ni se quita a sí mismo el acceso. La contraseña propia se cambia en Mi perfil.
- Quitar acceso marca la membresía y cierra sesiones; restaurarlo vuelve a habilitarla. No elimina ficha profesional, reservas o historia.
- Desactivar un perfil vinculado bloquea el acceso de esa cuenta Profesional, cierra sesiones y deja auditoría; reactivarlo permite entrar si su membresía no sigue deshabilitada por otra causa.

La contraseña temporal exige cambio antes de usar el sistema: páginas→`/cambiar-contrasena`; APIs→403 `password_change_required`. Se exige la actual y una nueva diferente de 8–128 caracteres. Better Auth revoca otras sesiones y devuelve la cookie nueva. Regenerar una temporal invalida la anterior, cierra sesiones y vuelve a exigir cambio. No se anuncia invitación o recuperación automática por email: el alta actual utiliza correo y contraseña temporal.

Fuentes: `src/server/equipo/usuarios.ts`, `src/app/api/settings/team/route.ts`, `src/app/api/account/password/route.ts`, `src/lib/auth/session.ts`, `src/server/auth/membresia.ts`.

## Sesiones, eventos y auditoría

La membresía de BD se consulta en cada pedido: rol, bloqueo, cambio pendiente y perfil activo. Los cambios de rol/acceso emiten `access.changed`, utilizado internamente para cerrar el stream del usuario y aplicar su acceso al reconectar. No se promete que toda pantalla abierta cambie sin otra petición; la API autoriza cada operación.

SSE permite mensajes/notas/conversaciones a roles con capacidad WhatsApp; agenda global a roles habilitados y eventos de Profesional según perfil/política. Los datos de reserva se recortan al consultarlos. `access.changed` no se entrega como evento de contenido. El visor toma la política al abrir el stream; un aviso de invalidación no es autoridad para operar.

`audit_log` registra altas, cambios de rol/vínculo, quitar/restaurar acceso, reinicios/cambios de contraseña y política. El listado devuelve hasta 100 entradas recientes por defecto. No guarda la contraseña en detalles; sí etiquetas de personas y datos del cambio, con acceso restringido. No se documenta un registro criptográficamente inmutable o una exportación completa.

Fuentes: `src/server/events/visibilidad.ts`, `src/app/api/events/route.ts`, `src/server/equipo/accesos.ts`, `auditoria.ts`.

## Migración 0032

`drizzle/0032_roles_equipo.sql` añade `audit_log`, `organization_team_setting`, `must_change_password`, `disabled_at` y `professional.user_id`, sus claves/índices, cambia el default de rol y convierte `member` a `recepcion`. `rolDe` también normaliza `member` a Recepción y deniega capacidades a roles desconocidos.

`reception_finance_entry` es, desde la Parte 6, el interruptor «Recepción carga gastos y cierra la caja» de Configuración › Usuarios (solo con `finanzas_basicas` en el plan; apagado por defecto). Ver [finanzas.md](finanzas.md). Las capacidades `plan`/`negocio.borrar` tampoco demuestran productos o pantallas correspondientes.

Se verificaron el archivo y el código, no el estado de una base concreta. No se ejecutaron migraciones. Antes de actualizar datos, comprobar respaldo, journal, aplicación y regresiones en QA.

## Nea y pruebas

Los roles humanos no amplían `nea-barberia/app/barberia.py`: catálogo, profesionales, horarios, disponibilidad, ofertas, reservas propias, intenciones, ejecución/descarte y handoff. El modelo no tiene herramientas de administración, cobros ni estadísticas financieras. Identidad y confirmación pertenecen al canal/backend, no al texto humano o de IA.

Pruebas disponibles en `tests/unit/`: `permisos`, `roles-api`, `paginas-roles`, `sesion-acceso`, `profesional-alcance`, `sse-roles`, `usuarios-auditoria`. El guion `scripts/e2e-barberia-roles.mjs` requiere QA y credenciales locales propias. **No se ejecutó en esta tarea documental** y la validación histórica F6A no se extiende automáticamente a estos roles.
