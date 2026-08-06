import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
import { formatSeconds, withPlural } from "@/lib/plural";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Мои игры — QuizVK" };
export const dynamic = "force-dynamic";

export default async function ParticipantPage() {
  const user = await requireRole("PARTICIPANT");

  const participations = await prisma.participant.findMany({
    where: { userId: user.userId },
    orderBy: { joinedAt: "desc" },
    include: {
      session: {
        include: {
          quiz: { select: { title: true } },
          _count: { select: { participants: true } },
          // Нужны баллы всех, чтобы посчитать место: лидерборд живёт
          // в памяти процесса и после игры доступен только так
          participants: { select: { id: true, score: true } },
        },
      },
      answers: { select: { isCorrect: true, responseTimeMs: true } },
    },
  });

  const rows = participations.map((participation) => {
    const better = participation.session.participants.filter(
      (other) => other.score > participation.score,
    ).length;

    const correct = participation.answers.filter(
      (answer) => answer.isCorrect,
    ).length;
    const avgMs =
      participation.answers.length === 0
        ? null
        : Math.round(
            participation.answers.reduce(
              (sum, answer) => sum + answer.responseTimeMs,
              0,
            ) / participation.answers.length,
          );

    return {
      id: participation.id,
      title: participation.session.quiz.title,
      date: participation.session.startedAt ?? participation.joinedAt,
      total: participation.session._count.participants,
      place: better + 1,
      score: participation.score,
      correct,
      answered: participation.answers.length,
      avgMs,
      finished: participation.session.status === "FINISHED",
    };
  });

  const played = rows.filter((row) => row.finished);
  const bestPlace =
    played.length === 0 ? null : Math.min(...played.map((r) => r.place));
  const totalAnswered = rows.reduce((sum, row) => sum + row.answered, 0);
  const totalCorrect = rows.reduce((sum, row) => sum + row.correct, 0);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-6 py-10">
      <h1 className="mb-6 text-3xl">Мои игры</h1>

      <div className="mb-8 grid gap-6 sm:grid-cols-3">
        <Card>
          <p className="text-muted-foreground text-sm">Сыграно игр</p>
          <p className="tabular font-display text-3xl">{played.length}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Лучшее место</p>
          <p className="tabular font-display text-3xl">{bestPlace ?? "—"}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Точность</p>
          <p className="tabular font-display text-3xl">
            {totalAnswered === 0
              ? "—"
              : `${Math.round((totalCorrect / totalAnswered) * 100)}%`}
          </p>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">Вы ещё не участвовали в играх</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Введите код комнаты на главной, чтобы присоединиться.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <div
              key={row.id}
              className="border-border bg-surface flex flex-wrap items-center gap-4 rounded-[--radius-field] border p-4"
            >
              <span className="font-display tabular w-10 text-center text-lg">
                {row.finished ? row.place : "—"}
              </span>

              <div className="min-w-0 flex-1">
                <p className="font-semibold">{row.title}</p>
                <p className="text-muted-foreground text-sm">
                  {row.date.toLocaleDateString("ru-RU", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  {" · "}
                  <span className="tabular">
                    {withPlural(
                      row.total,
                      "участник",
                      "участника",
                      "участников",
                    )}
                  </span>
                  {!row.finished && " · игра не завершена"}
                </p>
              </div>

              <span className="tabular text-muted-foreground hidden text-sm sm:block">
                {row.correct} из {row.answered} верно
              </span>
              <span className="tabular text-muted-foreground hidden text-sm sm:block">
                {formatSeconds(row.avgMs)}
              </span>
              <span className="tabular font-bold">{row.score}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
