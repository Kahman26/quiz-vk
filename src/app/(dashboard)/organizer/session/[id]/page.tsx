import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/current-user";
import { cn } from "@/lib/cn";
import { formatSeconds, withPlural } from "@/lib/plural";
import { buildSessionReport } from "@/lib/session-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "Отчёт по игре — QuizVK" };

const TYPE_LABELS: Record<string, string> = {
  SINGLE: "один ответ",
  MULTIPLE: "несколько ответов",
  TEXT: "свободный ввод",
};

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export default async function SessionReportPage({
  params,
}: PageProps<"/organizer/session/[id]">) {
  const user = await requireRole("ORGANIZER");
  const { id } = await params;

  const report = await buildSessionReport(id, user.userId);
  if (!report) notFound();

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-6 py-10">
      <Link href="/organizer/history" className="text-muted-foreground text-sm">
        ← К истории игр
      </Link>

      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">{report.quizTitle}</h1>
          <p className="text-muted-foreground mt-1">
            {(report.startedAt ?? report.endedAt)?.toLocaleString("ru-RU", {
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }) ?? "игра не начиналась"}
            {" · "}
            <span className="tabular">
              {withPlural(
                report.participantCount,
                "участник",
                "участника",
                "участников",
              )}
            </span>
            {" · "}
            <span className="tabular">
              {withPlural(
                report.questionCount,
                "вопрос",
                "вопроса",
                "вопросов",
              )}
            </span>
          </p>
        </div>

        <a
          href={`/api/sessions/${report.sessionId}/export`}
          className="border-primary text-primary min-h-11 rounded-[--radius-field] border-2 px-6 py-3 text-sm font-semibold"
        >
          Скачать CSV
        </a>
      </div>

      <div className="mb-8 grid gap-6 sm:grid-cols-3">
        <Card>
          <p className="text-muted-foreground text-sm">Средний балл</p>
          <p className="font-display tabular text-3xl">{report.averageScore}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Верных ответов</p>
          <p className="font-display tabular text-3xl">
            {percent(report.correctShare)}
          </p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-sm">Среднее время ответа</p>
          <p className="font-display tabular text-3xl">
            {formatSeconds(report.avgResponseMs)}
          </p>
        </Card>
      </div>

      <h2 className="mb-3 text-xl">Участники</h2>
      {report.participants.length === 0 ? (
        <Card className="mb-8">
          <p className="text-muted-foreground text-sm">
            К игре никто не подключился
          </p>
        </Card>
      ) : (
        <div className="mb-8 flex flex-col gap-2">
          {report.participants.map((participant) => (
            <div
              key={participant.participantId}
              className="border-border bg-surface grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 rounded-[--radius-field] border p-4 sm:grid-cols-[2.5rem_1fr_auto_auto_auto]"
            >
              <span className="font-display tabular text-center text-lg">
                {participant.place}
              </span>

              <span className="min-w-0">
                <span className="block truncate font-semibold">
                  {participant.nickname}
                </span>
                {/* Гостя помечаем: его результат не попадёт в личную историю,
                    и организатору полезно понимать, почему */}
                {participant.userId === null && (
                  <span className="text-muted-foreground text-sm">
                    без аккаунта
                  </span>
                )}
              </span>

              <span className="tabular text-muted-foreground hidden text-sm sm:block">
                {participant.correctCount} из {report.questionCount} верно
              </span>
              <span className="tabular text-muted-foreground hidden text-sm sm:block">
                {formatSeconds(participant.avgResponseMs)}
              </span>
              <span className="tabular font-bold">{participant.score}</span>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-3 text-xl">По вопросам</h2>
      <div className="flex flex-col gap-3">
        {report.questions.map((question) => {
          // Вопрос, на который почти никто не ответил верно, обычно означает
          // опечатку в формулировке, а не сложность — стоит подсветить
          const suspicious =
            question.correctShare !== null && question.correctShare < 0.3;

          return (
            <Card key={question.questionId}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="border-border bg-surface-raised tabular grid size-8 flex-none place-items-center rounded-full border text-sm font-bold">
                    {question.order}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{question.text}</p>
                    <p className="text-muted-foreground text-sm">
                      {TYPE_LABELS[question.type] ?? question.type} ·{" "}
                      <span className="tabular">
                        ответили {question.answeredCount} из{" "}
                        {report.participantCount}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-none items-center gap-2">
                  <span
                    className={cn(
                      "tabular rounded-full px-3 py-1 text-sm font-semibold",
                      suspicious
                        ? "bg-destructive/12 text-destructive"
                        : "bg-success/12 text-success",
                    )}
                  >
                    {percent(question.correctShare)} верно
                  </span>
                  <span className="tabular text-muted-foreground text-sm">
                    {formatSeconds(question.avgResponseMs)}
                  </span>
                </div>
              </div>

              {question.type !== "TEXT" && (
                <div className="flex flex-col gap-1.5">
                  {question.options.map((option) => {
                    const share =
                      question.answeredCount === 0
                        ? 0
                        : option.count / question.answeredCount;

                    return (
                      <div
                        key={option.optionId}
                        className="flex items-center gap-3"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {option.text}
                          {option.isCorrect && (
                            <span className="bg-success/12 text-success ml-2 rounded-full px-2 py-0.5 text-sm font-semibold">
                              верно
                            </span>
                          )}
                        </span>

                        <span className="bg-border h-2 w-32 overflow-hidden rounded-full">
                          <span
                            className={cn(
                              "block h-full rounded-full",
                              option.isCorrect
                                ? "bg-success"
                                : "bg-muted-foreground",
                            )}
                            style={{ width: `${share * 100}%` }}
                          />
                        </span>

                        <span className="tabular text-muted-foreground w-8 text-right text-sm">
                          {option.count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {question.type === "TEXT" && (
                <p className="text-muted-foreground text-sm">
                  Допустимые ответы:{" "}
                  {question.options
                    .filter((option) => option.isCorrect)
                    .map((option) => option.text)
                    .join(", ")}
                </p>
              )}
            </Card>
          );
        })}
      </div>
    </main>
  );
}
