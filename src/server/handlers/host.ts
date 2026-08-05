import type { Server, Socket } from "socket.io";
import { GAME_ERRORS } from "@/lib/game-types";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/lib/socket-events";
import type { GameSession } from "../game-session";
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

export function registerHostHandlers(io: Io, socket: GameSocket): void {
  socket.on("host:join", async ({ code }, ack) => {
    const room = await ensureRoom(io, code);

    if (!room) {
      ack({ ok: false, error: GAME_ERRORS.ROOM_NOT_FOUND });
      return;
    }

    // Ведущего определяем по сессии, а не по присланному id: иначе управление
    // игрой захватывалось бы отправкой одного события с чужим кодом комнаты
    if (!socket.data.user || socket.data.user.userId !== room.hostUserId) {
      ack({ ok: false, error: GAME_ERRORS.NOT_HOST });
      return;
    }

    socket.data.roomCode = room.code;
    socket.data.isHost = true;

    await socket.join(`game:${room.sessionId}`);
    await socket.join(`game:${room.sessionId}:host`);

    room.attachHost(socket.id);
    room.sendStateTo(socket.id);

    ack({ ok: true });
  });

  const command = (action: (room: GameSession) => boolean) => () => {
    const room = currentRoom(socket);
    if (!room) return;

    if (!action(room)) {
      socket.emit("game:error", { message: GAME_ERRORS.BAD_PHASE });
    }
  };

  socket.on(
    "host:start",
    command((room) => room.start()),
  );
  socket.on(
    "host:skip",
    command((room) => room.skip()),
  );
  socket.on(
    "host:next",
    command((room) => room.next()),
  );
  socket.on(
    "host:end",
    command((room) => room.end()),
  );
}

/**
 * Комната берётся из состояния сокета, а не из полезной нагрузки события.
 * Клиент не может выбрать, какой игрой управлять: привязка сделана один раз
 * при host:join, после проверки прав.
 */
function currentRoom(socket: GameSocket): GameSession | null {
  if (!socket.data.isHost || !socket.data.roomCode) {
    socket.emit("game:error", { message: GAME_ERRORS.NOT_HOST });
    return null;
  }

  const room = getRoomByCode(socket.data.roomCode);
  if (!room) {
    socket.emit("game:error", { message: GAME_ERRORS.ROOM_NOT_FOUND });
    return null;
  }

  return room;
}
