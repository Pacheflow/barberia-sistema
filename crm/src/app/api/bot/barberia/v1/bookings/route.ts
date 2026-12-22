import {agenteHandler} from "@/server/barberia/agente-http";
export const dynamic="force-dynamic";
export const GET=agenteHandler("bookings");
export const POST=agenteHandler("create");