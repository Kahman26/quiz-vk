import Link from "next/link";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
import { withPlural } from "@/lib/plural";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "История игр — QuizVK" };
export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  LOBBY: "не начата",
  QUESTION: "идёт",
  REVEAL: "идёт",
  LEADERBOARD: "идёт",
  FINISHED: "завершена",
};

export default async function HistoryPage() {
  const user = await requireRole("ORGANIZER");

  const sessions = await prisma.gameSession.findMany({
    where: { hostId: user.userId },
    orderBy: { createdAt: "desc" },
    include: {
      quiz: { select: { title: true } },
      _count: { select: { participants: true } },
    },
  });

  const finished = sessions.filter((session) => session.status === "FINISHED");

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-6 py-10">
      <div className="mb-6">
        <h1 className="text-3xl">История игр</h1>
        <p className="text-muted-foreground mt-1">
          Проведено: <span className="tabular">{finished.length}</span> из{" "}
          <span className="tabular">{sessions.length}</span> запущенных
        </p>
      </div>

      {sessions.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">Игр пока не было</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Запустите квиз из конструктора — игра появится здесь сразу после
            старта.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {sessions.map((session) => {
            const isFinished = session.status === "FINISHED";

            return (
              <div
                key={session.id}
                className="border-border bg-surface flex flex-wrap items-center gap-4 rounded-[--radius-field] border p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{session.quiz.title}</p>
                  <p className="text-muted-foreground text-sm">
                    {(session.startedAt ?? session.createdAt).toLocaleString(
                      "ru-RU",
                      {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      },
                    )}
                    {" · код "}
                    <span className="tabular">{session.code}</span>
                  </p>
                </div>

                <span className="tabular text-muted-foreground text-sm">
                  {withPlural(
                    session._count.participants,
                    "участник",
                    "участника",
                    "участников",
                  )}
                </span>

                <span
                  className={
                    isFinished
                      ? "bg-success/12 text-success rounded-full px-3 py-1 text-sm font-semibold"
                      : "border-border text-muted-foreground rounded-full border px-3 py-1 text-sm font-semibold"
                  }
                >
                  {STATUS_LABELS[session.status] ?? session.status}
                </span>

                {/* Отчёт открывается и по незавершённой игре: организатор может
                    захотеть посмотреть цифры прямо во время партии */}
                <Link
                  href={`/organizer/session/${session.id}`}
                  className="text-primary text-sm font-semibold"
                >
                  Отчёт
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
