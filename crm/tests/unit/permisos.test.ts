import { describe, expect, it } from "vitest";
import {
  alcanceDe,
  dentroDelAlcance,
  puede,
  puedeGestionarCuenta,
  rolDe,
  rolesAsignables,
  type Capacidad,
} from "@/lib/auth/permisos";

/**
 * Parte 3 — La tabla de permisos, tal como la pidió el dueño. Si alguien
 * cambia un permiso, este test lo hace explícito.
 */
const MATRIZ: Record<Capacidad, { owner: boolean; admin: boolean; recepcion: boolean; profesional: boolean }> = {
  "inicio.montos": { owner: true, admin: true, recepcion: false, profesional: false },
  "agenda.operar": { owner: true, admin: true, recepcion: true, profesional: true },
  "agenda.todas": { owner: true, admin: true, recepcion: true, profesional: false },
  "agenda.bloquear": { owner: true, admin: true, recepcion: true, profesional: false },
  "clientes.todos": { owner: true, admin: true, recepcion: true, profesional: false },
  "clientes.importar": { owner: true, admin: true, recepcion: true, profesional: false },
  whatsapp: { owner: true, admin: true, recepcion: true, profesional: false },
  "whatsapp.eliminar": { owner: true, admin: true, recepcion: false, profesional: false },
  "finanzas.ver": { owner: true, admin: true, recepcion: false, profesional: false },
  config: { owner: true, admin: true, recepcion: false, profesional: false },
  usuarios: { owner: true, admin: true, recepcion: false, profesional: false },
  estadisticas: { owner: true, admin: true, recepcion: false, profesional: false },
  plan: { owner: true, admin: false, recepcion: false, profesional: false },
  "negocio.borrar": { owner: true, admin: false, recepcion: false, profesional: false },
  "config.whatsapp": { owner: true, admin: true, recepcion: false, profesional: false },
  "config.ia": { owner: true, admin: true, recepcion: false, profesional: false },
};

describe("Parte 3 — matriz de permisos", () => {
  for (const [cap, fila] of Object.entries(MATRIZ) as [Capacidad, (typeof MATRIZ)[Capacidad]][]) {
    it(`${cap}`, () => {
      for (const [rol, esperado] of Object.entries(fila)) expect(puede(rol, cap), `${rol} → ${cap}`).toBe(esperado);
    });
  }

  it("«member» (el rol de antes) es Recepción", () => {
    expect(rolDe("member")).toBe("recepcion");
    for (const cap of Object.keys(MATRIZ) as Capacidad[]) expect(puede("member", cap)).toBe(MATRIZ[cap].recepcion);
  });

  it("un rol desconocido, vacío o de sistema no puede nada", () => {
    for (const rol of ["", null, undefined, "agent", "system", "superadmin", "OWNER"]) {
      expect(rolDe(rol)).toBeNull();
      for (const cap of Object.keys(MATRIZ) as Capacidad[]) expect(puede(rol, cap)).toBe(false);
    }
  });
});

describe("Parte 3 — alcance", () => {
  it("dueño, administración y recepción actúan sobre todo el negocio", () => {
    for (const role of ["owner", "admin", "recepcion"]) expect(alcanceDe({ role, professionalId: "pro_1" })).toEqual({ tipo: "negocio" });
  });

  it("un profesional, solo sobre su perfil; sin perfil, sobre nada", () => {
    const a = alcanceDe({ role: "profesional", professionalId: "pro_1" });
    expect(dentroDelAlcance(a, "pro_1")).toBe(true);
    expect(dentroDelAlcance(a, "pro_2")).toBe(false);
    expect(dentroDelAlcance(a, null)).toBe(false);
    const sinPerfil = alcanceDe({ role: "profesional", professionalId: null });
    expect(dentroDelAlcance(sinPerfil, null)).toBe(false);
    expect(dentroDelAlcance(sinPerfil, "pro_1")).toBe(false);
  });
});

describe("Parte 3 — quién gestiona qué cuenta", () => {
  it("el administrador gestiona recepción y profesionales, no al dueño ni a otros administradores", () => {
    expect(puedeGestionarCuenta("admin", "recepcion", "profesional")).toBe(true);
    expect(puedeGestionarCuenta("admin", "profesional")).toBe(true);
    expect(puedeGestionarCuenta("admin", "owner")).toBe(false);
    expect(puedeGestionarCuenta("admin", "admin")).toBe(false);
    expect(puedeGestionarCuenta("admin", "recepcion", "admin")).toBe(false);
    expect(puedeGestionarCuenta("admin", "recepcion", "owner")).toBe(false);
    expect(rolesAsignables("admin")).toEqual(["recepcion", "profesional"]);
  });

  it("el dueño gestiona a todos menos a otro dueño, y no nombra dueños", () => {
    expect(puedeGestionarCuenta("owner", "admin", "recepcion")).toBe(true);
    expect(puedeGestionarCuenta("owner", "recepcion", "admin")).toBe(true);
    expect(puedeGestionarCuenta("owner", "owner")).toBe(false);
    expect(puedeGestionarCuenta("owner", "recepcion", "owner")).toBe(false);
    expect(rolesAsignables("owner")).toEqual(["admin", "recepcion", "profesional"]);
  });

  it("recepción y profesionales no gestionan cuentas", () => {
    for (const actor of ["recepcion", "profesional", "member", "otro"]) {
      expect(puedeGestionarCuenta(actor, "recepcion")).toBe(false);
      expect(rolesAsignables(actor)).toEqual([]);
    }
  });
});
