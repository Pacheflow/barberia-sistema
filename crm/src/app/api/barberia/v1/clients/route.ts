import { reservasHandler } from "@/server/barberia/reservas-http";
export const dynamic="force-dynamic";
export const GET=reservasHandler("clients");
export const POST=reservasHandler("clients");
