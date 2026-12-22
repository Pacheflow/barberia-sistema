import { catalogHandler } from "@/server/barberia/http";
export const dynamic = "force-dynamic";
export const GET = catalogHandler("professional", "read");
export const POST = catalogHandler("professional", "create");
