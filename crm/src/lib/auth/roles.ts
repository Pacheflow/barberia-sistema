import { puede } from "./permisos";

/**
 * Quién puede CONFIGURAR la instancia: conectar el número, pegar la llave de
 * IA, escribir el agente, encenderlo. Desde la Parte 3 es un atajo de
 * `puede(role, "config")` (dueño y administrador); el resto de los permisos
 * vive en `src/lib/auth/permisos.ts`.
 *
 * Vive en `lib/` porque lo consultan los dos lados: el menú (cliente) y la
 * redirección de la raíz (servidor).
 */
export function canConfigure(role: string | null | undefined): boolean {
  return puede(role, "config");
}
