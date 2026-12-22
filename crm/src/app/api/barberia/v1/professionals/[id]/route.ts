import { catalogHandler } from "@/server/barberia/http";
export const dynamic = "force-dynamic";
export async function PATCH(req: Request, context: {params: Promise<{id: string}>}) {
  return catalogHandler("professional", "edit", (await context.params).id)(req);
}
