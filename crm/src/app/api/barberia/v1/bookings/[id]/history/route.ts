import { reservasHandler } from "@/server/barberia/reservas-http";
export const dynamic="force-dynamic";
export async function GET(req:Request,ctx:{params:Promise<{id:string}>}){return reservasHandler("history",(await ctx.params).id)(req);}
