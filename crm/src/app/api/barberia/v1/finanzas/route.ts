import { finanzasHandler } from "@/server/barberia/finanzas-http";
export const dynamic = "force-dynamic";
export const GET = finanzasHandler("resumen");
