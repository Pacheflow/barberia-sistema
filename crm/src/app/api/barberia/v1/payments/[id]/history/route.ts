import {gestionHandler} from "@/server/barberia/gestion-http";
export const dynamic="force-dynamic";
export async function GET(req:Request,context:{params:Promise<{id:string}>}){return gestionHandler("payment-history",(await context.params).id)(req);}