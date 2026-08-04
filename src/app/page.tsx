import { SocketHealth } from "@/components/socket-health";
import { prisma } from "@/lib/prisma";

// Временная страница этапа 0: подтверждает, что оба канала живы —
// база через серверный компонент и WebSocket через клиентский.
// Заменится настоящей главной на этапе 6.

// Без этого Next пререндерит страницу на сборке и «проверка базы» покажет
// результат на момент билда, а не текущий.
export const dynamic = "force-dynamic";

async function checkDatabase() {
  try {
    const categories = await prisma.category.count();
    return { ok: true as const, categories };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export default async function Home() {
  const db = await checkDatabase();

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-3xl font-bold">QuizVK</h1>
        <p className="mt-1 opacity-70">
          Этап 0 — каркас. Проверка подключений.
        </p>
      </header>

      <div className="rounded-lg border border-black/10 p-4 dark:border-white/15">
        <div className="flex items-center gap-2">
          <span
            className={`size-2.5 rounded-full ${db.ok ? "bg-emerald-500" : "bg-red-500"}`}
            aria-hidden
          />
          <span className="font-medium">
            PostgreSQL (Neon) —{" "}
            {db.ok ? "подключение работает" : "подключение не удалось"}
          </span>
        </div>

        <p className="mt-3 text-sm tabular-nums opacity-80">
          {db.ok
            ? `Категорий в базе: ${db.categories}`
            : `Ошибка: ${db.message}`}
        </p>
      </div>

      <SocketHealth />
    </main>
  );
}
