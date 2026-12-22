"use client";

import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth/client";

export function SalirBoton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => void signOut().then(() => router.push("/login"))}
      className="min-h-11 rounded-md text-[14px] font-medium text-text-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Salir y entrar con otra cuenta
    </button>
  );
}
