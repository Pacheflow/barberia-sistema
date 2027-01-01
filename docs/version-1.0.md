# Barberia System v1.0

Primera versión estable. Reúne todo lo construido desde la v0.3.

## Qué trae cada plan

| Plan | Qué funciona en la v1.0 |
|---|---|
| Básico | Agenda por profesional, barberos, servicios, horarios, clientes, cobros, Inicio y la página web de reservas |
| Medio | Lo anterior, más WhatsApp con IA (responde dudas y manda a la página), bandeja para responder desde el panel, confirmación «Confirmo / Necesito cambiar» y finanzas básicas con cierre de caja |
| Profesional | Lo anterior, más la IA que agenda dentro del chat |
| Premium | Lo mismo que Profesional por ahora (sus módulos propios llegan en próximas versiones) |

## Lo nuevo desde la v0.3

- **Planes**: cuatro planes que se suman uno sobre otro. Lo que un plan no incluye no aparece. El administrador los maneja desde Plataforma. Ver [planes.md](planes.md).
- **Página de reservas**: el cliente elige servicio, profesional, día y hora, y puede cambiar o cancelar hasta 2 h antes. Los días muestran «Cerrado» cuando el local no atiende y «Sin turnos disponibles» cuando está lleno. Ver [reservas-web.md](reservas-web.md).
- **WhatsApp**: menú con el botón para reservar, «Mis reservas» y «Hablar con una persona». Confirmación del turno con la anticipación que elige cada negocio, y aviso de «Tu turno quedó reservado». Ver [confirmacion-whatsapp.md](confirmacion-whatsapp.md).
- **IA**: responde de forma más natural. Cuando alguien contesta desde el panel, la IA se pausa y vuelve sola tras el tiempo que elige cada negocio (2 h por defecto).
- **Finanzas**: cobros por medio de pago, gastos con categoría, ganancia y cierre de caja diario. Ver [finanzas.md](finanzas.md).
- **Aspecto nuevo para barberías**: pantalla de ingreso con la foto y los datos del local, panel y página de reservas renovados, pantalla de carga y movimientos suaves. En Marca se cargan la foto de portada, la dirección, el enlace a Google Maps y el año de apertura.
- **Avisos en pantalla**: al guardar, confirmar o cancelar algo, aparece un aviso corto que dice si salió bien o si hubo un error.
- **Servidor**: HTTPS y copias de seguridad automáticas, y un modo de prueba desde una PC. Ver [despliegue.md](despliegue.md).

## Probado

- Pruebas automáticas en verde (1547).
- El programa armado para producción, en la PC y en Docker.
- Con WhatsApp real, usando el número de prueba de Meta: mensajes entrando, menú del plan Medio, reserva por la página y aviso de confirmación.

## Queda pendiente

- **Probar con WhatsApp real** las respuestas nuevas de la IA y la reserva dentro del chat (plan Profesional). Tienen pruebas automáticas, pero la prueba real se cortó cuando venció el permiso temporal de Meta.
- **Módulos que todavía no existen** (no aparecen aunque el plan los nombre):
  - Profesional: recordatorios automáticos y lista de espera.
  - Premium: recuperar clientes inactivos, avisos masivos, comisiones de los barberos y varias sucursales.
- **Detalles de pantallas**: que Clientes cargue más rápido, la vista previa de Marca con el aspecto nuevo, la ficha del cliente como panel lateral y la barra del plan en Barberos.
- **Número real de la tienda y servidor propio**, después de terminar la prueba con el número de Meta.

## Volver atrás

Si algo falla, se vuelve a la versión `v0.3` y el arreglo va aparte. Ver [flujo-de-trabajo.md](flujo-de-trabajo.md).
