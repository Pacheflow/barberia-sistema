import {gestionHandler} from "@/server/barberia/gestion-http";
export const dynamic="force-dynamic";
export async function PATCH(req:Request,context:{params:Promise<{id:string}>}){return gestionHandler("payment-edit",(await context.params).id)(req);}