import type { QuestionType, SessionStatus } from "@/generated/prisma/enums";

/**
 * Формы данных, которые уходят клиентам. Ключевое правило: в типе вопроса,
 * который отправляется во время показа, физически нет поля isCorrect —
 * иначе правильный ответ виден в devtools. Правильные варианты появляются
 * только в QuestionReveal, то есть после закрытия приёма ответов.
 */

export interface PublicOption {
  id: string;
  text: string;
  imageUrl: string | null;
}

export interface PublicQuestion {
  id: string;
  /** Номер по порядку с единицы — для подписи «3 из 12» */
  number: number;
  total: number;
  type: QuestionType;
  text: string;
  imageUrl: string | null;
  timeLimitSec: number;
  basePoints: number;
  options: PublicOption[];
}

export interface LobbyPlayer {
  participantId: string;
  nickname: string;
  connected: boolean;
}

export interface LeaderboardRow {
  participantId: string;
  place: number;
  nickname: string;
  score: number;
  /** Насколько сместился по сравнению с прошлым вопросом */
  delta: number;
}

export interface OptionTally {
  optionId: string;
  count: number;
  isCorrect: boolean;
}

/** Что видит участник о своём ответе после закрытия вопроса */
export interface PersonalResult {
  answered: boolean;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number;
  place: number;
  score: number;
}

export interface QuestionReveal {
  questionId: string;
  correctOptionIds: string[];
  acceptedTexts: string[];
  distribution: OptionTally[];
  answeredCount: number;
  playerCount: number;
}

export interface SessionState {
  code: string;
  status: SessionStatus;
  quizTitle: string;
  questionNumber: number;
  totalQuestions: number;
  /** Заполнен только в фазах QUESTION и REVEAL */
  question: PublicQuestion | null;
  /** Серверное время на момент отправки — по нему клиент правит свои часы */
  serverNow: number;
  deadlineAt: number | null;
  answeredCount: number;
  playerCount: number;
}

export const GAME_ERRORS = {
  ROOM_NOT_FOUND: "Комната с таким кодом не найдена",
  ROOM_STARTED: "Игра уже началась — присоединиться нельзя",
  ROOM_FINISHED: "Игра уже закончилась",
  GUESTS_FORBIDDEN: "Организатор разрешил вход только зарегистрированным",
  NOT_HOST: "Управлять игрой может только её ведущий",
  BAD_PHASE: "Действие недоступно на текущем этапе игры",
  NICKNAME_TAKEN: "Такое имя уже занято в этой комнате",
  RESUME_FAILED: "Не удалось вернуться в игру — присоединитесь заново",
  TOO_LATE: "Время на ответ вышло",
  ALREADY_ANSWERED: "Ответ на этот вопрос уже принят",
} as const;
