/**
 * Контракт событий Socket.IO — один на сервер и клиент.
 * Если изменить сигнатуру здесь, TypeScript подсветит все разошедшиеся обработчики.
 *
 * Пока только health-check. Полный набор игровых событий (host:*, player:*,
 * question:*, leaderboard:*) появится на этапе 5 — см. ROADMAP.md, раздел 4.
 */

/** Отдельный путь, чтобы сокет не конфликтовал с внутренними роутами Next. */
export const SOCKET_PATH = "/api/socket";

export interface ServerToClientEvents {
  "health:pong": (payload: {
    serverTime: number;
    roundTripId: string;
    /** Кем сервер видит это соединение. null — гость. Определяется по куке сессии. */
    viewer: { name: string; role: "ORGANIZER" | "PARTICIPANT" } | null;
  }) => void;
}

export interface ClientToServerEvents {
  "health:ping": (payload: { roundTripId: string }) => void;
}
