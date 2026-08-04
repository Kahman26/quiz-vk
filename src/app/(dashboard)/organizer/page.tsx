import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Мои квизы — QuizVK" };
export const dynamic = "force-dynamic";

export default async function OrganizerPage() {
  const user = await requireRole("ORGANIZER");

  const [quizzes, sessionsCount] = await Promise.all([
    prisma.quiz.findMany({
      where: { ownerId: user.userId, archivedAt: null },
      orderBy: { updatedAt: "desc" },
      include: {
        category: { select: { name: true } },
        _count: { select: { questions: true, sessions: true } },
      },
    }),
    prisma.gameSession.count({ where: { hostId: user.userId } }),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">Мои квизы</h1>
          <p className="text-muted-foreground mt-1">
            Игр проведено: <span className="tabular">{sessionsCount}</span>
          </p>
        </div>
      </div>

      {quizzes.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">Пока ни одного квиза</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Конструктор появится на этапе 4 — тогда здесь будет кнопка создания.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => {
            const ready = quiz._count.questions > 0;

            return (
              <Card key={quiz.id}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="border-border bg-surface-raised text-muted-foreground rounded-full border px-3 py-1 text-sm font-semibold">
                    {quiz.category?.name ?? "Без категории"}
                  </span>
                  <span className="tabular text-muted-foreground text-sm">
                    {quiz._count.questions} вопр.
                  </span>
                </div>

                <h2 className="text-lg">{quiz.title}</h2>
                <p className="text-muted-foreground mt-2 text-sm">
                  {quiz._count.sessions > 0
                    ? `Проведён ${quiz._count.sessions} раз`
                    : "Ещё не проводился"}
                </p>

                {/* Состояние «нельзя запустить» видно до нажатия, а не после */}
                {!ready && (
                  <p className="bg-destructive/12 text-destructive mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold">
                    Нет вопросов — нельзя запустить
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}
