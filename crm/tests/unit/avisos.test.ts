import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _reiniciarAvisos, avisar, cerrarAviso, leerAvisos, pausarAviso, reanudarAviso } from "@/lib/avisos";
import { avisoDeOperacion } from "@/lib/avisos-agenda";

const visibles = () => leerAvisos().filter((a) => !a.saliendo).map((a) => a.texto);

describe("Avisos flotantes", () => {
  beforeEach(() => { vi.useFakeTimers(); _reiniciarAvisos(); });
  afterEach(() => { _reiniciarAvisos(); vi.useRealTimers(); });

  it("se cierra solo: éxito a los 4 s, con fundido de salida", () => {
    avisar("Marca guardada");
    vi.advanceTimersByTime(3999);
    expect(visibles()).toEqual(["Marca guardada"]);
    vi.advanceTimersByTime(1);
    expect(visibles()).toEqual([]);
    expect(leerAvisos()).toHaveLength(1); // saliendo
    vi.advanceTimersByTime(200);
    expect(leerAvisos()).toHaveLength(0);
  });

  it("el error dura más (7 s)", () => {
    avisar.error("No se pudo");
    vi.advanceTimersByTime(6000);
    expect(visibles()).toEqual(["No se pudo"]);
    vi.advanceTimersByTime(1000);
    expect(visibles()).toEqual([]);
  });

  it("como máximo 3: el más viejo se va", () => {
    ["a", "b", "c", "d"].forEach((t) => avisar(t));
    expect(visibles()).toEqual(["b", "c", "d"]);
  });

  it("el mismo texto repetido no se apila, se renueva", () => {
    avisar("Gasto guardado");
    vi.advanceTimersByTime(3000);
    avisar("Gasto guardado");
    expect(visibles()).toEqual(["Gasto guardado"]);
    vi.advanceTimersByTime(3000);
    expect(visibles()).toEqual(["Gasto guardado"]);
  });

  it("con el mouse encima no se va; al salir vuelve a contar", () => {
    const id = avisar("Horario guardado");
    pausarAviso(id);
    vi.advanceTimersByTime(10000);
    expect(visibles()).toEqual(["Horario guardado"]);
    reanudarAviso(id);
    vi.advanceTimersByTime(4000);
    expect(visibles()).toEqual([]);
  });

  it("se puede cerrar a mano", () => {
    const id = avisar("x");
    cerrarAviso(id);
    expect(visibles()).toEqual([]);
  });
});

describe("Avisos de la agenda", () => {
  it.each([
    ["/bookings", "Reserva confirmada"],
    ["/bookings/bk_1/reschedule", "Cambio de horario guardado"],
    ["/bookings/bk_1/cancel", "Cancelación registrada"],
    ["/bookings/bk_1/payment", "Cobro registrado"],
    ["/payments/pay_1/void", "Cobro anulado"],
    ["/payments/pay_1", "Cobro corregido"],
    ["/blocks/blk_1/remove", "Bloqueo quitado"],
    ["/walk-ins", "Atención sin turno registrada"],
    ["/algo-nuevo", "Listo, quedó guardado."],
  ])("%s → %s", (ruta, texto) => {
    expect(avisoDeOperacion(ruta)).toBe(texto);
  });
});
