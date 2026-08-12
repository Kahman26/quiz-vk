/**
 * Контракт событий Socket.IO — один на сервер и клиент.
 * Если изменить сигнатуру здесь, TypeScript подсветит все разошедшиеся обработчики.
 *
 * Фазы игры: LOBBY → QUESTION → REVEAL → LEADERBOARD → QUESTION … → FINISHED.
 * Автомат целиком описан в src/server/game-session.ts.
 */
import type {
  LeaderboardRow,
  LobbyPlayer,
  PersonalResult,
  PublicQuestion,
  QuestionReveal,
  SessionState,
} from "./game-types";

/** Отдельный путь, чтобы сокет не конфликтовал с внутренними роутами Next. */
export const SOCKET_PATH = "/api/socket";

export interface JoinResult {
  ok: boolean;
  error?: string;
  participantId?: string;
  /**
   * Секрет для возврата в игру после обрыва. Без него любой, кто узнал
   * participantId, мог бы захватить чужого игрока вместе с его баллами.
   */
  resumeToken?: string;
  nickname?: string;
}

export interface AnswerResult {
  ok: boolean;
  error?: string;
}

export interface ServerToClientEvents {
  "health:pong": (payload: {
    serverTime: number;
    roundTripId: string;
    viewer: { name: string; role: "ORGANIZER" | "PARTICIPANT" } | null;
  }) => void;

  /** Полное состояние. Приходит при входе и при каждом возврате после обрыва. */
  "session:state": (payload: SessionState) => void;
  "lobby:players": (payload: { players: LobbyPlayer[] }) => void;

  /** Вопрос без признаков правильного ответа */
  "question:show": (payload: {
    question: PublicQuestion;
    serverNow: number;
    deadlineAt: number;
  }) => void;
  "question:tick": (payload: {
    remainingMs: number;
    answeredCount: number;
    playerCount: number;
  }) => void;
  /** Правильные варианты и распределение — только после закрытия приёма */
  "question:reveal": (payload: QuestionReveal) => void;
  /** Личный итог участника по вопросу */
  "question:result": (payload: PersonalResult) => void;

  "leaderboard:update": (payload: {
    rows: LeaderboardRow[];
    you: LeaderboardRow | null;
  }) => void;
  "session:finished": (payload: {
    rows: LeaderboardRow[];
    you: LeaderboardRow | null;
  }) => void;

  /** Ведущий отключился — игра продолжается, но управление недоступно */
  "host:presence": (payload: { connected: boolean }) => void;
  "game:error": (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  "health:ping": (payload: { roundTripId: string }) => void;

  "host:join": (
    payload: { code: string },
    ack: (result: { ok: boolean; error?: string }) => void,
  ) => void;
  "host:start": () => void;
  "host:next": () => void;
  "host:skip": () => void;
  "host:end": () => void;

  "player:join": (
    payload: { code: string; nickname: string },
    ack: (result: JoinResult) => void,
  ) => void;
  "player:resume": (
    payload: { code: string; participantId: string; resumeToken: string },
    ack: (result: JoinResult) => void,
  ) => void;
  "player:answer": (
    payload: { questionId: string; optionIds: string[]; text?: string },
    ack: (result: AnswerResult) => void,
  ) => void;
}
