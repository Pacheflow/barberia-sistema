import { finanzasHandler } from "@/server/barberia/finanzas-http";
export const dynamic = "force-dynamic";
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  return finanzasHandler("anular", (await context.params).id)(req);
}
