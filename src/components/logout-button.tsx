"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <button
      onClick={logout}
      disabled={pending}
      className="text-muted-foreground hover:bg-foreground/5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200 disabled:opacity-50"
    >
      {pending ? "Выходим…" : "Выйти"}
    </button>
  );
}
