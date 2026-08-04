import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import {
  SOCKET_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "@/lib/socket-events";

export type QuizIoServer = Server<ClientToServerEvents, ServerToClientEvents>;

export function createIoServer(httpServer: HttpServer): QuizIoServer {
  // CORS не настраиваем намеренно: сокет живёт на том же origin, что и Next.
  const io: QuizIoServer = new Server(httpServer, {
    path: SOCKET_PATH,
    // Участники играют с телефонов — соединение рвётся при блокировке экрана
    // и переключении сети. Даём запас перед тем, как считать игрока отключившимся.
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  io.on("connection", (socket) => {
    socket.on("health:ping", ({ roundTripId }) => {
      socket.emit("health:pong", { serverTime: Date.now(), roundTripId });
    });
  });

  return io;
}
