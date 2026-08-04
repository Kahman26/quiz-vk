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

/** Что сервер знает о соединении. Гость — это `user: null`, а не отказ в подключении. */
export interface SocketData {
  user: SessionPayload | null;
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
   * Права проверяются на каждом событии отдельно (этап 5).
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
  });

  return io;
}
