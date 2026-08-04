"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { QuestionType } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";
import {
  questionSchema,
  quizMetaSchema,
  quizSettingsSchema,
} from "@/lib/validation/quiz";

export type ActionResult =
  | { ok: true }
  | { ok: false; message: string; fields?: Record<string, string> };

/**
 * Владелец проверяется на каждом действии отдельно. Знать id чужого квиза
 * недостаточно, чтобы его править: без этой проверки любой организатор
 * мог бы редактировать чужие вопросы, подставив id в запрос.
 */
async function requireOwnedQuiz(quizId: string) {
  const user = await requireRole("ORGANIZER");

  const quiz = await prisma.quiz.findFirst({
    where: { id: quizId, ownerId: user.userId },
    select: { id: true },
  });

  if (!quiz)
    throw new Error("Квиз не найден или принадлежит другому пользователю");
  return user;
}

// ─────────────────────────── Квиз целиком ───────────────────────────

export async function createQuiz(): Promise<never> {
  const user = await requireRole("ORGANIZER");

  const quiz = await prisma.quiz.create({
    data: {
      title: "Новый квиз",
      ownerId: user.userId,
      settings: { create: {} },
    },
    select: { id: true },
  });

  revalidatePath("/organizer");
  redirect(`/organizer/quiz/${quiz.id}`);
}

export async function updateQuizMeta(
  quizId: string,
  input: unknown,
): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const parsed = quizMetaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Проверьте поля",
    };
  }

  const { title, description, categoryId, isPublic } = parsed.data;

  await prisma.quiz.update({
    where: { id: quizId },
    data: {
      title,
      description: description || null,
      categoryId: categoryId || null,
      ...(isPublic === undefined ? {} : { isPublic }),
    },
  });

  revalidatePath(`/organizer/quiz/${quizId}`);
  revalidatePath("/organizer");
  return { ok: true };
}

export async function updateQuizSettings(
  quizId: string,
  input: unknown,
): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const parsed = quizSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Проверьте настройки",
    };
  }

  await prisma.quizSettings.upsert({
    where: { quizId },
    update: parsed.data,
    create: { quizId, ...parsed.data },
  });

  revalidatePath(`/organizer/quiz/${quizId}`);
  return { ok: true };
}

/**
 * Удаление или архивация. Квиз, по которому уже играли, удалить нельзя —
 * на его вопросы ссылаются ответы участников (onDelete: Restrict).
 * Вместо ошибки в таком случае архивируем: для организатора результат тот же,
 * а история игр остаётся целой.
 */
export async function removeQuiz(quizId: string): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const played = await prisma.gameSession.count({ where: { quizId } });

  if (played > 0) {
    await prisma.quiz.update({
      where: { id: quizId },
      data: { archivedAt: new Date() },
    });
    revalidatePath("/organizer");
    return { ok: true };
  }

  await prisma.quiz.delete({ where: { id: quizId } });
  revalidatePath("/organizer");
  return { ok: true };
}

export async function duplicateQuiz(quizId: string): Promise<never> {
  const user = await requireOwnedQuiz(quizId);

  const source = await prisma.quiz.findUniqueOrThrow({
    where: { id: quizId },
    include: {
      settings: true,
      questions: {
        orderBy: { order: "asc" },
        include: { options: { orderBy: { order: "asc" } } },
      },
    },
  });

  const copy = await prisma.quiz.create({
    data: {
      title: `${source.title} — копия`,
      description: source.description,
      coverImage: source.coverImage,
      categoryId: source.categoryId,
      ownerId: user.userId,
      settings: source.settings
        ? {
            create: {
              defaultTimeLimitSec: source.settings.defaultTimeLimitSec,
              shuffleQuestions: source.settings.shuffleQuestions,
              shuffleOptions: source.settings.shuffleOptions,
              allowGuests: source.settings.allowGuests,
              showLeaderboardBetweenQuestions:
                source.settings.showLeaderboardBetweenQuestions,
              pointsMode: source.settings.pointsMode,
            },
          }
        : { create: {} },
      questions: {
        create: source.questions.map((question) => ({
          order: question.order,
          type: question.type,
          text: question.text,
          imageUrl: question.imageUrl,
          timeLimitSec: question.timeLimitSec,
          basePoints: question.basePoints,
          options: {
            create: question.options.map((option) => ({
              order: option.order,
              text: option.text,
              imageUrl: option.imageUrl,
              isCorrect: option.isCorrect,
            })),
          },
        })),
      },
    },
    select: { id: true },
  });

  revalidatePath("/organizer");
  redirect(`/organizer/quiz/${copy.id}`);
}

// ─────────────────────────── Вопросы ───────────────────────────

const DEFAULT_OPTIONS = [
  { order: 1, text: "", isCorrect: true },
  { order: 2, text: "", isCorrect: false },
  { order: 3, text: "", isCorrect: false },
  { order: 4, text: "", isCorrect: false },
];

export async function addQuestion(
  quizId: string,
  type: QuestionType = "SINGLE",
): Promise<ActionResult & { questionId?: string }> {
  await requireOwnedQuiz(quizId);

  const [last, settings] = await Promise.all([
    prisma.question.findFirst({
      where: { quizId },
      orderBy: { order: "desc" },
      select: { order: true },
    }),
    prisma.quizSettings.findUnique({ where: { quizId } }),
  ]);

  const question = await prisma.question.create({
    data: {
      quizId,
      order: (last?.order ?? 0) + 1,
      type,
      text: "",
      timeLimitSec: settings?.defaultTimeLimitSec ?? 20,
      options: {
        create:
          type === "TEXT"
            ? [{ order: 1, text: "", isCorrect: true }]
            : DEFAULT_OPTIONS,
      },
    },
    select: { id: true },
  });

  revalidatePath(`/organizer/quiz/${quizId}`);
  return { ok: true, questionId: question.id };
}

export async function updateQuestion(
  quizId: string,
  questionId: string,
  input: unknown,
): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Проверьте вопрос",
    };
  }

  const { type, text, imageUrl, timeLimitSec, basePoints, options } =
    parsed.data;

  // Варианты переписываются целиком: их порядок и состав меняются произвольно,
  // а сопоставлять старые с новыми по id дороже, чем пересоздать.
  // Удалять можно безопасно — на вариант ссылается AnswerSelection с onDelete: Cascade,
  // а вопросы с ответами вообще не редактируются (проверка ниже).
  const answered = await prisma.answer.count({ where: { questionId } });
  if (answered > 0) {
    return {
      ok: false,
      message:
        "По этому вопросу уже отвечали в игре. Чтобы изменить его, продублируйте квиз.",
    };
  }

  await prisma.$transaction([
    prisma.answerOption.deleteMany({ where: { questionId } }),
    prisma.question.update({
      where: { id: questionId, quizId },
      data: {
        type,
        text,
        imageUrl: imageUrl || null,
        timeLimitSec,
        basePoints,
        options: {
          create: options.map((option, index) => ({
            order: index + 1,
            text: option.text,
            imageUrl: option.imageUrl || null,
            isCorrect: option.isCorrect,
          })),
        },
      },
    }),
  ]);

  revalidatePath(`/organizer/quiz/${quizId}`);
  return { ok: true };
}

export async function deleteQuestion(
  quizId: string,
  questionId: string,
): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const answered = await prisma.answer.count({ where: { questionId } });
  if (answered > 0) {
    return {
      ok: false,
      message:
        "По этому вопросу уже отвечали в игре — удаление стёрло бы историю. Продублируйте квиз и правьте копию.",
    };
  }

  await prisma.question.delete({ where: { id: questionId, quizId } });

  // Дырки в нумерации ломают @@unique([quizId, order]) при следующей вставке
  const rest = await prisma.question.findMany({
    where: { quizId },
    orderBy: { order: "asc" },
    select: { id: true },
  });
  await renumber(rest.map((question) => question.id));

  revalidatePath(`/organizer/quiz/${quizId}`);
  return { ok: true };
}

export async function reorderQuestions(
  quizId: string,
  orderedIds: string[],
): Promise<ActionResult> {
  await requireOwnedQuiz(quizId);

  const existing = await prisma.question.findMany({
    where: { quizId },
    select: { id: true },
  });

  const known = new Set(existing.map((question) => question.id));
  if (
    orderedIds.length !== known.size ||
    !orderedIds.every((id) => known.has(id))
  ) {
    return {
      ok: false,
      message: "Список вопросов устарел — обновите страницу",
    };
  }

  await renumber(orderedIds);
  revalidatePath(`/organizer/quiz/${quizId}`);
  return { ok: true };
}

/**
 * Перенумерация в два прохода. Прямая запись 1..N нарушила бы уникальность
 * (quizId, order) на полпути, поэтому сначала уводим порядок в отрицательные
 * значения, где столкновений быть не может.
 */
async function renumber(orderedIds: string[]): Promise<void> {
  await prisma.$transaction([
    ...orderedIds.map((id, index) =>
      prisma.question.update({ where: { id }, data: { order: -(index + 1) } }),
    ),
    ...orderedIds.map((id, index) =>
      prisma.question.update({ where: { id }, data: { order: index + 1 } }),
    ),
  ]);
}
