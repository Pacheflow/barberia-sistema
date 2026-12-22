import { catalogHandler } from "@/server/barberia/http";
export const dynamic = "force-dynamic";
export const GET = catalogHandler("service", "read");
export const POST = catalogHandler("service", "create");
