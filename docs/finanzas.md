# Finanzas básicas

Módulo `finanzas_basicas`, de Medio en adelante. Muestra lo cobrado, los
gastos, la ganancia y la caja del negocio, y permite cerrar la caja contando el
efectivo.

Boceto aprobado el 23/12/2026: tableros «Finanzas», «Cerrar la caja» y
«Cargar gasto» del lienzo.

Las comisiones de los profesionales no están acá: son de las finanzas
avanzadas (Premium).

## Quién entra

| Quién | Qué ve |
|---|---|
| Dueño y administración | Todo: totales, caja, gastos, cierres. Pueden anular gastos |
| Recepción, si el dueño la habilitó | Solo «Cargar gasto», sus gastos de hoy y «Cerrar caja» a ciegas. No ve totales, ganancia ni cuánto debería haber |
| Recepción sin habilitar, Profesional | Nada: la entrada no aparece y la URL da 404 |

El dueño habilita a Recepción en **Configuración › Usuarios › «Recepción carga
gastos y cierra la caja»** (apagado por defecto; queda en el registro de
auditoría). El menú de Recepción cambia la próxima vez que recarga la página.

Sin el módulo en el plan, la pantalla, la API y el interruptor no existen (404).

## La pantalla

Por **Hoy, Semana o Mes**:

- **Cobrado**: los cobros válidos, por la fecha del cobro (lo mismo que suma el
  Inicio).
- **Gastos**: los gastos válidos, por la fecha en que se cargaron.
- **Ganancia**: cobrado menos gastos. Puede ser negativa.
- **Pendientes de cobro**: atenciones terminadas en el período sin cobro, con
  el monto.
- **Cobrado por medio de pago** (efectivo, transferencia, tarjeta) y **por
  profesional** (con cuántos cobros).
- La lista de **gastos**, los anulados tachados con su motivo.
- Los últimos 10 **cierres de caja**: cuánto debía haber, cuánto se contó y la
  diferencia («Justo», «Faltó…», «Sobró…»), con el motivo.

## Gastos

- Monto en guaraníes, una categoría fija (Productos, Alquiler, Servicios,
  Limpieza, Sueldos, Otros), un detalle opcional de hasta 120 letras y cómo se
  pagó: **efectivo de la caja** o **transferencia o tarjeta**.
- Solo el de efectivo baja lo que debería haber en la caja.
- No se borran: el dueño o la administración los **anula** con motivo y dejan de
  sumar.
- La misma `operationKey` repetida devuelve el mismo gasto (doble clic o
  reintento); con otros datos, 422.

## La caja

La caja va **de un cierre al siguiente**. La primera abre al empezar el día en
que se usa por primera vez, con Gs. 0.

**Debería haber = lo que quedó del cierre anterior + cobros en efectivo − gastos
pagados con efectivo de la caja.**

En la caja todo cuenta por el **momento en que se cargó en el sistema**, no por
la hora que dice el cobro. Así, lo que se carga después de cerrar entra en la
caja siguiente.

Al cerrar:

1. Se anota cuánto efectivo se contó.
2. Si no coincide con lo que debería haber, el dueño o la administración tienen
   que escribir qué pasó (422 `reason_required` si falta).
3. Se anota cuánto se saca. Lo que queda abre la caja siguiente.

Recepción cierra **a ciegas**: no ve cuánto debería haber, el motivo es opcional
y la respuesta no trae la diferencia. El dueño la ve en «Cierres de caja
anteriores», marcada «contó sin ver».

Reglas:

- Un cierre no se borra ni se edita.
- Un cierre a la vez por negocio (bloqueo en la base). Si otra persona cerró la
  caja mientras tanto, 409 `cash_changed`: hay que volver a mirar los números.
- La misma `operationKey` devuelve el mismo cierre.
- Corregir o anular un cobro o un gasto de una caja ya cerrada **no reabre** ese
  cierre: la diferencia aparece en el conteo siguiente.

## Para programar

| Qué | Dónde |
|---|---|
| Reglas puras (categorías, montos, cálculo de la caja) | `crm/src/lib/barberia-finanzas.ts` |
| Consultas, gastos y cierre | `crm/src/server/barberia/finanzas.ts` |
| Rutas | `crm/src/server/barberia/finanzas-http.ts` y `crm/src/app/api/barberia/v1/finanzas/` |
| Pantalla | `crm/src/app/(app)/finanzas/page.tsx` y `crm/src/components/finanzas/finanzas-cliente.tsx` |
| Tablas | `barber_expense` y `barber_cash_close` (migración `0037_finanzas_basicas`) |

API (todas con sesión; con `Origin` propio para escribir):

| Método | Ruta | Quién |
|---|---|---|
| GET | `/api/barberia/v1/finanzas?period=today\|week\|month&date=AAAA-MM-DD` | Dueño y admin: `modo: "total"`. Recepción habilitada: `modo: "carga"` |
| POST | `/api/barberia/v1/finanzas/gastos` | Los dos |
| POST | `/api/barberia/v1/finanzas/gastos/{id}/anular` | Dueño y admin |
| POST | `/api/barberia/v1/finanzas/caja/cerrar` | Los dos (Recepción, a ciegas) |

Cada gasto o cierre publica `finanzas.updated` por el SSE (sin datos): la
pantalla se vuelve a pedir sola.

## Pruebas

- Unitarias: `crm/tests/unit/finanzas.test.ts`.
- De punta a punta: `crm/scripts/e2e-barberia-finanzas.mjs` (9 casos, con la app
  de QA). Borra los gastos y cierres que crea. El cobro de prueba queda, porque
  los cobros no se borran.
