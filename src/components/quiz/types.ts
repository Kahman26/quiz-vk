import type { QuestionType } from "@/generated/prisma/enums";

export interface DraftOption {
  text: string;
  imageUrl: string | null;
  isCorrect: boolean;
}

export interface DraftQuestion {
  id: string;
  order: number;
  type: QuestionType;
  text: string;
  imageUrl: string | null;
  timeLimitSec: number;
  basePoints: number;
  options: DraftOption[];
  /** Вопрос, по которому уже отвечали, править нельзя — история сломается */
  locked: boolean;
}

export interface DraftSettings {
  defaultTimeLimitSec: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowGuests: boolean;
  showLeaderboardBetweenQuestions: boolean;
  pointsMode: "STANDARD" | "NO_TIME_BONUS";
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE: "Один ответ",
  MULTIPLE: "Несколько ответов",
  TEXT: "Свободный ввод",
};

/** Цвет плитки по позиции варианта — тот же, что увидят участники в игре */
export const OPTION_COLORS = [
  "var(--answer-1)",
  "var(--answer-2)",
  "var(--answer-3)",
  "var(--answer-4)",
  "var(--secondary)",
  "var(--muted-foreground)",
];
