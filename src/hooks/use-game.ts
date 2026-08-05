"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LeaderboardRow,
  LobbyPlayer,
  PersonalResult,
  PublicQuestion,
  QuestionReveal,
  SessionState,
} from "@/lib/game-types";
import { getSocket } from "@/lib/socket-client";

/**
 * Состояние игры на клиенте. Здесь нет ни одного решения об игре — только
 * отражение того, что прислал сервер. Единственный локальный расчёт — остаток
 * времени между тиками, и тот привязан к серверному дедлайну.
 */

export interface GameState {
  connected: boolean;
  session: SessionState | null;
  players: LobbyPlayer[];
  question: PublicQuestion | null;
  remainingMs: number;
  answeredCount: number;
  playerCount: number;
  reveal: QuestionReveal | null;
  personal: PersonalResult | null;
  rows: LeaderboardRow[];
  you: LeaderboardRow | null;
  finished: boolean;
  hostConnected: boolean;
  error: string | null;
}

const EMPTY: GameState = {
  connected: false,
  session: null,
  players: [],
  question: null,
  remainingMs: 0,
  answeredCount: 0,
  playerCount: 0,
  reveal: null,
  personal: null,
  rows: [],
  you: null,
  finished: false,
  hostConnected: true,
  error: null,
};

export function useGame() {
  const [state, setState] = useState<GameState>(EMPTY);

  /**
   * Расхождение часов клиента и сервера. Без поправки участник со сбитыми
   * часами увидел бы неверный остаток времени — вплоть до нуля на живом вопросе.
   */
  const clockOffset = useRef(0);
  const deadlineAt = useRef<number | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const patch = (next: Partial<GameState>) =>
      setState((current) => ({ ...current, ...next }));

    const onConnect = () => patch({ connected: true, error: null });
    const onDisconnect = () => patch({ connected: false });

    const onState = (session: SessionState) => {
      clockOffset.current = session.serverNow - Date.now();
      deadlineAt.current = session.deadlineAt;

      patch({
        session,
        question: session.question,
        answeredCount: session.answeredCount,
        playerCount: session.playerCount,
        finished: session.status === "FINISHED",
        // Новый вопрос обнуляет то, что относилось к прошлому. В остальных
        // фазах эти поля не трогаем: иначе экран результатов терял бы данные.
        ...(session.status === "QUESTION"
          ? { reveal: null, personal: null }
          : {}),
      });
    };

    const onLobby = ({ players }: { players: LobbyPlayer[] }) =>
      patch({ players });

    const onShow = ({
      question,
      serverNow,
      deadlineAt: deadline,
    }: {
      question: PublicQuestion;
      serverNow: number;
      deadlineAt: number;
    }) => {
      clockOffset.current = serverNow - Date.now();
      deadlineAt.current = deadline;

      patch({
        question,
        reveal: null,
        personal: null,
        remainingMs: Math.max(0, deadline - serverNow),
      });
    };

    const onTick = ({
      remainingMs,
      answeredCount,
      playerCount,
    }: {
      remainingMs: number;
      answeredCount: number;
      playerCount: number;
    }) => patch({ remainingMs, answeredCount, playerCount });

    const onReveal = (reveal: QuestionReveal) => {
      deadlineAt.current = null;
      patch({ reveal, remainingMs: 0, answeredCount: reveal.answeredCount });
    };

    const onPersonal = (personal: PersonalResult) => patch({ personal });

    const onLeaderboard = ({
      rows,
      you,
    }: {
      rows: LeaderboardRow[];
      you: LeaderboardRow | null;
    }) => patch({ rows, you });

    const onFinished = ({
      rows,
      you,
    }: {
      rows: LeaderboardRow[];
      you: LeaderboardRow | null;
    }) => patch({ rows, you, finished: true });

    const onHostPresence = ({ connected }: { connected: boolean }) =>
      patch({ hostConnected: connected });

    const onError = ({ message }: { message: string }) =>
      patch({ error: message });

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("session:state", onState);
    socket.on("lobby:players", onLobby);
    socket.on("question:show", onShow);
    socket.on("question:tick", onTick);
    socket.on("question:reveal", onReveal);
    socket.on("question:result", onPersonal);
    socket.on("leaderboard:update", onLeaderboard);
    socket.on("session:finished", onFinished);
    socket.on("host:presence", onHostPresence);
    socket.on("game:error", onError);

    if (socket.connected) onConnect();

    // Между тиками сервера остаток пересчитываем сами, иначе полоса таймера
    // дёргается раз в секунду вместо плавного движения
    const smooth = setInterval(() => {
      if (deadlineAt.current === null) return;
      const now = Date.now() + clockOffset.current;
      setState((current) => ({
        ...current,
        remainingMs: Math.max(0, deadlineAt.current! - now),
      }));
    }, 100);

    return () => {
      clearInterval(smooth);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("session:state", onState);
      socket.off("lobby:players", onLobby);
      socket.off("question:show", onShow);
      socket.off("question:tick", onTick);
      socket.off("question:reveal", onReveal);
      socket.off("question:result", onPersonal);
      socket.off("leaderboard:update", onLeaderboard);
      socket.off("session:finished", onFinished);
      socket.off("host:presence", onHostPresence);
      socket.off("game:error", onError);
    };
  }, []);

  const clearError = useCallback(() => {
    setState((current) => ({ ...current, error: null }));
  }, []);

  return { ...state, clearError };
}
