import { and, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { newId } from "@/lib/db/ids";
import { CatalogoError } from "@/lib/barberia-error";
import { puede, rolDe } from "@/lib/auth/permisos";
import type { resumenInput } from "@/lib/barberia-gestion";
import { deberiaHaber, diferenciaCaja, ganancia, type anularGastoInput, type cierreInput, type gastoInput } from "@/lib/barberia-finanzas";
import { publish } from "@/server/events/bus";
import { tieneModulo } from "@/server/planes/modulos";
import { politicaEquipo } from "@/server/equipo/politica";
import { periodoGestion, resumenGestion } from "./estadisticas";
import type { Tx } from "./horarios";

/**
 * Parte 6 — Finanzas básicas (plan Medio): lo cobrado, los gastos, la
 * ganancia y la caja. Las reglas puras están en `src/lib/barberia-finanzas.ts`.
 *
 * Fechas que mandan:
 * - En Hoy / Semana / Mes, lo cobrado va por la fecha del cobro (como en el
 *   Inicio) y los gastos por la fecha en que se cargaron.
 * - En la caja, todo va por el momento en que se cargó en el sistema: lo que
 *   se carga después de un cierre entra en la caja siguiente, aunque el cobro
 *   diga una hora anterior. Corregir o anular algo de una caja ya cerrada no
 *   reabre ese cierre: la diferencia aparece en el próximo conteo.
 */

export type AccesoFinanzas = "total" | "carga" | null;

/**
 * Quién entra a Finanzas: dueño y administración ven todo; Recepción solo
 * carga gastos y cierra la caja a ciegas, y solo si el dueño lo encendió.
 * Sin el módulo en el plan, nadie (la superficie responde 404).
 */
export async function accesoFinanzas(s: { organizationId: string; role: string }): Promise<AccesoFinanzas> {
  if (!(await tieneModulo(s.organizationId, "finanzas_basicas"))) return null;
  if (puede(s.role, "finanzas.ver")) return "total";
  if (rolDe(s.role) === "recepcion" && (await politicaEquipo(s.organizationId)).receptionFinanceEntry) return "carga";
  return null;
}

export type ActorFinanzas = { organizationId: string; userId: string; role: string; name: string };

const ts = (d: Date) => sql`${d.toISOString()}::timestamp`;
const ZONA = "America/Asuncion";

/** Cobros válidos que cuentan (no de prueba, atenciones de la agenda v2). */
function cobrosValidos(org: string) {
  const p = schema.servicePayment, b = schema.booking;
  return and(
    scoped(p.organizationId, org, eq(p.status, "valid"), eq(b.kind, "session"), eq(b.agendaVersion, 2), eq(b.status, "realizada"), eq(b.isTest, false))
  );
}

type Db = Tx | ReturnType<typeof getDb>;

/** Desde cuándo está abierta la caja y con cuánto abrió. */
async function inicioCaja(db: Db, org: string, now: Date) {
  const c = schema.barberCashClose;
  const [ultimo] = await db.select().from(c).where(eq(c.organizationId, org)).orderBy(desc(c.closedAt)).limit(1);
  if (ultimo) return { openedAt: ultimo.closedAt, opening: ultimo.remaining, primera: false };
  // La primera caja abre al empezar el día en que se usa por primera vez.
  return { openedAt: periodoGestion({ period: "today" }, now).start, opening: "0", primera: true };
}

/** Efectivo que entró y salió entre `desde` (excluido) y `hasta` (incluido). */
async function movimientosCaja(db: Db, org: string, desde: Date, hasta: Date) {
  const p = schema.servicePayment, b = schema.booking, g = schema.barberExpense;
  const [entra] = await db
    .select({ monto: sql<string>`coalesce(sum(${p.amount}),0)::text`, cantidad: sql<number>`count(*)::int` })
    .from(p)
    .innerJoin(b, sql`${b.organizationId}=${p.organizationId} and ${b.id}=${p.bookingId}`)
    .where(and(cobrosValidos(org), eq(p.method, "cash"), sql`${p.createdAt}>${ts(desde)} and ${p.createdAt}<=${ts(hasta)}`));
  const [sale] = await db
    .select({ monto: sql<string>`coalesce(sum(${g.amount}),0)::text`, cantidad: sql<number>`count(*)::int` })
    .from(g)
    .where(scoped(g.organizationId, org, eq(g.status, "valid"), eq(g.method, "cash"), sql`${g.createdAt}>${ts(desde)} and ${g.createdAt}<=${ts(hasta)}`));
  return { cashIn: entra?.monto ?? "0", cashInCount: entra?.cantidad ?? 0, cashOut: sale?.monto ?? "0", cashOutCount: sale?.cantidad ?? 0 };
}

export async function estadoCaja(org: string, now = new Date(), db: Db = getDb()) {
  const inicio = await inicioCaja(db, org, now);
  const mov = await movimientosCaja(db, org, inicio.openedAt, now);
  return { ...inicio, ...mov, expected: deberiaHaber(inicio.opening, mov.cashIn, mov.cashOut) };
}

function filaGasto(g: typeof schema.barberExpense.$inferSelect) {
  return {
    id: g.id,
    amount: g.amount,
    category: g.category,
    detail: g.detail,
    method: g.method,
    status: g.status,
    voidReason: g.voidReason,
    voidedByName: g.voidedByName,
    createdByName: g.createdByName,
    createdAt: g.createdAt,
  };
}

/** Pantalla Finanzas de dueño y administración. */
export async function resumenFinanzas(org: string, input: z.infer<typeof resumenInput>, now = new Date()) {
  const period = periodoGestion(input, now);
  const rango = (col: unknown) => sql`${col}>=${ts(period.start)} and ${col}<${ts(period.effectiveEnd)}`;
  const db = getDb();
  const p = schema.servicePayment, b = schema.booking, g = schema.barberExpense, c = schema.barberCashClose;
  const [gestion, porMedio, [pendiente], gastos, caja, cierres] = await Promise.all([
    resumenGestion(org, input, now),
    db
      .select({ method: p.method, amount: sql<string>`coalesce(sum(${p.amount}),0)::text`, count: sql<number>`count(*)::int` })
      .from(p)
      .innerJoin(b, sql`${b.organizationId}=${p.organizationId} and ${b.id}=${p.bookingId}`)
      .where(and(cobrosValidos(org), rango(p.paidAt)))
      .groupBy(p.method),
    db
      .select({ count: sql<number>`count(*)::int`, amount: sql<string>`coalesce(sum(${b.priceAmountSnapshot}),0)::text` })
      .from(b)
      .where(
        scoped(
          b.organizationId,
          org,
          eq(b.agendaVersion, 2),
          eq(b.kind, "session"),
          eq(b.isTest, false),
          eq(b.status, "realizada"),
          sql`${b.actualEndedAt} is not null and ${rango(b.actualEndedAt)} and ${b.priceAmountSnapshot}>0 and not exists(select 1 from service_payment sp where sp.organization_id=${b.organizationId} and sp.booking_id=${b.id} and sp.status='valid')`
        )
      ),
    db.select().from(g).where(scoped(g.organizationId, org, rango(g.createdAt))).orderBy(desc(g.createdAt)).limit(300),
    estadoCaja(org, now, db),
    db.select().from(c).where(eq(c.organizationId, org)).orderBy(desc(c.closedAt)).limit(10),
  ]);
  const validos = gastos.filter((x) => x.status === "valid");
  const totalGastos = validos.reduce((n, x) => n + BigInt(x.amount), 0n).toString();
  const orden = ["cash", "transfer", "card"] as const;
  return {
    period,
    zona: ZONA,
    totales: {
      cobrado: gestion.totals.income,
      cobros: gestion.totals.payments,
      gastos: totalGastos,
      cantidadGastos: validos.length,
      ganancia: ganancia(gestion.totals.income, totalGastos),
      pendientes: pendiente?.count ?? 0,
      pendienteMonto: pendiente?.amount ?? "0",
    },
    porMedio: orden.map((m) => {
      const f = porMedio.find((x) => x.method === m);
      return { method: m, amount: f?.amount ?? "0", count: f?.count ?? 0 };
    }),
    porProfesional: gestion.professionals
      // Por la fecha del cobro: una atención de otro día cobrada hoy cuenta hoy.
      .filter((x) => x.payments > 0)
      .map((x) => ({ professionalId: x.professionalId, name: x.name, amount: x.income, payments: x.payments }))
      .sort((a, z2) => (BigInt(z2.amount) > BigInt(a.amount) ? 1 : BigInt(z2.amount) < BigInt(a.amount) ? -1 : a.name.localeCompare(z2.name))),
    gastos: gastos.map(filaGasto),
    caja,
    cierres: cierres.map((x) => ({
      id: x.id,
      openedAt: x.openedAt,
      closedAt: x.closedAt,
      expected: x.expected,
      counted: x.counted,
      difference: x.difference,
      reason: x.reason,
      withdrawn: x.withdrawn,
      remaining: x.remaining,
      blind: x.blind,
      closedByName: x.closedByName,
    })),
  };
}

/** Lo que ve Recepción habilitada: sus gastos de hoy y desde cuándo está abierta la caja. Sin montos de caja. */
export async function vistaCarga(actor: ActorFinanzas, now = new Date()) {
  const g = schema.barberExpense;
  const hoy = periodoGestion({ period: "today" }, now);
  const [gastos, inicio] = await Promise.all([
    getDb()
      .select()
      .from(g)
      .where(scoped(g.organizationId, actor.organizationId, eq(g.createdBy, actor.userId), sql`${g.createdAt}>=${ts(hoy.start)}`))
      .orderBy(desc(g.createdAt)),
    inicioCaja(getDb(), actor.organizationId, now),
  ]);
  return { gastos: gastos.map(filaGasto), caja: { openedAt: inicio.openedAt, primera: inicio.primera } };
}

function avisar(org: string) {
  publish(org, { type: "finanzas.updated", data: {} });
}

/** Cargar un gasto. Repetir la misma `operationKey` devuelve el mismo gasto. */
export async function crearGasto(actor: ActorFinanzas, input: z.infer<typeof gastoInput>, now = new Date()) {
  const g = schema.barberExpense;
  const db = getDb();
  const [nuevo] = await db
    .insert(g)
    .values({
      id: newId("expense"),
      organizationId: actor.organizationId,
      amount: input.amount,
      category: input.category,
      detail: input.detail,
      method: input.method,
      createdBy: actor.userId,
      createdByName: actor.name,
      createdByRole: actor.role,
      operationKey: input.operationKey,
      createdAt: now,
    })
    .onConflictDoNothing({ target: [g.organizationId, g.createdBy, g.operationKey] })
    .returning();
  if (nuevo) {
    avisar(actor.organizationId);
    return { gasto: filaGasto(nuevo), creado: true };
  }
  const [previo] = await db
    .select()
    .from(g)
    .where(scoped(g.organizationId, actor.organizationId, eq(g.createdBy, actor.userId), eq(g.operationKey, input.operationKey)));
  if (!previo) throw new CatalogoError(409, "conflict", "No se pudo guardar el gasto. Probá de nuevo.");
  if (previo.amount !== input.amount || previo.category !== input.category || previo.method !== input.method || (previo.detail ?? null) !== input.detail)
    throw new CatalogoError(422, "invalid_key", "Esa clave ya se usó para otro gasto");
  return { gasto: filaGasto(previo), creado: false };
}

/** Anular un gasto (no se borra). Solo dueño y administración. */
export async function anularGasto(actor: ActorFinanzas, id: string, input: z.infer<typeof anularGastoInput>, now = new Date()) {
  const g = schema.barberExpense;
  const [hecho] = await getDb()
    .update(g)
    .set({ status: "voided", voidReason: input.reason, voidedAt: now, voidedBy: actor.userId, voidedByName: actor.name })
    .where(scoped(g.organizationId, actor.organizationId, eq(g.id, id), eq(g.status, "valid")))
    .returning();
  if (hecho) {
    avisar(actor.organizationId);
    return { gasto: filaGasto(hecho) };
  }
  const [existe] = await getDb().select({ status: g.status }).from(g).where(scoped(g.organizationId, actor.organizationId, eq(g.id, id)));
  if (!existe) throw new CatalogoError(404, "not_found", "Ese gasto no existe");
  throw new CatalogoError(409, "already_voided", "Ese gasto ya estaba anulado");
}

/**
 * Cerrar la caja. `ciega` = Recepción: cuenta sin ver cuánto debería haber,
 * no se le pide motivo y la respuesta no trae la diferencia.
 */
export async function cerrarCaja(actor: ActorFinanzas, input: z.infer<typeof cierreInput>, ciega: boolean, now = new Date()) {
  const c = schema.barberCashClose;
  const fila = await getDb().transaction(async (tx) => {
    // Un cierre a la vez por negocio.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"barberia:caja:" + actor.organizationId}, 0))`);
    const [repetido] = await tx.select().from(c).where(scoped(c.organizationId, actor.organizationId, eq(c.operationKey, input.operationKey)));
    if (repetido) return repetido;
    const inicio = await inicioCaja(tx, actor.organizationId, now);
    if (+inicio.openedAt !== Date.parse(input.openedAt))
      throw new CatalogoError(409, "cash_changed", "Otra persona cerró la caja mientras tanto. Revisá los números y volvé a intentar.");
    if (+now <= +inicio.openedAt) throw new CatalogoError(409, "cash_changed", "La caja se acaba de cerrar. Esperá un momento.");
    const mov = await movimientosCaja(tx, actor.organizationId, inicio.openedAt, now);
    const expected = deberiaHaber(inicio.opening, mov.cashIn, mov.cashOut);
    const dif = diferenciaCaja(input.counted, expected);
    if (!ciega && dif.tipo !== "justo" && !input.reason)
      throw new CatalogoError(422, "reason_required", `Debería haber Gs. ${new Intl.NumberFormat("es-PY").format(BigInt(expected))}. Si hay diferencia, escribí qué pasó.`);
    const [nuevo] = await tx
      .insert(c)
      .values({
        id: newId("cashClose"),
        organizationId: actor.organizationId,
        openedAt: inicio.openedAt,
        closedAt: now,
        openingAmount: inicio.opening,
        ...mov,
        expected,
        counted: input.counted,
        difference: (BigInt(input.counted) - BigInt(expected)).toString(),
        reason: input.reason,
        withdrawn: input.withdrawn,
        remaining: (BigInt(input.counted) - BigInt(input.withdrawn)).toString(),
        blind: ciega,
        closedBy: actor.userId,
        closedByName: actor.name,
        closedByRole: actor.role,
        operationKey: input.operationKey,
      })
      .returning();
    return nuevo!;
  });
  avisar(actor.organizationId);
  if (ciega) return { cierre: { id: fila.id, closedAt: fila.closedAt, remaining: fila.remaining } };
  return {
    cierre: {
      id: fila.id,
      openedAt: fila.openedAt,
      closedAt: fila.closedAt,
      expected: fila.expected,
      counted: fila.counted,
      difference: fila.difference,
      reason: fila.reason,
      withdrawn: fila.withdrawn,
      remaining: fila.remaining,
    },
  };
}
