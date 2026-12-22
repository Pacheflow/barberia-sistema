# Página pública de reservas (Parte 5)

Es la página donde el cliente reserva solo, sin cuenta: `/reservar/{negocio}`, donde `{negocio}` es el `slug` del negocio. El dueño encuentra el enlace en **Configuración → Horarios**, con los botones «Copiar» y «Abrir».

## Qué hace el cliente

1. **Servicio:** cada uno con su duración y su precio.
2. **Profesional:** «El primero libre» va primero. Después vienen los que hacen ese servicio.
3. **Día y hora:** solo se muestran horarios libres, de 7 días por vez. Mandan el horario del negocio y su plazo máximo (`max_days_ahead`).
4. **Datos:** solo nombre y celular. El celular se guarda como lo guarda WhatsApp (`595981…`). Si el número ya existe, el turno queda a nombre de ese cliente.

Al confirmar, la dirección de la página cambia al **enlace del turno**: `/reservar/{negocio}/turno/{enlace}`. Desde ahí el cliente puede:

- agregar el turno a su calendario (archivo .ics);
- cambiar el día o la hora;
- cancelar.

Cambiar o cancelar se puede **hasta 2 horas antes** y solo si el horario nuevo está libre. Con menos tiempo, la página le pide que se comunique con el negocio.

## Por plan

- **Básico:** la página, y nada sale por WhatsApp.
- **Medio en adelante:** los textos mencionan la confirmación por WhatsApp. Se encienden cuando exista el módulo `confirmacion`; hasta entonces la página habla como en Básico, para no prometer un mensaje que no se envía.
- **Sin el módulo `reservas_web`, o con la agenda sin activar:** la página y su API responden 404.

## Desde WhatsApp

Qué hace la IA con la agenda depende del plan. El CRM se lo dice a Nea en el perfil (`GET /api/bot/profile`, campo `capabilities`):

| Plan | Capacidad | Qué hace la IA |
|---|---|---|
| Medio | `barberia_menu_v1` | Responde dudas (precios, profesionales, horario). Para reservar, cambiar, cancelar o ver turnos, y al saludar por primera vez, manda el menú. **No agenda en el chat.** |
| Profesional y Premium (módulo `reservar_en_chat`) | `barberia_agenda_v1` | Agenda dentro del chat, con oferta, resumen y botón de confirmación (Fase 5). No usa el menú. |

**El menú son dos mensajes de sesión, sin plantilla.** Los arma el CRM, no el modelo (`POST /api/bot/barberia/v1/menu`):

1. Un mensaje con el botón **«Hacer una reserva»**, que abre esta página.
2. Un mensaje con los botones **«Mis reservas»** y **«Hablar con alguien»**.

Meta corta los rótulos de botón en 20 caracteres, por eso no dicen «Quiero hacer una reserva» ni «Hablar con una persona».

**Los dos botones del segundo mensaje los contesta el CRM, sin despachar a la IA:**

- «Mis reservas»: sin turnos, ofrece reservar; con un turno, manda un botón «Ver mi turno»; con varios, manda un texto con un enlace por turno.
- «Hablar con alguien»: avisa y deja la conversación para una persona (toma humana, motivo `cliente`).

**El enlace que manda el menú lleva `?c={contacto}.{vence}.{firma}`.** Es una HMAC con `BETTER_AUTH_SECRET` y vence a los 7 días, porque muestra el nombre y el celular a quien tenga el enlace.

- La página llega con el nombre y el celular ya completos.
- La reserva queda en la misma ficha del chat, salvo que el cliente escriba otro celular. Así «Mis reservas» la encuentra.
- Un enlace vencido o alterado se ignora, y la página funciona como si se entrara directo.

## Cómo está hecho

| Pieza | Dónde |
|---|---|
| Reglas compartidas: celular, 2 horas, validación | `crm/src/lib/reservas-web.ts` |
| Servidor: negocio, horarios, oferta, reserva, enlace, cambio y cancelación | `crm/src/server/barberia/reservas-web.ts` |
| API pública, con límite por IP y mensajes para el cliente | `crm/src/server/barberia/reservas-web-http.ts` y `crm/src/app/api/reservar/[negocio]/…` |
| Páginas | `crm/src/app/reservar/[negocio]/…` y `crm/src/components/reservar/reservar-cliente.tsx` |
| Enlace en el panel | `crm/src/components/settings/enlace-reservas.tsx` |
| Menú de WhatsApp (Medio): mensajes, botones y respuestas | `crm/src/lib/barberia-whatsapp.ts`, `crm/src/server/barberia/menu-whatsapp.ts` y, en Nea, `barberia_menu` en `nea/app/barberia.py` |

- **Mismo motor que el panel.** La página usa `reservas.ts`: ofertas con token, idempotencia y la exclusión de solapes de PostgreSQL. Dos clientes no pueden quedarse con el mismo horario: el segundo ve «Ese horario se acaba de ocupar».
- **Quién actúa.** El cliente entra como `actorWeb`, con el rol `cliente_web`. Solo puede crear, mover y cancelar, y siempre con guardia. La regla de las 2 horas se vuelve a comprobar dentro de la transacción, con el turno bloqueado.
- **Cómo se marca el turno.** Queda con `creation_channel = 'web'` (migración `0034_reservas_web`) y `source = 'manual'`. En la agenda se ve «Página» o «Reservó por la página», y en el historial, «Cliente, desde la página».
- **El enlace del turno.** Tiene la forma `{bookingId}.{firma}`, donde la firma es una HMAC del negocio y del turno, hecha con `BETTER_AUTH_SECRET`. No se guarda en la base: se recalcula cada vez. Por eso, si el cliente reintenta la misma reserva, recibe el mismo enlace. Si se cambia el secreto, los enlaces viejos dejan de funcionar.

## Pruebas

- **Unitarias:** `crm/tests/unit/reservas-web.test.ts`.
- **De punta a punta contra QA:** `crm/scripts/e2e-barberia-reservas-web.mjs`, con `OWNER_EMAIL`, `OWNER_PASSWORD`, `BASE_URL` y `NEGOCIO`. Hace 10 comprobaciones:
  - reservar en un Chromium de celular;
  - ver en el panel que el turno entró por la página;
  - que el mismo celular sea el mismo cliente;
  - cambiar y cancelar desde el enlace;
  - dos clientes por el mismo horario;
  - reintentar la misma reserva;
  - enlaces falsos;
  - la regla de las 2 horas;
  - la vista de computadora.
- **El menú de WhatsApp:** `crm/tests/unit/menu-whatsapp.test.ts`, `nea/tests/test_barberia.py` y, de punta a punta, `crm/scripts/e2e-barberia-menu-whatsapp.mjs`.
  - Pide además `DATABASE_URL` y `BOT_API_KEY`.
  - La app tiene que correr con WhatsApp simulado: `WA_MOCK_ENABLED=true`, `META_GRAPH_BASE_URL` apuntando a `/api/dev/wa-mock/graph`, `META_APP_SECRET` y `BARBERIA_AGENT=on`.
  - Conecta un número ficticio y, al terminar, deja el plan y la conexión como estaban.
  - Hace 9 comprobaciones:
    - las capacidades por plan;
    - que Medio no pueda agendar en el chat;
    - los dos mensajes del menú;
    - que la reserva quede en la ficha del chat;
    - «Mis reservas»;
    - que un botón repetido no responda dos veces;
    - «Hablar con alguien».

## Pendiente

- La confirmación «Confirmo / Necesito cambiar» por WhatsApp (módulo `confirmacion`). Cada negocio elige con cuánta anticipación sale. Como sale fuera de la ventana de 24 h, necesita una plantilla aprobada por Meta, con botones.
- Que cada negocio pueda elegir si muestra precios y si ofrece «El primero libre».
- El logo y la dirección del negocio en el encabezado.
