import {agenteHandler} from "@/server/barberia/agente-http";
export const dynamic="force-dynamic";
export async function GET(req:Request,c:{params:Promise<{id:string}>}){return agenteHandler("booking",(await c.params).id)(req);}