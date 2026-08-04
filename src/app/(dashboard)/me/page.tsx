import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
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
        },
      },
      _count: { select: { answers: true } },
    },
  });

  const best = participations.reduce<number | null>(
    (min, p) => (min === null ? p.score : Math.max(min, p.score)),
    null,
  );

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-6 py-10">
      <h1 className="mb-6 text-3xl">Мои игры</h1>

      <div className="mb-8 grid gap-6 sm:grid-cols-3">
        <Card>
          <p className="text-muted-foreground text-sm">Всего игр</p>
          <p className="tabular font-display text-3xl">
            {participations.length}
          </p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Лучший результат</p>
          <p className="tabular font-display text-3xl">{best ?? "—"}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Ответов дано</p>
          <p className="tabular font-display text-3xl">
            {participations.reduce((sum, p) => sum + p._count.answers, 0)}
          </p>
        </Card>
      </div>

      {participations.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">Вы ещё не участвовали в играх</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Введите код комнаты на главной, чтобы присоединиться.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {participations.map((p) => (
            <div
              key={p.id}
              className="border-border bg-surface flex items-center gap-4 rounded-[--radius-field] border p-4"
            >
              <div className="flex-1">
                <p className="font-semibold">{p.session.quiz.title}</p>
                <p className="text-muted-foreground text-sm">
                  {p.session.startedAt?.toLocaleDateString("ru-RU") ??
                    "не начата"}
                  {" · "}
                  <span className="tabular">
                    {p.session._count.participants} участников
                  </span>
                </p>
              </div>
              <span className="tabular font-bold">{p.score}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
