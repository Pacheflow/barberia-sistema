import { exigirCapacidad } from "@/server/auth/paginas";
import { LabClient } from "@/components/lab/lab-client";

export const dynamic = "force-dynamic";

export default async function LabPage() {
  // Parte 3 — lo que el rol no puede usar no existe (404).
  await exigirCapacidad("config.ia");
  return <LabClient />;
}
