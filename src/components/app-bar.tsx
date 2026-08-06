import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/current-user";
import { LogoutButton } from "./logout-button";

export async function AppBar() {
  const user = await getCurrentUser();

  return (
    <header className="border-border bg-surface flex items-center justify-between border-b px-6 py-4">
      <Link
        href="/"
        className="font-display text-primary inline-flex min-h-11 items-center text-xl"
      >
        QuizVK
      </Link>

      {user ? (
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden text-sm sm:inline">
            {user.name}
          </span>
          <span className="border-border bg-surface-raised text-muted-foreground rounded-full border px-3 py-1 text-sm font-semibold">
            {user.role === "ORGANIZER" ? "Организатор" : "Участник"}
          </span>
          <LogoutButton />
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="text-muted-foreground inline-flex min-h-11 items-center px-3 py-2 text-sm font-semibold"
          >
            Войти
          </Link>
          <Link
            href="/register"
            className="bg-primary text-on-primary inline-flex min-h-11 items-center rounded-[--radius-field] px-4 py-2 text-sm font-semibold"
          >
            Регистрация
          </Link>
        </div>
      )}
    </header>
  );
}
