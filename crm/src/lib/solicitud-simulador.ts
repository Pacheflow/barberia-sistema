/** Solicitud acotada: un evento incierto conserva su clave en el componente. */
export async function solicitudSimulador<T = unknown>(url: string, init?: RequestInit, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const data = await response.json() as T;
    return { response, data };
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(init?.method === "POST"
        ? "La solicitud no respondió a tiempo. No se puede confirmar su resultado; reintenta el mismo evento."
        : "La consulta no respondió a tiempo. Actualiza la conversación antes de repetir una operación.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
