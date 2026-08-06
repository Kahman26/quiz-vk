import type { QuestionType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

/**
 * Отчёт по проведённой игре. Тексты вопросов берутся из снимка квиза,
 * сделанного при запуске, а не из самого квиза: организатор мог переписать
 * формулировки после игры, и отчёт тогда описывал бы не ту партию, что была.
 *
 * Один построитель на страницу отчёта и на выгрузку CSV — иначе цифры
 * в таблице и в файле разъезжаются при первой же правке.
 */

interface SnapshotOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

interface SnapshotQuestion {
  id: string;
  type: QuestionType;
  text: string;
  timeLimitSec: number;
  basePoints: number;
  options: SnapshotOption[];
}

export interface ParticipantRow {
  participantId: string;
  place: number;
  nickname: string;
  /** null у гостей — игра не попадёт в их личную историю */
  userId: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  avgResponseMs: number | null;
}

export interface QuestionOptionStat {
  optionId: string;
  text: string;
  isCorrect: boolean;
  count: number;
}

export interface QuestionRow {
  questionId: string;
  order: number;
  type: QuestionType;
  text: string;
  answeredCount: number;
  correctCount: number;
  correctShare: number | null;
  avgResponseMs: number | null;
  options: QuestionOptionStat[];
}

export interface SessionReport {
  sessionId: string;
  code: string;
  quizTitle: string;
  startedAt: Date | null;
  endedAt: Date | null;
  status: string;
  participantCount: number;
  questionCount: number;
  averageScore: number;
  correctShare: number | null;
  avgResponseMs: number | null;
  participants: ParticipantRow[];
  questions: QuestionRow[];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  );
}

/**
 * Собирает отчёт. Владелец проверяется здесь же условием выборки: чужую
 * сессию не должно быть видно даже по прямой ссылке с известным id.
 */
export async function buildSessionReport(
  sessionId: string,
  hostId: string,
): Promise<SessionReport | null> {
  const session = await prisma.gameSession.findFirst({
    where: { id: sessionId, hostId },
    include: {
      quiz: { select: { title: true } },
      participants: {
        include: { answers: { include: { selections: true } } },
      },
    },
  });

  if (!session) return null;

  const snapshot = session.quizSnapshot as unknown as {
    questions: SnapshotQuestion[];
  };
  const questions = snapshot?.questions ?? [];

  const participants: ParticipantRow[] = [...session.participants]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.nickname.localeCompare(b.nickname, "ru");
    })
    .map((participant, index) => ({
      participantId: participant.id,
      place: index + 1,
      nickname: participant.nickname,
      userId: participant.userId,
      score: participant.score,
      correctCount: participant.answers.filter((answer) => answer.isCorrect)
        .length,
      answeredCount: participant.answers.length,
      avgResponseMs: mean(
        participant.answers.map((answer) => answer.responseTimeMs),
      ),
    }));

  // Ответы раскладываем по вопросам один раз: иначе на каждый вопрос
  // пришлось бы заново обходить всех участников
  const answersByQuestion = new Map<
    string,
    { isCorrect: boolean; responseTimeMs: number; optionIds: string[] }[]
  >();

  for (const participant of session.participants) {
    for (const answer of participant.answers) {
      const list = answersByQuestion.get(answer.questionId) ?? [];
      list.push({
        isCorrect: answer.isCorrect,
        responseTimeMs: answer.responseTimeMs,
        optionIds: answer.selections.map((selection) => selection.optionId),
      });
      answersByQuestion.set(answer.questionId, list);
    }
  }

  const questionRows: QuestionRow[] = questions.map((question, index) => {
    const answers = answersByQuestion.get(question.id) ?? [];
    const counts = new Map<string, number>();

    for (const answer of answers) {
      for (const optionId of answer.optionIds) {
        counts.set(optionId, (counts.get(optionId) ?? 0) + 1);
      }
    }

    const correctCount = answers.filter((answer) => answer.isCorrect).length;

    return {
      questionId: question.id,
      order: index + 1,
      type: question.type,
      text: question.text,
      answeredCount: answers.length,
      correctCount,
      // Долю считаем от числа участников, а не ответивших: не ответить —
      // тоже результат, и иначе вопрос, который все пропустили, выглядел бы
      // как вопрос со стопроцентной точностью
      correctShare:
        session.participants.length === 0
          ? null
          : correctCount / session.participants.length,
      avgResponseMs: mean(answers.map((answer) => answer.responseTimeMs)),
      options: question.options.map((option) => ({
        optionId: option.id,
        text: option.text,
        isCorrect: option.isCorrect,
        count: counts.get(option.id) ?? 0,
      })),
    };
  });

  const allAnswers = session.participants.flatMap(
    (participant) => participant.answers,
  );

  return {
    sessionId: session.id,
    code: session.code,
    quizTitle: session.quiz.title,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    status: session.status,
    participantCount: session.participants.length,
    questionCount: questions.length,
    averageScore:
      mean(participants.map((participant) => participant.score)) ?? 0,
    correctShare:
      allAnswers.length === 0 && questions.length > 0
        ? 0
        : questions.length === 0 || session.participants.length === 0
          ? null
          : allAnswers.filter((answer) => answer.isCorrect).length /
            (questions.length * session.participants.length),
    avgResponseMs: mean(allAnswers.map((answer) => answer.responseTimeMs)),
    participants,
    questions: questionRows,
  };
}
