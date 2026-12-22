import { horariosHandler } from "@/server/barberia/horarios-http";
export const dynamic = "force-dynamic";
export const GET = horariosHandler("availability");
import { reservasHandler } from "@/server/barberia/reservas-http"; export const POST=reservasHandler("availability");
