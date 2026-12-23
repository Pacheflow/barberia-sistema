# Planes y módulos

Cada negocio tiene **un plan** y, opcionalmente, **módulos «a medida»** que el
superadministrador le prende a mano encima del plan. Los planes son datos (tabla
`plan`), no código: nombre, módulos y límites se editan desde
**Configuración › Plataforma › Planes y negocios**.

## Los cuatro planes (acumulativos)

| Plan | Suma | Profesionales activos | Mensajes de IA / mes | Avisos masivos / mes |
|---|---|---|---|---|
| Básico | Agenda, profesionales, servicios, horarios, clientes, cobros, Inicio y la página web de reservas | 3 | 0 | 0 |
| Medio | WhatsApp con IA (responde dudas y manda a la página de reservas), bandeja con toma humana, «Confirmo / Necesito cambiar», finanzas básicas | 6 | 1500 | 0 |
| Profesional | La IA agenda dentro del chat (`reservar_en_chat`), recordatorios automáticos, lista de espera | 10 | 3000 | 0 |
| Premium | Recuperar inactivos, avisos masivos, finanzas avanzadas, varias sucursales | 15 | 5000 | 4 |

- Usuarios: sin límite en todos los planes.
- Un límite vacío es «sin límite».
- `reservar_en_chat` llegó a Profesional y Premium con la migración `0035_reservar_en_chat`. Qué hace la IA en cada plan: ver [reservas-web.md](reservas-web.md#desde-whatsapp).
- Todo negocio nuevo nace en Básico (`PLAN_POR_DEFECTO`). Los que ya existían
  pasaron a Premium con la migración `0033_planes`.

## La regla

**Lo que no está en el plan no existe para ese negocio:**

- no aparece en el menú;
- no hay candados, ni «disponible en un plan superior», ni botones deshabilitados;
- su página responde 404;
- su API responde 404 vacío.

En Básico no sale ningún WhatsApp. Bajar de plan no borra datos: solo deja de
mostrar lo que el plan nuevo no incluye.

## Dónde se aplica

| Pieza | Qué hace sin el módulo |
|---|---|
| `tieneModulo(org, m)` (`crm/src/server/planes/modulos.ts`) | La pregunta central: lo que la instalación tiene **y** lo que el plan o un extra incluyen |
| `withPermiso` / `exigirCapacidad` | Plan × rol. Cada capacidad con módulo (`CAPACIDAD_MODULO` en `crm/src/lib/planes/modulos.ts`) primero pide el módulo (404) y después el rol (403) |
| Menú, Configuración y barra de comandos | Filtran con `permitido(rol, capacidad, modulos)` |
| Webhook de WhatsApp (`inbox/ingest.ts`) | Sin `bandeja`, descarta el evento (no se guarda ni se reintenta) |
| Envío (`inbox/send.ts`, `prepareSend`) | Sin `bandeja`, no sale nada, por ningún camino |
| Despacho al cerebro (`dispatch/encolar.ts`, `dispatch/worker.ts`) | Sin `whatsapp_ia`, no se encola, y el worker descarta lo pendiente |
| API de Nea (`/api/bot/*` y el contrato de agenda) | Sin `whatsapp_ia`, 404 vacío. La sonda `/api/bot/availability` también: para Nea «no hay agenda» |
| Alta o activación de profesionales (`barberia/catalogo.ts`) | Al llegar al tope del plan, 409 `plan_limit`: «Llegaste al máximo de profesionales de tu plan. Escribinos para ampliarlo.» Lo que ya estaba activo se sigue editando |

Las banderas de despliegue siguen mandando sobre lo instalado. Por ejemplo,
`BARBERIA_CATALOGO` apaga la agenda aunque el plan la incluya (y con ella la
página de reservas, que usa su motor). La página de reservas (`reservas_web`)
ya existe: ver [reservas-web.md](reservas-web.md). La confirmación por WhatsApp
(`confirmacion`) también, con la misma bandera: ver
[confirmacion-whatsapp.md](confirmacion-whatsapp.md). Las finanzas básicas
(`finanzas_basicas`) también: ver [finanzas.md](finanzas.md). Los módulos que
todavía no están construidos figuran en los planes, pero no se ofrecen hasta
que existan (`moduloInstalado`).

## Plataforma (superadministrador)

- Quién entra: los correos de `SUPERADMIN_EMAILS`, separados por coma. Sin la
  variable, nadie entra. Para el resto, la pantalla y `/api/plataforma/*`
  responden 404.
- Qué se puede hacer: cambiar el plan de un negocio, prender o apagar módulos a
  medida y editar la definición de un plan.
- Cada cambio queda en el registro de auditoría: `plan.changed`,
  `plan.modules_changed` y `plan.definition_changed`.
- La caché del plan dura 30 s y se invalida al cambiar algo desde Plataforma.

## Pruebas

- Unitarias: `crm/tests/unit/planes.test.ts`. El resto de las pruebas corre con
  todos los módulos encendidos (`crm/tests/unit/setup-planes.ts`).
- De punta a punta, contra QA: `crm/scripts/e2e-barberia-planes.mjs`. El dueño de
  QA tiene que estar en `SUPERADMIN_EMAILS`. Al terminar, deja el plan como
  estaba.
