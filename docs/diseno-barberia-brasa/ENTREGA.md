# Entrega del tema Brasa (rubro Barbería)

Rama: `feature/tema-brasa`. Base anterior a Brasa: `ae0ba1f`.
Alcance: la capa visual y de movimiento del rubro Barbería. Los demás rubros siguen en Piedra.

## Qué cambió, fase por fase

| Fase | Commit | Contenido |
|---|---|---|
| 1 | `72ad19a` | Tokens, tipografía Anton, tema por defecto según el rubro, acento rojo derivado del color de la marca, contraste y tokens de movimiento |
| 2 | `c872763` | Piezas comunes: navegación, botones, campos, selectores con pastilla deslizante y títulos con acento |
| 3 | `cae82db` | Pantallas del panel: inicio, agenda, clientes, bandeja y ajustes |
| 4 | `7188219` | Ingreso dividido con escena, página de reservas rediseñada y campos nuevos en Marca (foto de portada, dirección, enlace a Maps, año de apertura) |
| 5 | `54ee9ef` | Pantalla de carga (una vez por sesión) y sistema de movimiento: entrada de sección, listas escalonadas, panel lateral, esqueletos, contador, destello al cambiar de estado |
| — | `ec732d0` | Reservas: «Cerrado» si el local no atiende ese día y «Sin turnos disponibles» si está lleno |
| — | `57fee2c` | Avisos flotantes para las confirmaciones del panel |
| 6 | este commit | Cierre: esqueletos con su propio redondeo y este documento |

### Archivos por fase

**Fase 1**: `crm/src/app/globals.css`, `crm/src/app/layout.tsx`, `crm/src/lib/branding.ts`, `crm/src/lib/temas.ts`, `crm/src/server/apariencia.ts`, `crm/tests/unit/branding.test.ts`, `crm/tests/unit/contraste-temas.test.ts`, `crm/tests/unit/temas.test.ts`.

**Fase 2**: `crm/src/app/globals.css`, `crm/src/components/bookings/agenda-barberia-client.tsx`, `crm/src/components/bookings/agenda-piezas.tsx`, `crm/src/components/bookings/inicio-barberia.tsx`, `crm/src/components/brand-mark.tsx`, `crm/src/components/navegacion-agenda.tsx`, `crm/src/components/ui/button.tsx`, `crm/src/components/ui/input.tsx`, `crm/src/components/ui/pastilla-deslizante.tsx`, `crm/src/components/ui/titulo.tsx`, `crm/src/lib/agenda-vista.ts`, `crm/src/lib/temas.ts`, `crm/tailwind.config.ts`.

**Fase 3**: `crm/src/app/(app)/settings/layout.tsx`, `crm/src/app/globals.css`, `crm/src/components/avatar.tsx`, `crm/src/components/bookings/agenda-grilla.tsx`, `crm/src/components/bookings/agenda-piezas.tsx`, `crm/src/components/bookings/inicio-barberia.tsx`, `crm/src/components/contacts/contacts-client.tsx`, `crm/src/components/inbox/conversation-list.tsx`, `crm/src/components/settings/catalogo-client.tsx`, `crm/src/components/settings/confirmacion-card.tsx`, `crm/src/components/settings/settings-nav.tsx`.

**Fase 4**: `crm/src/app/(app)/settings/branding/page.tsx`, `crm/src/app/(auth)/layout.tsx`, `crm/src/app/(auth)/login/page.tsx`, `crm/src/app/api/branding/portada/route.ts`, `crm/src/app/api/reservar/[negocio]/portada/route.ts`, `crm/src/app/api/settings/branding/portada/route.ts`, `crm/src/app/api/settings/branding/route.ts`, `crm/src/app/globals.css`, `crm/src/components/escena-ingreso.tsx`, `crm/src/components/login-form.tsx`, `crm/src/components/reservar/reservar-cliente.tsx`, `crm/src/components/settings/branding-client.tsx`, `crm/src/components/settings/portada-card.tsx`, `crm/src/lib/branding.ts`, `crm/src/lib/portada.ts`, `crm/src/lib/reservas-web.ts`, `crm/src/lib/vocabulario.ts`, `crm/src/server/barberia/reservas-web.ts`, `crm/src/server/portada.ts`, `crm/tests/unit/brasa-marca.test.ts`.

**Fase 5**: `crm/src/app/(app)/layout.tsx`, `crm/src/app/(app)/loading.tsx`, `crm/src/app/(app)/template.tsx`, `crm/src/app/globals.css`, `crm/src/components/bookings/agenda-barberia-client.tsx`, `crm/src/components/bookings/agenda-piezas.tsx`, `crm/src/components/bookings/inicio-barberia.tsx`, `crm/src/components/inbox/conversation-list.tsx`, `crm/src/components/pantalla-carga.tsx`, `crm/src/components/reservar/reservar-cliente.tsx`, `crm/src/components/settings/catalogo-client.tsx`, `crm/src/components/ui/contador.tsx`, `crm/src/lib/reservas-web.ts`, `crm/src/server/barberia/reservas-web.ts`.

**Cerrado / Sin turnos**: `crm/src/components/reservar/reservar-cliente.tsx`, `crm/src/lib/reservas-web.ts`, `crm/src/server/barberia/reservas-web.ts`, `crm/tests/unit/brasa-marca.test.ts`.

**Avisos flotantes**: `crm/src/app/(app)/layout.tsx`, `crm/src/app/globals.css`, `crm/src/components/agent/agent-client.tsx`, `crm/src/components/avisos-flotantes.tsx`, `crm/src/components/bookings/agenda-barberia-client.tsx`, `crm/src/components/bookings/gestion-atencion.tsx`, `crm/src/components/contacts/new-contact-dialog.tsx`, `crm/src/components/finanzas/finanzas-cliente.tsx`, `crm/src/components/inbox/delete-conversation-dialog.tsx`, `crm/src/components/inbox/inbox-client.tsx`, `crm/src/components/settings/branding-client.tsx`, `crm/src/components/settings/catalogo-client.tsx`, `crm/src/components/settings/favicon-card.tsx`, `crm/src/components/settings/horarios-client.tsx`, `crm/src/components/settings/portada-card.tsx`, `crm/src/lib/avisos-agenda.ts`, `crm/src/lib/avisos.ts`, `crm/tests/unit/avisos.test.ts`.

**Fase 6**: `crm/src/app/(app)/loading.tsx`, `crm/src/app/globals.css`, `docs/diseno-barberia-brasa/ENTREGA.md`.

## Avisos flotantes

Un solo sistema (`crm/src/lib/avisos.ts` + `crm/src/components/avisos-flotantes.tsx`), abajo al centro, encima de la barra del celular.

- Tres tipos: éxito (4 s), información (5 s) y error (7 s). Se pausan con el puntero o el foco.
- Como mucho tres a la vez. Un texto repetido renueva el aviso en lugar de apilarse.
- Los errores se anuncian como alerta para lectores de pantalla; los demás, como estado.
- Cubren la agenda (reservar, mover, asistencia, ausencia, cancelar, atención, cobros, bloqueos), el catálogo, los horarios, las finanzas (gasto, caja), la marca, la portada, el ícono, el agente, los contactos y la bandeja.

## Rendimiento: antes y después

Se compararon dos builds de producción: `ae0ba1f` (antes) y `57fee2c` (después).

### Peso (build de Next)

| Ruta | First Load JS antes | Después |
|---|---|---|
| `/` | 126 kB | 126 kB |
| `/bookings` | 183 kB | 185 kB |
| `/contacts` | 144 kB | 145 kB |
| `/finanzas` | 148 kB | 149 kB |
| `/inbox` | 161 kB | 161 kB |
| `/login` | 129 kB | 133 kB |
| `/reservar/[negocio]` | 133 kB | 139 kB |
| `/settings/branding` | 166 kB | 168 kB |

El JS compartido queda igual (102 kB). El CSS crece de 14,8 kB a 19,2 kB comprimido (+4,4 kB).

### Medición en navegador

Condiciones: pantalla de 390 px, CPU frenada 4× y mediana de varias corridas. Los valores están en milisegundos. «Con carga» es la primera visita de la sesión, que muestra la pantalla de carga.

| Ruta | LCP antes | LCP después | LCP después, con carga | FCP antes | FCP después |
|---|---|---|---|---|---|
| `/login` | 1368 | 1880 | 1832 | 1368 | 1880 |
| `/reservar` | 1240 | 1672 | 2064 | 1240 | 1672 |
| `/` | 5548 | 3388 | 3432 | 1056 | 1236 |
| `/bookings` | 5624 | 3420 | 3084 | 1112 | 1192 |
| `/inbox` | 5240 | 3676 | 1704 | 1104 | 916 |
| `/contacts` | 1744 | 3744 | 2348 | 936 | 1272 |

- **CLS**: queda en 0,035 o menos en todas las rutas. El diseño no mueve el contenido al cargar.
- **TBT y carga completa**: parecidos antes y después. Con la CPU frenada, el TBT va de 2,2 a 3,7 s y la carga completa de 2,7 a 4,0 s en ambas versiones.

### Lectura

**Mejora**
- El panel (inicio, agenda y bandeja) muestra su contenido principal antes: el LCP baja unos 2 s, porque el título grande se pinta enseguida.

**Empeora**
- El ingreso y la página de reservas tardan unos 400–500 ms más en pintar con la CPU frenada 4×. En una CPU normal son unos 100 ms.
- La causa es la tipografía del diseño: tres familias, títulos gigantes y la escena del ingreso. Cada cálculo de diseño de página cuesta más (de unos 1000 a 1500 ms frenado).
- No es el movimiento: las animaciones solo usan transform y opacity, y no quedan corriendo.
- Clientes empeora su LCP (de 1,7 a 3,7 s sin la pantalla de carga). Conviene revisarlo aparte.

**Peso**
- El JavaScript casi no cambia: de 0 a 6 kB por ruta.

## Video y capturas

Videos de unos 24 s (webm, mp4 y gif):
- Panel en computadora: pantalla de carga, cambio de sección, esqueletos y panel lateral.
- Reservas en celular: pantalla de carga y paso a paso con dirección.

Capturas finales en 1440 y 390 px: inicio, agenda, clientes, bandeja, barberos, marca, finanzas, ingreso y reservas.

Los archivos quedaron en la carpeta de trabajo de la sesión. No están en el repositorio.

## Pendientes conocidos (fuera de esta entrega)

- La ficha del cliente como panel lateral.
- La barra de progreso del plan en Barberos.
- La tarjeta «Cómo se ve en la agenda».
- La vista previa de Marca todavía muestra la barra lateral anterior y no sigue a Brasa.
- Los diálogos no tienen animación de salida.
- El catálogo y los horarios guardan un estado `success` que ya no se usa (no rompe nada).
- La medición de Clientes y del primer pintado del ingreso y de reservas, ya explicada arriba.
