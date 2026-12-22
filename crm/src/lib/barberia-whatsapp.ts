/** Capacidad opaca: no se acepta el rótulo ni texto como consentimiento. */
export function leerBotonBarberia(id: string | undefined) {
  if (!id) return null;
  const m = /^barberia:v1:(confirm|back):(bi_[a-zA-Z0-9_]+):([a-f0-9]{64})$/.exec(id);
  return m ? { action: m[1] as "confirm" | "back", intentId: m[2]!, token: m[3]! } : null;
}
export function botonesBarberia(intentId: string, token: string, summary: string) {
  if (!/^bi_[a-zA-Z0-9_]+$/.test(intentId) || !/^[a-f0-9]{64}$/.test(token) || summary.length > 900) throw Error("Propuesta no representable");
  return { type: "button", body: { text: summary + "\nRevisá la propuesta; todavía no está confirmada." }, action: { buttons: [
    { type: "reply", reply: { id: `barberia:v1:confirm:${intentId}:${token}`, title: "Confirmar" } },
    { type: "reply", reply: { id: `barberia:v1:back:${intentId}:${token}`, title: "Volver" } },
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
