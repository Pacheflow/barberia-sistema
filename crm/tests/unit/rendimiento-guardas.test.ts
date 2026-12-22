import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Parte 2 — Guardas de rendimiento. Cada una corresponde a una causa medida
 * (con 3000 clientes, 1500 chats y 30 000 mensajes en la base de QA):
 * si vuelve, la navegación vuelve a tardar segundos.
 */
const raiz = path.resolve(import.meta.dirname, "../..");
const leer = (rel: string) => readFileSync(path.join(raiz, rel), "utf8");

describe("SSE: una conexión por pestaña", () => {
  const src = leer("src/components/use-events.ts");

  it("hay un solo `new EventSource` y vive fuera del hook (compartido)", () => {
    expect(src.match(/new EventSource\(/g)).toHaveLength(1);
    const hook = src.slice(src.indexOf("export function useEvents"));
    expect(hook).not.toContain("new EventSource");
    expect(hook).toContain("canal ??= abrirCanal()");
  });

  it("no se cierra al instante cuando se va el último suscriptor (cambio de pantalla)", () => {
    expect(src).toMatch(/GRACIA_CIERRE_MS = \d/);
  });
});

describe("Bandeja y menú", () => {
  it("el menú no baja la lista entera para contar no leídos", () => {
    const nav = leer("src/components/app-nav.tsx");
    expect(nav).not.toMatch(/fetch\("\/api\/conversations"\)/);
    expect(nav).toContain("/api/conversations/unread");
  });

  it("la Bandeja relee la lista de a una (sin ráfagas en paralelo)", () => {
    const inbox = leer("src/components/inbox/inbox-client.tsx");
    expect(inbox.match(/fetch\("\/api\/conversations"\)/g)).toHaveLength(1);
    expect(inbox).toContain("listaEnCurso.current");
    expect(inbox).toContain("listaOtraVez.current");
  });
});

describe("Layouts", () => {
  it("la sesión, la marca y la apariencia se memorizan por petición", () => {
    expect(leer("src/lib/auth/session.ts")).toMatch(/export const requireSession = cache\(/);
    expect(leer("src/lib/auth/session.ts")).toMatch(/export const sesionDeAuth = cache\(/);
    expect(leer("src/server/branding.ts")).toMatch(/export const getBrandingContext = cache\(/);
    expect(leer("src/server/apariencia.ts")).toMatch(/export const aparienciaDelNegocio = cache\(/);
  });

  it("el layout de la app no vuelve a leer la sesión de Better Auth por su cuenta", () => {
    const layout = leer("src/app/(app)/layout.tsx");
    expect(layout).not.toContain("getAuth().api.getSession");
    expect(layout).toContain("Promise.all");
  });

  it("Inicio vive dentro de (app): el marco no se desmonta al entrar o salir", () => {
    expect(existsSync(path.join(raiz, "src/app/(app)/page.tsx"))).toBe(true);
    expect(existsSync(path.join(raiz, "src/app/page.tsx"))).toBe(false);
    expect(leer("src/app/(app)/page.tsx")).not.toContain('import("./(app)/layout")');
  });
});

describe("Agenda", () => {
  it("los paneles se cargan aparte (next/dynamic), no con la agenda", () => {
    const agenda = leer("src/components/bookings/agenda-barberia-client.tsx");
    expect(agenda).not.toMatch(/^import \{[^}]*\} from "\.\/gestion-atencion";/m);
    expect(agenda).not.toMatch(/^import \{[^}]*\} from "\.\/nueva-reserva";/m);
    expect(agenda).toContain('import dynamic from "next/dynamic"');
  });
});
