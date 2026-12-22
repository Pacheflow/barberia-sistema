import {catalogoEnabled} from "@/server/barberia/http";
import {notFound,redirect} from "next/navigation";
import {getSessionOrNull} from "@/lib/auth/session";
import {puede} from "@/lib/auth/permisos";
import { ContactsClient } from "@/components/contacts/contacts-client";

export const dynamic = "force-dynamic";

/**
 * Parte 3 — Dueño, administración y recepción ven todos los clientes. Un
 * profesional, «Mis clientes»: solo los que atendió, sin importar ni editar.
 */
export default async function ContactsPage() {
  const session=await getSessionOrNull();
  if(!session)redirect("/login");
  if(!puede(session.role,"agenda.operar"))notFound();
  const todos=puede(session.role,"clientes.todos");
  return <ContactsClient barberia={catalogoEnabled()} titulo={todos?"Contactos":"Mis clientes"} permisos={{todos,importar:puede(session.role,"clientes.importar"),whatsapp:puede(session.role,"whatsapp")}} />;
}
