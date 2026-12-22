import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {eq,desc,sql} from "drizzle-orm";
import {getSessionOrNull} from "@/lib/auth/session";
import {alcanceDe,puede} from "@/lib/auth/permisos";
import {getDb,schema} from "@/lib/db";
import {scoped} from "@/lib/db/tenant";
import {catalogoEnabled} from "@/server/barberia/http";
import {ChevronLeft} from "lucide-react";
import {getBranding} from "@/server/branding";
import {vocabularioDe} from "@/lib/vocabulario";
import {diaDe,fechaLarga,guaranies,hora} from "@/lib/agenda-vista";
export const dynamic="force-dynamic";
export default async function AtencionesCliente({params}:{params:Promise<{id:string}>}){
 if(!catalogoEnabled())notFound();const actor=await getSessionOrNull();if(!actor)redirect("/login");if(!puede(actor.role,"agenda.operar"))notFound();const {id}=await params;
 // Parte 3 — un profesional solo abre clientes que atendió, y ve solo sus atenciones (nunca el historial ajeno).
 const alcance=alcanceDe(actor),soloPro=alcance.tipo==="profesional"?alcance.professionalId??"sin_perfil":null;
 const c=schema.contact,b=schema.booking,p=schema.servicePayment;const [client]=await getDb().select({name:c.name}).from(c).where(scoped(c.organizationId,actor.organizationId,eq(c.id,id)));if(!client)notFound();
 const rows=await getDb().select({id:b.id,start:b.scheduledAt,ended:b.actualEndedAt,service:b.serviceNameSnapshot,professional:b.professionalNameSnapshot,status:b.status,payment:p.status,amount:p.amount}).from(b).leftJoin(p,sql`${p.organizationId}=${b.organizationId} and ${p.bookingId}=${b.id}`).where(scoped(b.organizationId,actor.organizationId,eq(b.contactId,id),soloPro?eq(b.professionalId,soloPro):undefined,eq(b.agendaVersion,2),eq(b.kind,"session"),eq(b.isTest,false))).orderBy(desc(b.scheduledAt),desc(b.id)).limit(101);
 if(soloPro&&!rows.length)notFound();
 const v=vocabularioDe((await getBranding(actor.organizationId)).rubro);
 const estado={agendada:"Agendada",realizada:"Realizada",cancelada:"Cancelada",no_show:"Ausencia"} as const;
 const chip={agendada:"bg-info-tint text-info-text",realizada:"bg-secondary text-text-2",cancelada:"bg-danger-tint text-danger-text",no_show:"bg-secondary text-text-2"} as const;
 return <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-5 sm:p-6">
  <Link className="inline-flex min-h-11 items-center gap-1 rounded-md text-[14px] font-medium text-text-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/contacts"><ChevronLeft className="h-4 w-4" aria-hidden/>{v.clientes}</Link>
  <header><h1 className="titulo-pagina">{client.name}</h1><p className="mt-1 text-[15px] text-text-2">{rows.length===0?"Todavía sin atenciones":rows.length>100?"Las 100 atenciones más recientes":rows.length===1?"1 atención":`${rows.length} atenciones`}</p></header>
  {!rows.length?<div className="rounded-lg border border-dashed bg-background p-8 text-center"><p className="texto-nombre">Sin atenciones registradas</p><p className="mt-1 text-[14px] text-text-2">Cuando reserve o lo atiendan, el historial aparece acá.</p></div>
  :<ol className="divide-y rounded-lg border bg-background">{rows.slice(0,100).map(r=>{const cuando=(r.ended??r.start).toISOString();return <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
   <div className="min-w-0"><p className="texto-nombre truncate">{r.service??"Sin servicio"}</p><p className="text-[14px] text-text-2">{fechaLarga(diaDe(cuando))} · {hora(cuando)} · {r.professional}</p><p className="text-[13px] text-text-3">{r.payment==="valid"?`Cobrado ${guaranies(r.amount)}`:r.payment==="voided"?"Cobro anulado":r.status==="realizada"?"Sin cobro registrado":""}</p></div>
   <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12px] font-semibold ${chip[r.status as keyof typeof chip]??"bg-secondary text-text-2"}`}>{estado[r.status as keyof typeof estado]??r.status}</span></li>;})}</ol>}
 </div>;
}
