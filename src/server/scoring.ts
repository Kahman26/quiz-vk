import type { PointsMode, QuestionType } from "@/generated/prisma/enums";

/**
 * Начисление баллов. Вынесено отдельным модулем без зависимостей: правила
 * подсчёта должны читаться целиком в одном месте, их проверяют глазами.
 *
 * Формула: за верный ответ начисляется от 100% до 50% номинала вопроса
 * в зависимости от того, сколько времени ушло на ответ. При режиме
 * NO_TIME_BONUS надбавка за скорость не применяется.
 */

export interface ScoredQuestion {
  type: QuestionType;
  basePoints: number;
  timeLimitSec: number;
  options: { id: string; text: string; isCorrect: boolean }[];
}

export interface ScoreInput {
  question: ScoredQuestion;
  selectedOptionIds: string[];
  text: string | null;
  responseTimeMs: number;
  pointsMode: PointsMode;
}

export interface ScoreOutput {
  isCorrect: boolean;
  /** Доля верного от 0 до 1: у множественного выбора возможен частичный зачёт */
  correctness: number;
  pointsAwarded: number;
}

/**
 * Приведение свободного ответа к сравнимому виду: регистр, пробелы по краям,
 * повторяющиеся пробелы внутри и «ё» — участник не должен проигрывать
 * из-за раскладки или лишнего пробела.
 */
export function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

export function scoreAnswer({
  question,
  selectedOptionIds,
  text,
  responseTimeMs,
  pointsMode,
}: ScoreInput): ScoreOutput {
  const correctness = measureCorrectness(question, selectedOptionIds, text);

  if (correctness <= 0) {
    return { isCorrect: false, correctness: 0, pointsAwarded: 0 };
  }

  const base = question.basePoints * correctness;

  if (pointsMode === "NO_TIME_BONUS") {
    return {
      isCorrect: correctness === 1,
      correctness,
      pointsAwarded: Math.round(base),
    };
  }

  // Множитель от 1 (мгновенно) до 0.5 (на самом флажке). Отрицательным
  // он стать не может: ответы после дедлайна сюда не доходят, но на всякий
  // случай ограничиваем — иначе задержка в сети отняла бы баллы.
  const limitMs = question.timeLimitSec * 1000;
  const spent = Math.min(Math.max(responseTimeMs, 0), limitMs);
  const multiplier = 1 - spent / limitMs / 2;

  return {
    isCorrect: correctness === 1,
    correctness,
    pointsAwarded: Math.round(base * multiplier),
  };
}

function measureCorrectness(
  question: ScoredQuestion,
  selectedOptionIds: string[],
  text: string | null,
): number {
  if (question.type === "TEXT") {
    if (!text) return 0;
    const given = normalizeText(text);
    const accepted = question.options
      .filter((option) => option.isCorrect)
      .map((option) => normalizeText(option.text));
    return accepted.includes(given) ? 1 : 0;
  }

  const correctIds = new Set(
    question.options
      .filter((option) => option.isCorrect)
      .map((option) => option.id),
  );
  const selected = new Set(selectedOptionIds);

  if (question.type === "SINGLE") {
    return selected.size === 1 && correctIds.has([...selected][0]) ? 1 : 0;
  }

  // MULTIPLE: частичный зачёт. Отмеченные лишние варианты вычитаются,
  // иначе выгодно было бы отметить всё подряд.
  if (correctIds.size === 0) return 0;

  let hits = 0;
  let misses = 0;
  for (const id of selected) {
    if (correctIds.has(id)) hits += 1;
    else misses += 1;
  }

  return Math.max(0, (hits - misses) / correctIds.size);
}
