import {gestionHandler} from "@/server/barberia/gestion-http";
export const dynamic="force-dynamic";
export async function POST(req:Request,context:{params:Promise<{id:string}>}){return gestionHandler("correct-outcome",(await context.params).id)(req);}