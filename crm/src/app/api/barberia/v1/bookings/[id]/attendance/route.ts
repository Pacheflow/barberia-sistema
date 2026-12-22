import { reservasHandler } from "@/server/barberia/reservas-http";
export const dynamic="force-dynamic";
export async function POST(req:Request,ctx:{params:Promise<{id:string}>}){return reservasHandler("attendance",(await ctx.params).id)(req);}
