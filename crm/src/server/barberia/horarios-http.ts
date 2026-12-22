import { apiError, withAuth } from "@/lib/api";
import { puede } from "@/lib/auth/permisos";
import { contextoAlcance, recortarHorarios } from "./alcance-http";
import { ZodError } from "zod";
import { disponibilidadQuery, excepcionInput, horarioInput, retirarInput } from "@/lib/barberia-horarios";
import { CatalogoError } from "./catalogo";
import { catalogoEnabled } from "./http";
import { consultarDisponibilidad, guardarExcepcion, guardarHorario, leerHorarios } from "./horarios";
export function horariosHandler(kind:"schedules"|"exceptions"|"availability") {
  return async(req:Request):Promise<Response>=>{
    if(!catalogoEnabled()) return new Response(null,{status:404});
    return withAuth(async(session)=>{
      // Parte 3 — leer horarios: todo el equipo (la agenda los necesita); cambiarlos: quien configura.
      if(!puede(session.role, req.method==="GET"?"agenda.operar":"config")) return apiError(403,"forbidden","Solo el dueño o la administración puede cambiar horarios");
      const origin=req.headers.get("origin");
      if(req.method!=="GET" && origin && origin!==new URL(process.env.APP_BASE_URL||req.url).origin) return apiError(403,"forbidden","Origen de solicitud no permitido");
      try {
        if(kind==="availability") {const url=new URL(req.url);return Response.json(await consultarDisponibilidad(session.organizationId,disponibilidadQuery.parse(Object.fromEntries(url.searchParams))));}
        if(req.method==="GET") return Response.json(recortarHorarios(await leerHorarios(session.organizationId),await contextoAlcance(session)));
        let json:unknown;try{json=await req.json();}catch{return apiError(422,"invalid_body","Envía JSON válido");}
        const result=kind==="schedules" ? await guardarHorario(session.organizationId,horarioInput.parse(json)) : await guardarExcepcion(session.organizationId,req.method==="DELETE" ? retirarInput.parse(json):excepcionInput.parse(json),req.method==="DELETE");
        return Response.json(result);
      } catch(e) {
        if(e instanceof ZodError) return apiError(422,"invalid_body",e.issues.map(i=>i.message).join("; "));
        if(e instanceof CatalogoError) return apiError(e.status,e.code,e.message);
        // Nunca convertir un fallo de consulta en una lista vacía de disponibilidad.
        throw e;
      }
    })();
  };
}
