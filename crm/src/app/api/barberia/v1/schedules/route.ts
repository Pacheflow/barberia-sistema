import { horariosHandler } from "@/server/barberia/horarios-http";
export const dynamic = "force-dynamic";
export const GET = horariosHandler("schedules");
export const PUT = horariosHandler("schedules");
