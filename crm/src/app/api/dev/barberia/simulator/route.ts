import {withAuth,apiError} from "@/lib/api";
import {canConfigure} from "@/lib/auth/roles";
import {simuladorHabilitado} from "@/server/barberia/agente";
import {simuladorInput,nuevaSimulacion,leerSimulacion,entradaSimulada} from "@/server/barberia/simulador";
import {CatalogoError} from "@/lib/barberia-error";
import {ZodError} from "zod";
export const dynamic="force-dynamic";
async function handler(req:Request){if(!simuladorHabilitado())return new Response(null,{status:404});return withAuth(async actor=>{if(!canConfigure(actor.role))return apiError(403,"forbidden","Solo administración de desarrollo");const origin=req.headers.get("origin");if(req.method!=="GET"&&origin!==new URL(process.env.APP_BASE_URL!).origin)return apiError(403,"forbidden","Origen no permitido");try{if(req.method==="GET"){const id=new URL(req.url).searchParams.get("conversationId");if(!id||id.length>100)return apiError(422,"invalid_query","Selecciona una conversación simulada");return Response.json(await leerSimulacion(actor.organizationId,id));}const input=simuladorInput.parse(await req.json());return Response.json(input.action==="new"?await nuevaSimulacion(actor.organizationId,input.client,input.operationKey):await entradaSimulada(actor.organizationId,input));}catch(e){if(e instanceof ZodError||e instanceof SyntaxError)return apiError(422,"invalid_body","Entrada de simulador inválida");if(e instanceof CatalogoError)return apiError(e.status,e.code,e.message);throw e;}})();}
export const GET=handler;export const POST=handler;