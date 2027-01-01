# Barberia System v1.0

Primera versión estable. Reúne lo construido desde la v0.3: los planes, la página de reservas, WhatsApp con IA, las finanzas básicas, el servidor con HTTPS y el diseño Brasa para barberías.

## Qué trae cada plan

| Plan | Qué funciona en la v1.0 |
|---|---|
| Básico | Agenda por profesional, barberos, servicios, horarios, clientes, cobros, Inicio y la página web de reservas |
| Medio | Lo anterior, más WhatsApp con IA (responde dudas y manda a la página), bandeja con toma humana, confirmación «Confirmo / Necesito cambiar» y finanzas básicas con cierre de caja |
| Profesional | Lo anterior, más la IA que agenda dentro del chat |
| Premium | Lo mismo que Profesional por ahora (sus módulos propios llegan en próximas versiones) |

## Lo nuevo desde la v0.3

- **Planes y módulos**: cuatro planes acumulativos; lo que un plan no incluye no aparece. El superadministrador los maneja en Plataforma. Ver [planes.md](planes.md).
- **Página de reservas**: el cliente elige servicio, profesional, día y hora, y puede cambiar o cancelar hasta 2 h antes. Los días muestran «Cerrado» o «Sin turnos disponibles». Ver [reservas-web.md](reservas-web.md).
- **WhatsApp**: menú de dos mensajes, confirmación de turnos con anticipación configurable y aviso de «Tu turno quedó reservado». Ver [confirmacion-whatsapp.md](confirmacion-whatsapp.md).
- **IA**: mensajes más naturales. Cuando alguien responde desde el panel la IA se pausa, y vuelve sola tras el tiempo que elige cada negocio (2 h por defecto).
- **Finanzas básicas**: cobros por medio de pago, gastos con categoría, ganancia y cierre de caja diario. Ver [finanzas.md](finanzas.md).
- **Servidor**: HTTPS con Caddy y copias de seguridad automáticas, más un modo de ensayo desde una PC con túnel gratis. Ver [despliegue.md](despliegue.md).
- **Diseño Brasa** para barberías: ingreso con escena, panel y reservas rediseñados, pantalla de carga, movimiento y avisos flotantes. Los demás rubros siguen en Piedra. Ver [diseno-barberia-brasa/ENTREGA.md](diseno-barberia-brasa/ENTREGA.md).

## Probado

- Chequeo de tipos, lint y 1547 pruebas unitarias en verde.
- Builds de producción del panel (local y en Docker).
- Con WhatsApp real, usando el número de prueba de Meta: mensajes por el webhook firmado, menú del plan Medio, reserva por la página y aviso de confirmación.

## Queda pendiente

- **Probar con WhatsApp real** los mensajes nuevos de la IA y la reserva dentro del chat (plan Profesional). Tienen pruebas automáticas, pero la prueba real se cortó cuando venció el token temporal de Meta.
- **Módulos que todavía no existen** (el sistema los oculta aunque el plan los nombre):
  - Profesional: recordatorios automáticos y lista de espera.
  - Premium: recuperar clientes inactivos, avisos masivos, finanzas avanzadas (comisiones) y varias sucursales.
- **Diseño**: la carga de Clientes, la vista previa de Marca con Brasa, la ficha del cliente como panel lateral y la barra del plan en Barberos.
- **Número real de la tienda y servidor propio**, después de la prueba completa con el número de Meta.

## Volver atrás

Si algo falla, se vuelve a la etiqueta `v0.3` y el arreglo va en una rama `fix/`. Ver [flujo-de-trabajo.md](flujo-de-trabajo.md).
