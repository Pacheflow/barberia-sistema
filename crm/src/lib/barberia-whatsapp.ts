/** Capacidad opaca: no se acepta el rótulo ni texto como consentimiento. */
export function leerBotonBarberia(id: string | undefined) {
  if (!id) return null;
  const m = /^barberia:v1:(confirm|back):(bi_[a-zA-Z0-9_]+):([a-f0-9]{64})$/.exec(id);
  return m ? { action: m[1] as "confirm" | "back", intentId: m[2]!, token: m[3]! } : null;
}
export function botonesBarberia(intentId: string, token: string, summary: string, purpose?: string) {
  if (!/^bi_[a-zA-Z0-9_]+$/.test(intentId) || !/^[a-f0-9]{64}$/.test(token) || summary.length > 900) throw Error("Propuesta no representable");
  const [si, no] = purpose === "cancel" ? ["Sí, cancelar", "No, dejarlo"] : ["Confirmar", "Cambiar"];
  return { type: "button", body: { text: summary }, action: { buttons: [
    { type: "reply", reply: { id: `barberia:v1:confirm:${intentId}:${token}`, title: si } },
    { type: "reply", reply: { id: `barberia:v1:back:${intentId}:${token}`, title: no } },
  ] } };
}
export function origenReserva(b: { entryKind?: string | null; creationChannel?: string | null; source?: string | null }) {
  if (b.entryKind === "walk_in") return "Sin turno";
  if (b.creationChannel === "whatsapp_ai") return "WhatsApp · IA";
  if (b.creationChannel === "whatsapp_human") return "WhatsApp · Atención humana";
  if (b.creationChannel === "web") return "Página de reservas";
  if (b.creationChannel === "panel_manual") return "Panel manual";
  return "Legado";
}

// ---------- Parte 5: el menú de WhatsApp del plan Medio ----------
//
// Dos mensajes de sesión, sin plantilla: el primero con el botón que abre la
// página de reservas (cta_url) y el segundo con «Mis reservas» y «Hablar con
// alguien». Meta corta los rótulos de botón en 20 caracteres y el cuerpo en
// 1024: se arma aquí, no lo escribe el modelo.

export type AccionMenu = "mis_reservas" | "persona";

export const ROTULO_MENU: Record<AccionMenu, string> = {
  mis_reservas: "Mis reservas",
  persona: "Hablar con alguien",
};
export const ROTULO_RESERVAR = "Hacer una reserva";
export const ROTULO_VER_TURNO = "Ver mi turno";

export function leerBotonMenu(id: string | undefined): AccionMenu | null {
  const m = /^barberia:menu:(mis_reservas|persona)$/.exec(id ?? "");
  return m ? (m[1] as AccionMenu) : null;
}

const recortar = (texto: string, max: number) => (texto.length > max ? texto.slice(0, max - 1) + "…" : texto);

/** Un mensaje con un solo botón que abre `url`. */
export function botonEnlace(cuerpo: string, rotulo: string, url: string) {
  if (!/^https?:\/\//.test(url) || rotulo.length > 20) throw Error("Enlace no representable");
  return {
    type: "cta_url",
    body: { text: recortar(cuerpo, 1024) },
    action: { name: "cta_url", parameters: { display_text: rotulo, url } },
  };
}

export function mensajeReservar(negocio: string, url: string) {
  const cuerpo = `¡Hola! Te escribe el asistente de ${negocio}. Para reservar tu turno tocá el botón: elegís el servicio, el profesional y el horario en un minuto.`;
  return { interactive: botonEnlace(cuerpo, ROTULO_RESERVAR, url), texto: `${cuerpo}\n[${ROTULO_RESERVAR}]` };
}

export function mensajeOpciones() {
  const cuerpo = "¿Necesitás otra cosa?";
  return {
    interactive: {
      type: "button",
      body: { text: cuerpo },
      action: {
        buttons: (Object.keys(ROTULO_MENU) as AccionMenu[]).map(a => ({ type: "reply", reply: { id: `barberia:menu:${a}`, title: ROTULO_MENU[a] } })),
      },
    },
    texto: `${cuerpo}\n[${ROTULO_MENU.mis_reservas}] [${ROTULO_MENU.persona}]`,
  };
}

export type TurnoMenu = { servicio: string; profesional: string | null; inicio: Date; url: string };

const fechaTurno = (d: Date, zona: string) =>
  new Intl.DateTimeFormat("es-PY", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

const lineaTurno = (t: TurnoMenu, zona: string) => `${t.servicio}${t.profesional ? ` con ${t.profesional}` : ""}, ${fechaTurno(t.inicio, zona)}`;

/**
 * El aviso por WhatsApp después de reservar desde la página (llegando desde
 * el chat), con el botón a la página del turno para cambiarlo o cancelarlo.
 */
export function mensajeTurnoReservado(t: Omit<TurnoMenu, "url">, zona: string, url: string) {
  const fecha = fechaTurno(t.inicio, zona);
  const cuerpo = [
    "✅ Tu turno quedó reservado",
    `✂️ ${t.servicio}${t.profesional ? ` con ${t.profesional}` : ""}`,
    `📅 ${fecha.charAt(0).toUpperCase()}${fecha.slice(1)}`,
    "Podés cambiarlo o cancelarlo hasta 2 horas antes.",
  ].join("\n");
  return { interactive: botonEnlace(cuerpo, ROTULO_VER_TURNO, url), texto: `${cuerpo}\n[${ROTULO_VER_TURNO}]` };
}

/**
 * La respuesta a «Mis reservas». Un turno: botón directo a su página. Varios:
 * texto con un enlace por turno (un mensaje interactivo lleva un solo enlace).
 * Ninguno: botón para reservar.
 */
export function mensajeMisReservas(turnos: TurnoMenu[], zona: string, urlReservar: string):
  | { tipo: "interactivo"; interactive: ReturnType<typeof botonEnlace>; texto: string }
  | { tipo: "texto"; texto: string } {
  if (turnos.length === 0) {
    const cuerpo = "No tenés turnos reservados. ¿Querés reservar uno?";
    return { tipo: "interactivo", interactive: botonEnlace(cuerpo, ROTULO_RESERVAR, urlReservar), texto: `${cuerpo}\n[${ROTULO_RESERVAR}]` };
  }
  if (turnos.length === 1) {
    const t = turnos[0]!;
    const cuerpo = `Tu próximo turno: ${lineaTurno(t, zona)}.\nDesde su página podés cambiarlo o cancelarlo hasta 2 horas antes.`;
    return { tipo: "interactivo", interactive: botonEnlace(cuerpo, ROTULO_VER_TURNO, t.url), texto: `${cuerpo}\n[${ROTULO_VER_TURNO}]` };
  }
  const lista = turnos.map(t => `• ${lineaTurno(t, zona)}\n${t.url}`).join("\n\n");
  return { tipo: "texto", texto: `Tus próximos turnos:\n\n${lista}\n\nDesde cada enlace podés cambiarlo o cancelarlo hasta 2 horas antes.` };
}
