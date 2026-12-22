import { afterEach, describe, expect, it, vi } from "vitest";
import { solicitudSimulador } from "@/lib/solicitud-simulador";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("transporte acotado del simulador", () => {
  it("corta una solicitud sin respuesta y conserva el cuerpo del evento", async () => {
    vi.useFakeTimers();
    const body = JSON.stringify({ action: "confirm", operationKey: "misma-clave-ficticia" });
    const fetchMock = vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(new Error("abort")));
    }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = expect(solicitudSimulador("/api/dev/barberia/simulator", { method: "POST", body }, 100)).rejects.toThrow("mismo evento");
    await vi.advanceTimersByTimeAsync(101);
    await pending;
    expect(fetchMock.mock.calls[0]![1].body).toBe(body);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("acota también un cuerpo de respuesta que no termina", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => ({
      json: () => new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new Error("abort")))),
    })));
    const pending = expect(solicitudSimulador("/api/dev/barberia/simulator", undefined, 100)).rejects.toThrow("La consulta no respondió");
    await vi.advanceTimersByTimeAsync(101); await pending;
  });
  it("no convierte un rechazo del backend en éxito ni reintenta", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { code: "invalid_confirmation" } }), { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await solicitudSimulador("/api/dev/barberia/simulator");
    expect(result.response.status).toBe(409);
    expect(result.data).toEqual({ error: { code: "invalid_confirmation" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("propaga un fallo de red sin revelar una confirmación inexistente", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("red no disponible"); }));
    await expect(solicitudSimulador("/api/dev/barberia/simulator")).rejects.toThrow("red no disponible");
  });
});
