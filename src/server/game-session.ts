import type { Server } from "socket.io";
import type {
  PointsMode,
  QuestionType,
  SessionStatus,
} from "@/generated/prisma/enums";
import type {
  LeaderboardRow,
  LobbyPlayer,
  OptionTally,
  PersonalResult,
  PublicQuestion,
  QuestionReveal,
  SessionState,
} from "@/lib/game-types";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/lib/socket-events";
import { prisma } from "@/lib/prisma";
import { scoreAnswer } from "./scoring";

/**
 * Одна игровая комната — конечный автомат с фазами
 * LOBBY → QUESTION → REVEAL → LEADERBOARD → QUESTION … → FINISHED.
 *
 * Состояние живёт в памяти процесса, потому что таймеры и приём ответов
 * должны работать без похода в базу на каждое событие. В БД пишем результаты
 * по завершении каждого вопроса — так лидерборд переживёт падение процесса.
 *
 * Клиент не участвует в принятии решений: фазу, дедлайн и время ответа
 * определяет только сервер.
 */

/** Запас на сеть: ответ, отправленный вовремя, но доехавший с задержкой. */
const NETWORK_GRACE_MS = 800;
const TICK_MS = 1000;

export interface RuntimeOption {
  id: string;
  text: string;
  imageUrl: string | null;
  isCorrect: boolean;
}

export interface RuntimeQuestion {
  id: string;
  type: QuestionType;
  text: string;
  imageUrl: string | null;
  timeLimitSec: number;
  basePoints: number;
  options: RuntimeOption[];
}

export interface RuntimeSettings {
  allowGuests: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showLeaderboardBetweenQuestions: boolean;
  pointsMode: PointsMode;
}

interface RecordedAnswer {
  optionIds: string[];
  text: string | null;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number;
}

interface RuntimePlayer {
  participantId: string;
  userId: string | null;
  nickname: string;
  resumeToken: string;
  score: number;
  connected: boolean;
  sockets: Set<string>;
  /** Место после прошлого вопроса — нужно для стрелок в лидерборде */
  lastPlace: number;
  answers: Map<string, RecordedAnswer>;
}

type Io = Server<ClientToServerEvents, ServerToClientEvents>;

export class GameSession {
  readonly sessionId: string;
  readonly code: string;
  readonly quizTitle: string;
  readonly hostUserId: string;

  private readonly io: Io;
  private readonly questions: RuntimeQuestion[];
  private readonly settings: RuntimeSettings;
  private readonly players = new Map<string, RuntimePlayer>();

  private status: SessionStatus = "LOBBY";
  private currentIndex = 0;
  private questionStartedAt: number | null = null;
  private deadlineAt: number | null = null;
  private closeTimer: NodeJS.Timeout | null = null;
  private tickTimer: NodeJS.Timeout | null = null;
  private hostSockets = new Set<string>();

  /** Когда комната завершилась — по этому времени её потом выгружают из памяти */
  finishedAt: number | null = null;

  constructor(params: {
    io: Io;
    sessionId: string;
    code: string;
    quizTitle: string;
    hostUserId: string;
    questions: RuntimeQuestion[];
    settings: RuntimeSettings;
  }) {
    this.io = params.io;
    this.sessionId = params.sessionId;
    this.code = params.code;
    this.quizTitle = params.quizTitle;
    this.hostUserId = params.hostUserId;
    this.settings = params.settings;

    const questions = params.settings.shuffleQuestions
      ? shuffle(params.questions)
      : params.questions;

    // У текстового вопроса «варианты» — это список допустимых написаний,
    // а не плитки. Перемешивать их незачем: участник их не видит, зато
    // ведущему на экране результата показывается первый из списка,
    // и это должна быть основная формулировка, а не случайный синоним.
    this.questions = params.settings.shuffleOptions
      ? questions.map((question) =>
          question.type === "TEXT"
            ? question
            : { ...question, options: shuffle(question.options) },
        )
      : questions;
  }

  // ─────────────────────────── Каналы ───────────────────────────

  private get room() {
    return `game:${this.sessionId}`;
  }

  private get hostRoom() {
    return `game:${this.sessionId}:host`;
  }

  // ─────────────────────────── Участники ───────────────────────────

  get playerCount(): number {
    return this.players.size;
  }

  get isJoinable(): boolean {
    return this.status === "LOBBY";
  }

  get guestsAllowed(): boolean {
    return this.settings.allowGuests;
  }

  isNicknameTaken(nickname: string): boolean {
    const wanted = nickname.trim().toLowerCase();
    return [...this.players.values()].some(
      (player) => player.nickname.toLowerCase() === wanted,
    );
  }

  /** Свободное имя на основе желаемого: «Иван» → «Иван 2». Вход не блокируем. */
  resolveNickname(wanted: string): string {
    const base = wanted.trim().slice(0, 20) || "Игрок";
    if (!this.isNicknameTaken(base)) return base;

    for (let suffix = 2; suffix < 100; suffix += 1) {
      const candidate = `${base} ${suffix}`;
      if (!this.isNicknameTaken(candidate)) return candidate;
    }

    return `${base} ${Date.now() % 1000}`;
  }

  addPlayer(params: {
    participantId: string;
    userId: string | null;
    nickname: string;
    resumeToken: string;
    socketId: string;
  }): RuntimePlayer {
    const player: RuntimePlayer = {
      participantId: params.participantId,
      userId: params.userId,
      nickname: params.nickname,
      resumeToken: params.resumeToken,
      score: 0,
      connected: true,
      sockets: new Set([params.socketId]),
      lastPlace: 0,
      answers: new Map(),
    };

    this.players.set(player.participantId, player);
    this.broadcastLobby();
    return player;
  }

  /**
   * Возврат после обрыва. Токен обязателен: знания participantId недостаточно,
   * иначе чужого игрока можно было бы захватить вместе с его баллами.
   */
  resumePlayer(
    participantId: string,
    resumeToken: string,
    socketId: string,
  ): RuntimePlayer | null {
    const player = this.players.get(participantId);
    if (!player || player.resumeToken !== resumeToken) return null;

    player.sockets.add(socketId);
    player.connected = true;
    this.broadcastLobby();
    return player;
  }

  detachSocket(socketId: string): void {
    this.hostSockets.delete(socketId);
    if (this.hostSockets.size === 0) {
      this.io.to(this.room).emit("host:presence", { connected: false });
    }

    for (const player of this.players.values()) {
      if (!player.sockets.delete(socketId)) continue;

      player.connected = player.sockets.size > 0;
      if (!player.connected) this.broadcastLobby();

      // Отключившийся мог быть последним, кого ждали. Иначе вопрос
      // висел бы до таймаута из-за человека, который уже вышел.
      if (this.status === "QUESTION") this.closeIfEveryoneAnswered();
      break;
    }
  }

  attachHost(socketId: string): void {
    this.hostSockets.add(socketId);
    this.io.to(this.room).emit("host:presence", { connected: true });
  }

  // ─────────────────────────── Фазы ───────────────────────────

  start(): boolean {
    if (this.status !== "LOBBY") return false;

    this.currentIndex = 0;
    void prisma.gameSession
      .update({
        where: { id: this.sessionId },
        data: { startedAt: new Date() },
      })
      .catch(reportDbError);

    this.openQuestion();
    return true;
  }

  /** Досрочно закрыть приём ответов на текущий вопрос */
  skip(): boolean {
    if (this.status !== "QUESTION") return false;
    this.closeQuestion();
    return true;
  }

  next(): boolean {
    if (this.status === "REVEAL") {
      const isLast = this.currentIndex >= this.questions.length - 1;

      if (this.settings.showLeaderboardBetweenQuestions && !isLast) {
        this.status = "LEADERBOARD";
        this.persistStatus();
        this.broadcastLeaderboard("leaderboard:update");
        this.broadcastState();
        return true;
      }

      return this.advance();
    }

    if (this.status === "LEADERBOARD") return this.advance();
    return false;
  }

  end(): boolean {
    if (this.status === "FINISHED") return false;
    this.finish();
    return true;
  }

  private advance(): boolean {
    if (this.currentIndex >= this.questions.length - 1) {
      this.finish();
      return true;
    }

    this.currentIndex += 1;
    this.openQuestion();
    return true;
  }

  private openQuestion(): void {
    const question = this.questions[this.currentIndex];

    this.status = "QUESTION";
    this.questionStartedAt = Date.now();
    this.deadlineAt = this.questionStartedAt + question.timeLimitSec * 1000;

    this.persistStatus();

    this.io.to(this.room).emit("question:show", {
      question: this.publicQuestion(question),
      serverNow: this.questionStartedAt,
      deadlineAt: this.deadlineAt,
    });
    this.broadcastState();

    this.clearTimers();

    this.tickTimer = setInterval(() => {
      if (this.deadlineAt === null) return;
      this.io.to(this.room).emit("question:tick", {
        remainingMs: Math.max(0, this.deadlineAt - Date.now()),
        answeredCount: this.answeredCount(),
        playerCount: this.players.size,
      });
    }, TICK_MS);

    this.closeTimer = setTimeout(
      () => this.closeQuestion(),
      question.timeLimitSec * 1000 + NETWORK_GRACE_MS,
    );
  }

  private closeIfEveryoneAnswered(): void {
    const waiting = [...this.players.values()].filter(
      (player) =>
        player.connected && !player.answers.has(this.currentQuestion.id),
    );

    // Пустую комнату не закрываем досрочно: ведущий мог запустить вопрос
    // до того, как участники подключились
    const anyConnected = [...this.players.values()].some(
      (player) => player.connected,
    );
    if (anyConnected && waiting.length === 0) this.closeQuestion();
  }

  private closeQuestion(): void {
    if (this.status !== "QUESTION") return;

    this.clearTimers();
    this.status = "REVEAL";

    const question = this.currentQuestion;
    const reveal: QuestionReveal = {
      questionId: question.id,
      correctOptionIds: question.options
        .filter((option) => option.isCorrect)
        .map((option) => option.id),
      acceptedTexts:
        question.type === "TEXT"
          ? question.options
              .filter((option) => option.isCorrect)
              .map((option) => option.text)
          : [],
      distribution: this.tally(question),
      answeredCount: this.answeredCount(),
      playerCount: this.players.size,
    };

    this.io.to(this.room).emit("question:reveal", reveal);

    // Личный итог уходит каждому отдельно: чужие баллы не должны утекать
    const places = this.placeMap();
    for (const player of this.players.values()) {
      const answer = player.answers.get(question.id);
      const result: PersonalResult = {
        answered: Boolean(answer),
        isCorrect: answer?.isCorrect ?? false,
        pointsAwarded: answer?.pointsAwarded ?? 0,
        responseTimeMs: answer?.responseTimeMs ?? 0,
        place: places.get(player.participantId) ?? 0,
        score: player.score,
      };

      for (const socketId of player.sockets) {
        this.io.to(socketId).emit("question:result", result);
      }
    }

    this.persistStatus();
    void this.persistScores().catch(reportDbError);
    this.broadcastState();
  }

  private finish(): void {
    this.clearTimers();
    this.status = "FINISHED";
    this.finishedAt = Date.now();
    this.questionStartedAt = null;
    this.deadlineAt = null;

    void prisma.gameSession
      .update({
        where: { id: this.sessionId },
        data: { status: "FINISHED", endedAt: new Date() },
      })
      .catch(reportDbError);

    void this.persistScores().catch(reportDbError);

    this.broadcastLeaderboard("session:finished");
    this.broadcastState();
  }

  // ─────────────────────────── Ответы ───────────────────────────

  /**
   * Приём ответа. Три проверки, без которых игра нечестная:
   * фаза, дедлайн по серверным часам и повторная отправка.
   */
  submitAnswer(params: {
    participantId: string;
    questionId: string;
    optionIds: string[];
    text?: string;
  }): { ok: true } | { ok: false; error: string } {
    const player = this.players.get(params.participantId);
    if (!player) return { ok: false, error: "Вы не участвуете в этой игре" };

    if (this.status !== "QUESTION" || this.questionStartedAt === null) {
      return { ok: false, error: "Сейчас не время отвечать" };
    }

    const question = this.currentQuestion;
    // Ответ на предыдущий вопрос, отправленный с опозданием, не должен
    // засчитываться в текущий
    if (question.id !== params.questionId) {
      return { ok: false, error: "Этот вопрос уже закрыт" };
    }

    if (player.answers.has(question.id)) {
      return { ok: false, error: "Ответ уже принят" };
    }

    const now = Date.now();
    if (this.deadlineAt !== null && now > this.deadlineAt + NETWORK_GRACE_MS) {
      return { ok: false, error: "Время на ответ вышло" };
    }

    // Время ответа считает сервер. Присланное клиентом значение игнорируется —
    // иначе любой участник получал бы максимум баллов за каждый вопрос.
    const responseTimeMs = now - this.questionStartedAt;

    const known = new Set(question.options.map((option) => option.id));
    const optionIds = params.optionIds.filter((id) => known.has(id));

    const scored = scoreAnswer({
      question,
      selectedOptionIds: optionIds,
      text: params.text ?? null,
      responseTimeMs,
      pointsMode: this.settings.pointsMode,
    });

    const record: RecordedAnswer = {
      optionIds,
      text: params.text ?? null,
      isCorrect: scored.isCorrect,
      pointsAwarded: scored.pointsAwarded,
      responseTimeMs,
    };

    player.answers.set(question.id, record);
    player.score += scored.pointsAwarded;

    void this.persistAnswer(player, question.id, record).catch(reportDbError);

    this.io.to(this.hostRoom).emit("question:tick", {
      remainingMs:
        this.deadlineAt === null ? 0 : Math.max(0, this.deadlineAt - now),
      answeredCount: this.answeredCount(),
      playerCount: this.players.size,
    });

    this.closeIfEveryoneAnswered();
    return { ok: true };
  }

  // ─────────────────────────── Отправка состояния ───────────────────────────

  sendStateTo(socketId: string): void {
    this.io.to(socketId).emit("session:state", this.snapshot());

    // Вернувшийся посреди вопроса должен увидеть сам вопрос и остаток времени,
    // а не ждать следующего
    if (this.status === "QUESTION" && this.deadlineAt !== null) {
      this.io.to(socketId).emit("question:show", {
        question: this.publicQuestion(this.currentQuestion),
        serverNow: Date.now(),
        deadlineAt: this.deadlineAt,
      });
    }

    if (this.status === "FINISHED") {
      const rows = this.leaderboard();
      this.io.to(socketId).emit("session:finished", { rows, you: null });
    }

    this.io
      .to(socketId)
      .emit("lobby:players", { players: this.lobbyPlayers() });
    this.io
      .to(socketId)
      .emit("host:presence", { connected: this.hostSockets.size > 0 });
  }

  private broadcastState(): void {
    this.io.to(this.room).emit("session:state", this.snapshot());
  }

  private broadcastLobby(): void {
    this.io
      .to(this.room)
      .emit("lobby:players", { players: this.lobbyPlayers() });
  }

  private broadcastLeaderboard(
    event: "leaderboard:update" | "session:finished",
  ): void {
    const rows = this.leaderboard();

    this.io.to(this.hostRoom).emit(event, { rows, you: null });

    // Участнику отправляем его собственную строку отдельно: он может быть
    // вне первой пятёрки, и искать себя в таблице он не должен
    for (const player of this.players.values()) {
      const you =
        rows.find((row) => row.participantId === player.participantId) ?? null;
      for (const socketId of player.sockets) {
        this.io.to(socketId).emit(event, { rows: rows.slice(0, 5), you });
      }
    }

    for (const player of this.players.values()) {
      player.lastPlace =
        rows.find((row) => row.participantId === player.participantId)?.place ??
        0;
    }
  }

  private snapshot(): SessionState {
    const inQuestion = this.status === "QUESTION" || this.status === "REVEAL";

    return {
      code: this.code,
      status: this.status,
      quizTitle: this.quizTitle,
      questionNumber: this.currentIndex + 1,
      totalQuestions: this.questions.length,
      question: inQuestion ? this.publicQuestion(this.currentQuestion) : null,
      serverNow: Date.now(),
      deadlineAt: this.status === "QUESTION" ? this.deadlineAt : null,
      answeredCount: this.answeredCount(),
      playerCount: this.players.size,
    };
  }

  /** Вопрос без isCorrect: правильный ответ не покидает сервер до фазы REVEAL */
  private publicQuestion(question: RuntimeQuestion): PublicQuestion {
    return {
      id: question.id,
      number: this.currentIndex + 1,
      total: this.questions.length,
      type: question.type,
      text: question.text,
      imageUrl: question.imageUrl,
      timeLimitSec: question.timeLimitSec,
      basePoints: question.basePoints,
      options: question.options.map((option) => ({
        id: option.id,
        text: question.type === "TEXT" ? "" : option.text,
        imageUrl: option.imageUrl,
      })),
    };
  }

  private lobbyPlayers(): LobbyPlayer[] {
    return [...this.players.values()].map((player) => ({
      participantId: player.participantId,
      nickname: player.nickname,
      connected: player.connected,
    }));
  }

  private leaderboard(): LeaderboardRow[] {
    const sorted = [...this.players.values()].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.nickname.localeCompare(b.nickname, "ru");
    });

    return sorted.map((player, index) => {
      const place = index + 1;
      return {
        participantId: player.participantId,
        place,
        nickname: player.nickname,
        score: player.score,
        // Плюс — поднялся: место с большим номером хуже
        delta: player.lastPlace === 0 ? 0 : player.lastPlace - place,
      };
    });
  }

  private placeMap(): Map<string, number> {
    return new Map(
      this.leaderboard().map((row) => [row.participantId, row.place]),
    );
  }

  private tally(question: RuntimeQuestion): OptionTally[] {
    const counts = new Map<string, number>();

    for (const player of this.players.values()) {
      const answer = player.answers.get(question.id);
      if (!answer) continue;
      for (const id of answer.optionIds) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }

    return question.options.map((option) => ({
      optionId: option.id,
      count: counts.get(option.id) ?? 0,
      isCorrect: option.isCorrect,
    }));
  }

  private answeredCount(): number {
    if (this.status !== "QUESTION" && this.status !== "REVEAL") return 0;
    const questionId = this.currentQuestion.id;
    return [...this.players.values()].filter((player) =>
      player.answers.has(questionId),
    ).length;
  }

  private get currentQuestion(): RuntimeQuestion {
    return this.questions[this.currentIndex];
  }

  private clearTimers(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.closeTimer = null;
    this.tickTimer = null;
  }

  /** Комната снята с игры — таймеры не должны пережить процесс выгрузки */
  dispose(): void {
    this.clearTimers();
  }

  // ─────────────────────────── Запись в БД ───────────────────────────

  private persistStatus(): void {
    void prisma.gameSession
      .update({
        where: { id: this.sessionId },
        data: {
          status: this.status,
          currentQuestionIndex: this.currentIndex,
          questionStartedAt: this.questionStartedAt
            ? new Date(this.questionStartedAt)
            : null,
        },
      })
      .catch(reportDbError);
  }

  private async persistAnswer(
    player: RuntimePlayer,
    questionId: string,
    record: RecordedAnswer,
  ): Promise<void> {
    // create, а не upsert: уникальный индекс (participantId, questionId) —
    // это и есть защита от двойного начисления. Гонка двух запросов
    // упрётся в базу, а не в проверку в памяти.
    await prisma.answer.create({
      data: {
        participantId: player.participantId,
        questionId,
        textAnswer: record.text,
        isCorrect: record.isCorrect,
        pointsAwarded: record.pointsAwarded,
        responseTimeMs: record.responseTimeMs,
        selections: {
          create: record.optionIds.map((optionId) => ({ optionId })),
        },
      },
    });
  }

  private async persistScores(): Promise<void> {
    await prisma.$transaction(
      [...this.players.values()].map((player) =>
        prisma.participant.update({
          where: { id: player.participantId },
          data: { score: player.score, isConnected: player.connected },
        }),
      ),
    );
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function reportDbError(error: unknown): void {
  // Ошибка записи не должна ронять игру: партия важнее статистики,
  // участники не виноваты, что база не ответила
  console.error("[game] не удалось записать в базу:", error);
}
