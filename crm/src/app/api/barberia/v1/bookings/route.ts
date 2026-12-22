import { reservasHandler } from "@/server/barberia/reservas-http";
export const dynamic="force-dynamic";
export const GET=reservasHandler("bookings");
export const POST=reservasHandler("bookings");
