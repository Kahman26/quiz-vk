import Link from "next/link";
import { QuizCardActions } from "@/components/quiz/quiz-card-actions";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";
import { findProblems } from "@/lib/quiz-readiness";
import { createQuiz } from "./actions";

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
        _count: { select: { sessions: true } },
        questions: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            order: true,
            type: true,
            text: true,
            options: { select: { text: true, isCorrect: true } },
          },
        },
      },
    }),
    prisma.gameSession.count({ where: { hostId: user.userId } }),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">Мои квизы</h1>
          <p className="text-muted-foreground mt-1">
            Игр проведено: <span className="tabular">{sessionsCount}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/organizer/history"
            className="text-muted-foreground hover:bg-foreground/5 min-h-11 rounded-[--radius-field] px-4 py-3 font-semibold transition-colors duration-200"
          >
            История игр
          </Link>

          <form action={createQuiz}>
            <button
              type="submit"
              className="bg-primary text-on-primary hover:bg-primary-hover min-h-11 cursor-pointer rounded-[--radius-field] px-6 py-3 font-semibold transition-colors duration-200"
            >
              Создать квиз
            </button>
          </form>
        </div>
      </div>

      {quizzes.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">Пока ни одного квиза</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Нажмите «Создать квиз» — откроется конструктор с первым вопросом.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => {
            // Те же правила, что и в конструкторе: карточка сразу показывает,
            // можно ли запускать, а не выясняет это при нажатии
            const problems = findProblems(quiz.questions);

            return (
              <Card key={quiz.id} className="flex flex-col">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="border-border bg-surface-raised text-muted-foreground rounded-full border px-3 py-1 text-sm font-semibold">
                    {quiz.category?.name ?? "Без категории"}
                  </span>
                  <span className="tabular text-muted-foreground text-sm">
                    {quiz.questions.length} вопр.
                  </span>
                </div>

                {/* Ссылка растянута до 44px по высоте: на телефоне попасть
                    пальцем в строку заголовка иначе тяжело */}
                <Link
                  href={`/organizer/quiz/${quiz.id}`}
                  className="group inline-flex min-h-11 items-center"
                >
                  <h2 className="group-hover:text-primary text-lg">
                    {quiz.title}
                  </h2>
                </Link>

                <p className="text-muted-foreground mt-2 flex-1 text-sm">
                  {quiz._count.sessions > 0
                    ? `Проведён ${quiz._count.sessions} раз`
                    : "Ещё не проводился"}
                </p>

                {problems.length > 0 && (
                  <p className="bg-destructive/12 text-destructive mt-3 inline-block self-start rounded-full px-3 py-1 text-sm font-semibold">
                    {problems.length === 1
                      ? problems[0].questionOrder
                        ? `Вопрос ${problems[0].questionOrder}: ${problems[0].message}`
                        : problems[0].message
                      : `Замечаний: ${problems.length}`}
                  </p>
                )}

                <QuizCardActions
                  quizId={quiz.id}
                  played={quiz._count.sessions}
                />
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}
