import Link from "next/link";
import { AppBar } from "@/components/app-bar";
import { JoinByCode } from "@/components/game/join-by-code";
import { SocketHealth } from "@/components/socket-health";
import { Card } from "@/components/ui/card";
import { getCurrentUser, dashboardPathFor } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";

// Проверка базы должна показывать текущее состояние, а не результат на момент сборки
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
  const [db, user] = await Promise.all([checkDatabase(), getCurrentUser()]);

  return (
    <div className="flex min-h-dvh flex-col">
      <AppBar />

      <main className="mx-auto w-full max-w-2xl flex-1 p-6 py-12">
        <h1 className="text-4xl">Квизы, в которые играют вместе</h1>
        <p className="text-muted-foreground mt-3 text-lg">
          Соберите вопросы, запустите комнату и покажите результаты на экране.
          Участники подключаются с телефона по коду.
        </p>

        <div className="mt-8">
          <JoinByCode />
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          {user ? (
            <Link
              href={dashboardPathFor(user.role)}
              className="bg-accent text-on-accent rounded-[--radius-field] px-8 py-4 text-lg font-semibold"
            >
              В личный кабинет
            </Link>
          ) : (
            <Link
              href="/register"
              className="bg-accent text-on-accent rounded-[--radius-field] px-8 py-4 text-lg font-semibold"
            >
              Начать
            </Link>
          )}
          <Link
            href="/design/"
            className="border-primary text-primary rounded-[--radius-field] border-2 px-8 py-4 text-lg font-semibold"
          >
            Прототипы интерфейса
          </Link>
        </div>

        {/* Служебный блок этапа 0. Уедет вместе с настоящей главной на этапе 6. */}
        <div className="mt-12 flex flex-col gap-4">
          <p className="text-muted-foreground text-sm font-semibold">
            Состояние сервисов
          </p>

          <Card>
            <div className="flex items-center gap-2">
              <span
                className={`size-2.5 rounded-full ${db.ok ? "bg-success" : "bg-destructive"}`}
                aria-hidden
              />
              <span className="font-semibold">
                PostgreSQL (Neon) —{" "}
                {db.ok ? "подключение работает" : "подключение не удалось"}
              </span>
            </div>
            <p className="tabular text-muted-foreground mt-3 text-sm">
              {db.ok
                ? `Категорий в базе: ${db.categories}`
                : `Ошибка: ${db.message}`}
            </p>
          </Card>

          <SocketHealth />
        </div>
      </main>
    </div>
  );
}
