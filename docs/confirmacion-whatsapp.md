# Confirmación de turnos por WhatsApp

Módulo `confirmacion`, de Medio en adelante. Antes de cada turno el CRM le
escribe al cliente por WhatsApp para que confirme que viene. Si no puede, le
manda el enlace para cambiarlo o cancelarlo.

Boceto aprobado el 23/12/2026: tableros «Pedido de confirmación» y «Ajuste de
la confirmación» del lienzo.

## Lo que ve el negocio

En **Configuración › WhatsApp**, la tarjeta «Confirmación de turnos» tiene:

- un interruptor para prenderla o apagarla (viene prendida);
- con cuánta anticipación sale el pedido: 2, 24 o 48 horas (24 por defecto);
- el estado del mensaje en Meta: en revisión, aprobado o rechazado, con
  «Volver a pedir» si Meta lo rechazó.

Sin el módulo en el plan, la tarjeta no aparece y su API responde 404.

En la agenda, un turno sin confirmar puede estar:

| Estado | Cuándo |
|---|---|
| Confirmado | El cliente tocó «Confirmo», o alguien del equipo confirmó la asistencia |
| Esperando respuesta | El pedido salió, el cliente no contestó y falta más de una hora |
| Sin confirmar | No salió pedido, el cliente no contestó a tiempo o tocó «Necesito cambiar» |

En el historial del turno, la confirmación figura como «Cliente, desde WhatsApp».

## La plantilla

El pedido puede salir fuera de la ventana de 24 h del último mensaje del
cliente, así que es una plantilla aprobada por Meta: `confirmacion_turno`,
idioma `es`, categoría `UTILITY`.

```
Hola, {{1}}. Te recordamos tu turno en {{2}}:

{{3}}
{{4}}

¿Venís?
[Confirmo] [Necesito cambiar]
```

Las variables son: el primer nombre, el negocio, el día y la hora («Mañana
miércoles 23 de diciembre, 14:45») y el servicio con el profesional.

La plantilla se le pide a Meta sola al conectar el número
(`PUT /api/settings/whatsapp`). Si falla, la conexión queda guardada igual y la
tarjeta ofrece pedirla. Mientras Meta no la aprueba, no sale ningún pedido.

## Cuándo sale el pedido

Un worker dentro del proceso (`iniciarConfirmaciones`, arrancado en
`instrumentation-node.ts`) revisa una vez por minuto. Un turno recibe el pedido
si cumple todo esto:

- es una sesión agendada de la agenda multibarbero, no de prueba ni sin turno;
- no tiene la asistencia confirmada;
- falta menos que la anticipación elegida;
- se reservó con al menos esa anticipación (si se reservó más cerca, ya tiene
  su confirmación al reservar);
- el cliente tiene celular o identidad de WhatsApp;
- el negocio tiene el módulo, la confirmación prendida y la plantilla aprobada;
- no salió ya un pedido para ese turno en ese horario.

El pedido se reclama en la base (`barber_confirmation_request`) antes de
llamar a Meta. Así un turno nunca recibe dos pedidos para el mismo horario. Si
el envío falla, queda `failed` y no se reintenta: el turno queda «Sin
confirmar». Si el turno se mueve, el horario nuevo puede recibir su propio
pedido.

## Las respuestas

Cada botón lleva un dato firmado:
`barberia:confirmacion:v1:{confirmo|cambiar}:{turno}:{firma}`. La firma (HMAC
con `BETTER_AUTH_SECRET`) ata el negocio, el turno, el horario del pedido y la
respuesta.

Las respuestas las contesta el CRM, con o sin IA, y no se le pasan a Nea. Solo
se aceptan desde el webhook firmado (`inbox/ingest.ts` → `entradaConfirmacion`).

| Respuesta | Qué pasa |
|---|---|
| «Confirmo» | Marca la asistencia con el actor `cliente_whatsapp`, que solo puede hacer eso, y responde «¡Gracias, Juan! Te esperamos mañana a las 14:45.» |
| «Necesito cambiar» | Manda el botón «Ver mi turno» con el enlace del turno en la página. Si faltan menos de 2 horas (o la página no está activa), avisa y pasa la conversación a una persona |
| El otro botón después de contestar | «Ya tenemos tu respuesta, ¡gracias!» |
| Un botón de un horario viejo, de otro cliente o con la firma mal | «Ese turno ya cambió y ese botón dejó de valer…». No cambia nada |
| El mismo mensaje repetido por Meta | Nada: se descarta por su `wa_message_id` |

## La página de reservas

Con el módulo, la confirmación prendida y la plantilla aprobada
(`confirmaPorWhatsapp`), la página avisa que antes del turno se le va a pedir
la confirmación por WhatsApp. Si no, habla como en Básico.

Un contacto nuevo creado desde la página guarda su nombre como escrito por una
persona (`name_source = manual`). Así el nombre del perfil de WhatsApp no lo
reemplaza cuando el cliente contesta por el chat.

## Pruebas

- Unitarias: `crm/tests/unit/confirmacion.test.ts`.
- De punta a punta: `crm/scripts/e2e-barberia-confirmacion.mjs`, con el
  WhatsApp simulado. Tarda unos 3 minutos, porque espera las pasadas del
  worker. Comprueba los 13 casos de este documento.
