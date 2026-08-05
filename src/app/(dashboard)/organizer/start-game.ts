"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";
import { findProblems } from "@/lib/quiz-readiness";

/**
 * Запуск игры: создаёт сессию с копией квиза и уводит ведущего на его экран.
 *
 * Комната в памяти здесь не создаётся — её поднимет `ensureRoom` при первом
 * `host:join`. Так один и тот же путь работает и при запуске, и после
 * перезапуска процесса, а не только в счастливом случае.
 */
export async function startGame(
  quizId: string,
): Promise<never | { error: string }> {
  const user = await requireRole("ORGANIZER");

  const quiz = await prisma.quiz.findFirst({
    where: { id: quizId, ownerId: user.userId },
    include: {
      settings: true,
      questions: {
        orderBy: { order: "asc" },
        include: { options: { orderBy: { order: "asc" } } },
      },
    },
  });

  if (!quiz) return { error: "Квиз не найден" };

  // Проверка готовности повторяется на сервере: клиент лишь блокирует кнопку,
  // а запрос можно отправить и мимо интерфейса
  const problems = findProblems(quiz.questions);
  if (problems.length > 0) {
    return {
      error:
        problems.length === 1
          ? problems[0].message
          : `В квизе ${problems.length} замечаний — исправьте их перед запуском`,
    };
  }

  const snapshot = {
    questions: quiz.questions.map((question) => ({
      id: question.id,
      type: question.type,
      text: question.text,
      imageUrl: question.imageUrl,
      timeLimitSec: question.timeLimitSec,
      basePoints: question.basePoints,
      options: question.options.map((option) => ({
        id: option.id,
        text: option.text,
        imageUrl: option.imageUrl,
        isCorrect: option.isCorrect,
      })),
    })),
    settings: {
      allowGuests: quiz.settings?.allowGuests ?? true,
      shuffleQuestions: quiz.settings?.shuffleQuestions ?? false,
      shuffleOptions: quiz.settings?.shuffleOptions ?? true,
      showLeaderboardBetweenQuestions:
        quiz.settings?.showLeaderboardBetweenQuestions ?? true,
      pointsMode: quiz.settings?.pointsMode ?? "STANDARD",
    },
  };

  const code = await pickFreeCode();

  const session = await prisma.gameSession.create({
    data: {
      quizId: quiz.id,
      hostId: user.userId,
      code,
      status: "LOBBY",
      quizSnapshot: snapshot,
    },
    select: { code: true },
  });

  redirect(`/host/${session.code}`);
}

/**
 * Код уникален глобально, поэтому проверяем базу. Комнаты в памяти живут
 * в серверном процессе и отсюда недоступны — их коды всё равно есть в БД.
 */
async function pickFreeCode(): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const code = String(Math.floor(100_000 + Math.random() * 900_000));
    const taken = await prisma.gameSession.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!taken) return code;
  }

  throw new Error("Не удалось подобрать свободный код комнаты");
}
