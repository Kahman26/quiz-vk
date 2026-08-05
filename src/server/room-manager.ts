import type { Server } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/lib/socket-events";
import { prisma } from "@/lib/prisma";
import {
  GameSession,
  type RuntimeQuestion,
  type RuntimeSettings,
} from "./game-session";

/**
 * Реестр активных комнат. Одна инстанция процесса — одна карта в памяти.
 * При переходе на несколько инстанций сюда добавится Redis-адаптер Socket.IO,
 * а интерфейс останется прежним.
 */

const byCode = new Map<string, GameSession>();
const bySessionId = new Map<string, GameSession>();

/** Сколько держим завершённую игру в памяти, чтобы опоздавшие увидели итоги */
const KEEP_FINISHED_MS = 30 * 60 * 1000;

type Io = Server<ClientToServerEvents, ServerToClientEvents>;

export function getRoomByCode(code: string): GameSession | undefined {
  return byCode.get(code.trim());
}

export function getRoomBySessionId(sessionId: string): GameSession | undefined {
  return bySessionId.get(sessionId);
}

/**
 * Поднимает комнату из БД, если её нет в памяти. Нужно после перезапуска
 * процесса: сессия в базе есть, а комнаты уже нет, и ведущий должен
 * иметь возможность вернуться в неё, а не начинать заново.
 */
export async function ensureRoom(
  io: Io,
  code: string,
): Promise<GameSession | null> {
  const existing = byCode.get(code);
  if (existing) return existing;

  const session = await prisma.gameSession.findUnique({
    where: { code },
    include: { quiz: { select: { title: true } } },
  });

  if (!session || session.status === "FINISHED") return null;

  const snapshot = session.quizSnapshot as unknown as {
    questions: RuntimeQuestion[];
    settings: RuntimeSettings;
  };

  const room = new GameSession({
    io,
    sessionId: session.id,
    code: session.code,
    quizTitle: session.quiz.title,
    hostUserId: session.hostId,
    questions: snapshot.questions,
    settings: snapshot.settings,
  });

  register(room);
  return room;
}

export function register(room: GameSession): void {
  byCode.set(room.code, room);
  bySessionId.set(room.sessionId, room);
}

export function forget(room: GameSession): void {
  room.dispose();
  byCode.delete(room.code);
  bySessionId.delete(room.sessionId);
}

/** Генерация свободного кода. Проверяем и память, и базу: код уникален глобально. */
export async function generateRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const code = String(Math.floor(100_000 + Math.random() * 900_000));

    if (byCode.has(code)) continue;
    const taken = await prisma.gameSession.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!taken) return code;
  }

  throw new Error("Не удалось подобрать свободный код комнаты");
}

/** Периодическая уборка завершённых комнат, чтобы память не росла бесконечно */
export function startRoomCleanup(): NodeJS.Timeout {
  const timer = setInterval(
    () => {
      const now = Date.now();
      for (const room of [...byCode.values()]) {
        if (
          room.finishedAt !== null &&
          now - room.finishedAt > KEEP_FINISHED_MS
        ) {
          forget(room);
        }
      }
    },
    5 * 60 * 1000,
  );

  timer.unref();
  return timer;
}
