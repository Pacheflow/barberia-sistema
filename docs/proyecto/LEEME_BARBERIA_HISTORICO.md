# Barbería CRM — estado compartido para pruebas

> Documento histórico del repo anterior (barberia-vocero). Para el estado vigente ver el README de la raíz de Barberia System.

Publicación inicial: 16/12/2026; revisión documental sobre Vocero `b648d1b` y Nea `e84e75a`. Una instalación por barbería. [Estado actual](ESTADO_ACTUAL.md) · [Roles y accesos](../roles-y-accesos.md).

## Qué descargar

Clonar ambos repositorios como carpetas hermanas. Antes de ejecutar, elegir las ramas indicadas: `main` conserva las bases originales y no contiene por sí sola el producto Barbería.

```sh
git clone --branch feature/barberia-whatsapp-meta https://github.com/Pacheflow/barberia-vocero.git vocero-barberia
git clone --branch feature/barberia-integracion-ia https://github.com/Pacheflow/barberia-nea.git nea-barberia
cd vocero-barberia
```

El acceso requiere autorización del propietario a tu cuenta GitHub. Los nombres locales importan para el contexto de compilación de Nea en el compose de pruebas.

## Funcionalidad incluida

Profesionales y servicios; horarios y disponibilidad por barbero; agenda y reservas manuales; atenciones, cobros manuales y estadísticas; herramientas y confirmaciones de Nea; adaptador Meta preparado y probado offline. No es una instalación conectada a WhatsApp real. Las claves, bases de datos y volúmenes de la máquina del propietario no se comparten por Git.

La evidencia histórica aprobada es del02/11/2026: Vocero1542 pruebas; Nea650; integración Meta/PostgreSQL20 escenarios, más regresiones F1–F5. Los informes indican los límites de cada validación. No se presentan como pruebas ejecutadas nuevamente el16/12 ni acreditan la disponibilidad actual de Gemini o Meta.

## Primera prueba local de administración

Requisitos: Git, Docker con contenedores Linux y Docker Compose; Node22 y pnpm para usar el generador de configuración existente. Respetar la versión del gestor declarada en `package.json`. No copiar el `.env` de otra persona.

En una copia nueva del repositorio:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm init-env
docker compose --env-file .env -f compose.barberia-local.yml config --quiet
docker compose --env-file .env -f compose.barberia-local.yml up -d --build
```

`init-env` genera secretos propios y no sobrescribe un `.env` existente. Este compose usa su contraseña y claves, pero fija su propia base `barberia_pruebas`, volumen y puerto local3800. No arrancar simultáneamente otro proyecto con ese puerto ni apuntarlo a una base con datos reales. En el primer arranque se aplican las migraciones existentes **solo en la base nueva**.

Abrir http://127.0.0.1:3800. Crear la primera cuenta de propietario y cargar un catálogo ficticio en la interfaz. Registrar profesionales, servicios y horarios antes de consultar disponibilidad. Probar reservas, asistencia, atención, cobros ficticios e indicadores. La migración crea estructura; no restaura la fixture histórica ni inventa datos del negocio. Los cobros son registros administrativos, no cargos bancarios.

El compose específico construye nuestros Dockerfiles; no usa imágenes oficiales sin las modificaciones Barbería. No tiene Caddy/túnel ni expone PostgreSQL/Nea. Arranca solo panel y PostgreSQL. Su configuración se valida sin arrancar servicios durante la preparación de publicación; **el primer arranque en una máquina nueva queda pendiente de comprobar**. No se promete una instalación nueva ya ejecutada.

## Equipo y migración nueva

Configuración→Usuarios permite a Dueño/Admin gestionar cuentas según su alcance. Las nuevas utilizan contraseña temporal y cambio obligatorio. Recepción opera todo el negocio sin totales/configuración; Profesional opera su perfil e indicadores propios. La [matriz completa](../roles-y-accesos.md) distingue registrar cobros de consultar información financiera global.

Existe `drizzle/0032_roles_equipo.sql`. La receta aplica migraciones al arrancar, pero esta actualización no comprobó una instalación nueva ni el journal de bases existentes. Antes de actualizar datos previos, verificar backup, migración y regresiones en QA; no usar la base del dueño como ensayo.

## Nea, simulación e IA

El servicio Nea está en el perfil opcional `agente`; no se inicia con el comando anterior. Su contexto de build apunta a `../nea-barberia`. Los simuladores quedan apagados en esta instalación básica. No apuntar el arnés histórico a otra base: sus restricciones de QA son deliberadas.

Para evaluar IA posteriormente hay que revisar `docs/barberia-whatsapp-meta.md` y los informes `docs/proyecto/FASE6A_RESULTADOS.md` y `docs/proyecto/FASE6B_PREPARACION_META.md`, configurar una clave propia fuera de Git, modelo/endpoint y presupuesto permitidos, identidad allowlisted y despacho privado. No basta con encender Nea: también se necesita el perfil del negocio y un canal de prueba autorizado. El compose deja destinos no configurados y no activa el canal externo. No modificar confirmaciones, firma o titularidad para hacer pasar un ejemplo.

WhatsApp está bloqueado por defecto en esta receta mediante un destino Graph local sin servicio y falta de App Secret real. El propietario debe autorizar por separado la preparación/conectividad externa. No poner un token real en esta receta ni publicar el panel. Confirmar versiones, cuotas y costos actuales antes de generar texto o enviar mensajes; las referencias de noviembre son históricas.

## Documentación y límites

`docs/proyecto/` conserva copias de los informes de las fases y decisiones de diseño. Incluyen rutas/fechas de la máquina original como evidencia histórica; no son valores que debas copiar en tu entorno. El código posterior incorpora Piedra, rendimiento y roles; F6A conserva su validación offline histórica y F6B su preparación sin prueba oficial acreditada. Las suites históricas no certifican esos cambios nuevos. Las capturas, logs crudos, respaldos SQL, secretos protegidos y volúmenes quedan fuera de la publicación.

Validación de cambios futuros: `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build` en Vocero; pytest según el README/AGENTS de Nea. Las pruebas PostgreSQL tienen guardas de nombre y fixtures: usar bases exclusivas y leer cada script antes de correrlo, jamás la del dueño.

Para informar un fallo: rama/commit, pasos, resultado esperado/observado y captura sanitizada. No adjuntar `.env`, tokens, firma de webhook ni datos personales. Conservar referencias de reserva QA para comprobar idempotencia.

Para detener tu instalación de pruebas conservando datos:

```sh
docker compose --env-file .env -f compose.barberia-local.yml stop
```

No usar `down -v` si se desea conservar catálogo e historial. Este repositorio mantiene la licencia y atribución originales; los cambios Barbería se desarrollan en las ramas propias. No hacer push a `upstream`.
