import { horariosHandler } from "@/server/barberia/horarios-http";
export const dynamic = "force-dynamic";
export const GET = horariosHandler("exceptions");
export const PUT = horariosHandler("exceptions");
export const DELETE = horariosHandler("exceptions");
