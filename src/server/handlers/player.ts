import { randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { GAME_ERRORS } from "@/lib/game-types";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/lib/socket-events";
import type { SocketData } from "../io";
import { ensureRoom, getRoomByCode } from "../room-manager";

type Io = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export function registerPlayerHandlers(io: Io, socket: GameSocket): void {
  // Через сокет коды перебираются ещё дешевле, чем по HTTP: соединение уже
  // открыто, и каждая попытка — один пакет. Ограничиваем по адресу соединения.
  const address = socket.handshake.address;

  socket.on("player:join", async ({ code, nickname }, ack) => {
    const limit = rateLimit(`socket-join:${address}`, 15, 60 * 1000);
    if (!limit.allowed) {
      ack({
        ok: false,
        error: `Слишком много попыток. Повторите через ${limit.retryAfterSec} с`,
      });
      return;
    }

    const room = await ensureRoom(io, code);

    if (!room) {
      ack({ ok: false, error: GAME_ERRORS.ROOM_NOT_FOUND });
      return;
    }

    // Присоединиться можно только до старта: иначе вошедший в середине
    // получил бы ноль баллов и заведомо проигранную игру
    if (!room.isJoinable) {
      ack({ ok: false, error: GAME_ERRORS.ROOM_STARTED });
      return;
    }

    if (!room.guestsAllowed && !socket.data.user) {
      ack({ ok: false, error: GAME_ERRORS.GUESTS_FORBIDDEN });
      return;
    }

    // Совпадение имён не блокирует вход, а разводится цифрой: два «Ивана»
    // в лидерборде читаются хуже, чем «Иван» и «Иван 2»
    const finalNickname = room.resolveNickname(nickname);
    const resumeToken = randomUUID();

    const participant = await prisma.participant.create({
      data: {
        sessionId: room.sessionId,
        userId: socket.data.user?.userId ?? null,
        nickname: finalNickname,
      },
      select: { id: true },
    });

    room.addPlayer({
      participantId: participant.id,
      userId: socket.data.user?.userId ?? null,
      nickname: finalNickname,
      resumeToken,
      socketId: socket.id,
    });

    socket.data.roomCode = room.code;
    socket.data.participantId = participant.id;
    await socket.join(`game:${room.sessionId}`);

    room.sendStateTo(socket.id);
    ack({
      ok: true,
      participantId: participant.id,
      resumeToken,
      nickname: finalNickname,
    });
  });

  socket.on(
    "player:resume",
    async ({ code, participantId, resumeToken }, ack) => {
      const room = await ensureRoom(io, code);

      if (!room) {
        ack({ ok: false, error: GAME_ERRORS.ROOM_NOT_FOUND });
        return;
      }

      const player = room.resumePlayer(participantId, resumeToken, socket.id);
      if (!player) {
        ack({ ok: false, error: GAME_ERRORS.RESUME_FAILED });
        return;
      }

      socket.data.roomCode = room.code;
      socket.data.participantId = participantId;
      await socket.join(`game:${room.sessionId}`);

      // Состояние отправляем целиком: вернувшийся посреди вопроса должен
      // увидеть сам вопрос и остаток времени, а не ждать следующего
      room.sendStateTo(socket.id);
      ack({ ok: true, participantId, resumeToken, nickname: player.nickname });
    },
  );

  socket.on("player:answer", ({ questionId, optionIds, text }, ack) => {
    const { roomCode, participantId } = socket.data;

    if (!roomCode || !participantId) {
      ack({ ok: false, error: "Вы не участвуете в игре" });
      return;
    }

    // Повторный ответ и так отклоняется по существу, но поток событий
    // от скрипта нагружал бы игровой цикл всех участников комнаты
    const limit = rateLimit(`socket-answer:${participantId}`, 30, 60 * 1000);
    if (!limit.allowed) {
      ack({ ok: false, error: "Слишком часто" });
      return;
    }

    const room = getRoomByCode(roomCode);
    if (!room) {
      ack({ ok: false, error: GAME_ERRORS.ROOM_NOT_FOUND });
      return;
    }

    const result = room.submitAnswer({
      participantId,
      questionId,
      optionIds: Array.isArray(optionIds) ? optionIds.slice(0, 10) : [],
      text: typeof text === "string" ? text.slice(0, 200) : undefined,
    });

    ack(result.ok ? { ok: true } : { ok: false, error: result.error });
  });
}
