import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import {
  readSessionCookie,
  verifySession,
  type SessionPayload,
} from "@/lib/auth/session";
import {
  SOCKET_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "@/lib/socket-events";
import { registerHostHandlers } from "./handlers/host";
import { registerPlayerHandlers } from "./handlers/player";
import { getRoomByCode, startRoomCleanup } from "./room-manager";

/**
 * Что сервер знает о соединении. Всё это ставится на сервере и клиентом
 * не переопределяется: иначе участник мог бы назваться ведущим.
 */
export interface SocketData {
  user: SessionPayload | null;
  roomCode?: string;
  participantId?: string;
  isHost?: boolean;
}

export type QuizIoServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export function createIoServer(httpServer: HttpServer): QuizIoServer {
  // CORS не настраиваем намеренно: сокет живёт на том же origin, что и Next.
  const io: QuizIoServer = new Server(httpServer, {
    path: SOCKET_PATH,
    // Участники играют с телефонов — соединение рвётся при блокировке экрана
    // и переключении сети. Даём запас перед тем, как считать игрока отключившимся.
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  /**
   * Личность определяется один раз, при подключении, по той же куке, что и в HTTP.
   * Клиент не присылает свой id — иначе любой участник мог бы назваться чужим.
   *
   * Подключение без сессии не отклоняем: к игре можно присоединиться гостем.
   */
  io.use(async (socket, next) => {
    const token = readSessionCookie(socket.handshake.headers.cookie);
    socket.data.user = await verifySession(token);
    next();
  });

  io.on("connection", (socket) => {
    socket.on("health:ping", ({ roundTripId }) => {
      socket.emit("health:pong", {
        serverTime: Date.now(),
        roundTripId,
        viewer: socket.data.user
          ? { name: socket.data.user.name, role: socket.data.user.role }
          : null,
      });
    });

    registerHostHandlers(io, socket);
    registerPlayerHandlers(io, socket);

    socket.on("disconnect", () => {
      // Отключение не выкидывает из игры: баллы и место сохраняются,
      // человек возвращается по resume-токену
      const room = socket.data.roomCode
        ? getRoomByCode(socket.data.roomCode)
        : undefined;
      room?.detachSocket(socket.id);
    });
  });

  startRoomCleanup();
  return io;
}
