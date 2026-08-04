import { notFound } from "next/navigation";
import { QuizEditor } from "@/components/quiz/quiz-editor";
import { getCurrentUser, requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/organizer/quiz/[id]">) {
  const { id } = await params;

  // Фильтр по владельцу обязателен и здесь: тело страницы отдаёт 404, но
  // заголовок вкладки формируется отдельно и без этого условия выдал бы
  // название чужого квиза тому, кто подставил его id в адрес.
  const user = await getCurrentUser();
  if (!user) return { title: "Квиз — QuizVK" };

  const quiz = await prisma.quiz.findFirst({
    where: { id, ownerId: user.userId },
    select: { title: true },
  });

  return { title: quiz ? `${quiz.title} — QuizVK` : "Квиз не найден — QuizVK" };
}

export default async function QuizEditorPage({
  params,
}: PageProps<"/organizer/quiz/[id]">) {
  const user = await requireRole("ORGANIZER");
  const { id } = await params;

  // Владелец в условии выборки, а не в проверке после: чужой квиз просто не найдётся
  const quiz = await prisma.quiz.findFirst({
    where: { id, ownerId: user.userId },
    include: {
      settings: true,
      questions: {
        orderBy: { order: "asc" },
        include: {
          options: { orderBy: { order: "asc" } },
          _count: { select: { answers: true } },
        },
      },
    },
  });

  if (!quiz) notFound();

  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <QuizEditor
      quizId={quiz.id}
      initialTitle={quiz.title}
      initialDescription={quiz.description ?? ""}
      initialCategoryId={quiz.categoryId}
      categories={categories}
      initialQuestions={quiz.questions.map((question) => ({
        id: question.id,
        order: question.order,
        type: question.type,
        text: question.text,
        imageUrl: question.imageUrl,
        timeLimitSec: question.timeLimitSec,
        basePoints: question.basePoints,
        options: question.options.map((option) => ({
          text: option.text,
          imageUrl: option.imageUrl,
          isCorrect: option.isCorrect,
        })),
        locked: question._count.answers > 0,
      }))}
      initialSettings={{
        defaultTimeLimitSec: quiz.settings?.defaultTimeLimitSec ?? 20,
        shuffleQuestions: quiz.settings?.shuffleQuestions ?? false,
        shuffleOptions: quiz.settings?.shuffleOptions ?? true,
        allowGuests: quiz.settings?.allowGuests ?? true,
        showLeaderboardBetweenQuestions:
          quiz.settings?.showLeaderboardBetweenQuestions ?? true,
        pointsMode: quiz.settings?.pointsMode ?? "STANDARD",
      }}
    />
  );
}
