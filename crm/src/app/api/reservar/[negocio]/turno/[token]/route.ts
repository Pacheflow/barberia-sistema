import { reservasWebHandler } from "@/server/barberia/reservas-web-http";
export const dynamic = "force-dynamic";
export const GET = reservasWebHandler("turno");
