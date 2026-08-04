"use client";

import { io, type Socket } from "socket.io-client";
import {
  SOCKET_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "./socket-events";

// Обратите внимание на порядок дженериков: у клиента он зеркальный к серверному.
export type QuizSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: QuizSocket | null = null;

/**
 * Одно соединение на вкладку. Переход между экранами не должен плодить сокеты,
 * иначе участник окажется в комнате несколько раз.
 */
export function getSocket(): QuizSocket {
  socket ??= io({
    path: SOCKET_PATH,
    // Сразу websocket: на мобильных сетях лишний апгрейд с polling тормозит старт.
    transports: ["websocket", "polling"],
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });

  return socket;
}
