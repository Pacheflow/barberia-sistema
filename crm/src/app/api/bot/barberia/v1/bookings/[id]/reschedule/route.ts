import {agenteHandler} from "@/server/barberia/agente-http";
export const dynamic="force-dynamic";
export async function POST(req:Request,c:{params:Promise<{id:string}>}){return agenteHandler("reschedule",(await c.params).id)(req);}