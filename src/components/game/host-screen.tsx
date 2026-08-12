"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useGame } from "@/hooks/use-game";
import { cn } from "@/lib/cn";
import { getSocket } from "@/lib/socket-client";
import { LeaderboardList } from "./leaderboard-list";
import { Podium } from "./podium";
import { ANSWER_COLORS, ShapeIcon } from "./shape-icon";
import { TimerBar } from "./timer-bar";
import { useTimerSound } from "./use-timer-sound";

/**
 * Экран ведущего. Выводится на проектор и читается с расстояния, поэтому
 * всё крупно, а управление собрано внизу справа — подальше от контента,
 * чтобы курсор не перекрывал вопрос.
 *
 * Ключевое: до фазы REVEAL на экране нет никаких признаков правильного
 * ответа. Ведущий часто стоит спиной к экрану, а участники смотрят прямо
 * на него. Во время вопроса виден только счётчик ответивших — распределение
 * по вариантам выдало бы популярный ответ тем, кто ещё не ответил.
 */
export function HostScreen({
  code,
  sessionId,
  qrDataUrl,
}: {
  code: string;
  sessionId: string;
  qrDataUrl: string;
}) {
  const game = useGame();
  const [joinError, setJoinError] = useState<string | null>(null);
  const joined = useRef(false);
  const { play, muted, toggleMute } = useTimerSound();

  useEffect(() => {
    if (!game.connected || joined.current) return;
    joined.current = true;

    getSocket().emit("host:join", { code }, (result) => {
      if (!result.ok) setJoinError(result.error ?? "Не удалось открыть игру");
    });
  }, [game.connected, code]);

  // Переподключение возвращает ведущего в ту же комнату: сокет получил новый id,
  // и без повторного host:join он остался бы без управления
  useEffect(() => {
    if (!game.connected) joined.current = false;
  }, [game.connected]);

  const status = game.session?.status ?? "LOBBY";
  const seconds = Math.ceil(game.remainingMs / 1000);

  useEffect(() => {
    if (status === "QUESTION" && seconds > 0 && seconds <= 3) play("tick");
  }, [status, seconds, play]);

  useEffect(() => {
    if (game.reveal) play("reveal");
  }, [game.reveal, play]);

  if (joinError) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <Card className="max-w-md text-center">
          <h1 className="text-2xl">Игра недоступна</h1>
          <p className="text-muted-foreground mt-3">{joinError}</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col p-6 lg:p-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-display text-primary text-xl">QuizVK</span>
          {game.session && (
            <span className="border-border bg-surface text-muted-foreground rounded-full border px-3 py-1 text-sm font-semibold">
              {game.session.quizTitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!game.connected && (
            <span className="bg-destructive/12 text-destructive rounded-full px-3 py-1 text-sm font-semibold">
              Нет соединения
            </span>
          )}
          <button
            onClick={toggleMute}
            className="text-muted-foreground hover:bg-foreground/5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200"
          >
            {muted ? "Включить звук" : "Выключить звук"}
          </button>
        </div>
      </header>

      {status === "LOBBY" && (
        <LobbySection
          code={code}
          qrDataUrl={qrDataUrl}
          players={game.players}
        />
      )}

      {(status === "QUESTION" || status === "REVEAL") && game.question && (
        <section className="flex flex-1 flex-col">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <span className="tabular border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold">
              Вопрос {game.question.number} из {game.question.total}
            </span>

            <div className="flex items-center gap-4">
              <span className="tabular border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold">
                Ответили {game.answeredCount} из {game.playerCount}
              </span>
              {status === "QUESTION" && (
                <span
                  className={cn(
                    "font-display tabular text-4xl",
                    seconds <= 5 ? "text-destructive" : "text-primary",
                  )}
                >
                  {seconds}
                </span>
              )}
            </div>
          </div>

          <TimerBar
            remainingMs={game.remainingMs}
            totalSec={game.question.timeLimitSec}
            className="mb-8"
          />

          <h1 className="text-center text-3xl leading-tight text-balance lg:text-5xl">
            {game.question.text}
          </h1>

          {game.question.imageUrl && (
            <div className="mt-6 flex justify-center">
              {/* Картинка вписывается целиком: кадрирование могло бы срезать
                  существенную для ответа деталь */}
              <Image
                src={game.question.imageUrl}
                alt=""
                width={640}
                height={360}
                unoptimized
                className="border-border max-h-[32vh] w-auto rounded-[--radius-card] border object-contain"
              />
            </div>
          )}

          {game.question.type === "TEXT" ? (
            <p className="text-muted-foreground mt-10 text-center text-xl">
              Участники вводят ответ на своих устройствах
            </p>
          ) : (
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {game.question.options.map((option, index) => {
                const tally = game.reveal?.distribution.find(
                  (item) => item.optionId === option.id,
                );
                const isCorrect = game.reveal?.correctOptionIds.includes(
                  option.id,
                );

                return (
                  <div
                    key={option.id}
                    className={cn(
                      "shadow-card flex items-center gap-4 rounded-[--radius-card] p-5 text-white transition-opacity duration-300",
                      // До раскрытия все варианты равны: подсветка правильного
                      // выдала бы ответ участникам, которые смотрят на экран
                      game.reveal && !isCorrect && "opacity-40",
                    )}
                    style={{ background: ANSWER_COLORS[index] }}
                  >
                    <ShapeIcon index={index} size={36} className="flex-none" />
                    <span className="flex-1 text-lg font-semibold lg:text-xl">
                      {option.text}
                    </span>

                    {game.reveal && (
                      <span className="flex items-center gap-2">
                        {isCorrect && (
                          <span className="rounded-full bg-white/25 px-3 py-1 text-sm font-bold">
                            верно
                          </span>
                        )}
                        <span className="tabular text-2xl font-bold">
                          {tally?.count ?? 0}
                        </span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {game.reveal && game.question.type === "TEXT" && (
            <p className="mt-8 text-center text-2xl font-bold">
              Верный ответ: {game.reveal.acceptedTexts[0]}
            </p>
          )}
        </section>
      )}

      {status === "LEADERBOARD" && (
        <section className="flex-1">
          <h1 className="mb-2 text-center text-3xl">
            После {game.session?.questionNumber} вопроса
          </h1>
          <p className="text-muted-foreground mb-8 text-center">
            Осталось{" "}
            <span className="tabular">
              {(game.session?.totalQuestions ?? 0) -
                (game.session?.questionNumber ?? 0)}
            </span>
          </p>
          <div className="mx-auto max-w-2xl">
            <LeaderboardList rows={game.rows} />
          </div>
        </section>
      )}

      {game.finished && (
        <section className="flex-1">
          <h1 className="mb-10 text-center text-4xl">
            {game.session?.quizTitle} — итоги
          </h1>
          <Podium rows={game.rows} />
          {game.rows.length > 3 && (
            <div className="mx-auto mt-10 max-w-2xl">
              <LeaderboardList rows={game.rows.slice(3)} compact />
            </div>
          )}

          {/* Выгрузка доступна прямо с экрана итогов, а не только из истории:
              результаты чаще всего нужны сразу после игры */}
          <div className="mt-10 flex justify-center gap-3">
            <a
              href={`/api/sessions/${sessionId}/export`}
              className="border-primary text-primary min-h-11 rounded-[--radius-field] border-2 px-6 py-3 font-semibold"
            >
              Скачать результаты
            </a>
            <Link
              href={`/organizer/session/${sessionId}`}
              className="text-muted-foreground hover:bg-foreground/5 min-h-11 rounded-[--radius-field] px-6 py-3 font-semibold transition-colors duration-200"
            >
              Подробный отчёт
            </Link>
          </div>
        </section>
      )}

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => getSocket().emit("host:end")}>
          Завершить игру
        </Button>

        <div className="flex gap-3">
          {status === "QUESTION" && (
            <Button
              variant="secondary"
              onClick={() => getSocket().emit("host:skip")}
            >
              Закрыть приём ответов
            </Button>
          )}
          {status === "LOBBY" && (
            <Button
              variant="accent"
              size="lg"
              disabled={game.players.length === 0}
              title={game.players.length === 0 ? "Ждём участников" : undefined}
              onClick={() => {
                play("start");
                getSocket().emit("host:start");
              }}
            >
              Начать игру
            </Button>
          )}
          {(status === "REVEAL" || status === "LEADERBOARD") && (
            <Button
              variant="accent"
              size="lg"
              onClick={() => getSocket().emit("host:next")}
            >
              Дальше
            </Button>
          )}
        </div>
      </footer>
    </main>
  );
}

function LobbySection({
  code,
  qrDataUrl,
  players,
}: {
  code: string;
  qrDataUrl: string;
  players: { participantId: string; nickname: string; connected: boolean }[];
}) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center text-center">
      <p className="text-muted-foreground text-lg">
        Откройте сайт и введите код
      </p>
      {/* Код — крупнейший элемент экрана: его читают с задних рядов */}
      <p className="font-display tabular my-4 text-7xl tracking-[0.12em] lg:text-8xl">
        {code.slice(0, 3)} {code.slice(3)}
      </p>

      {/* QR рядом с кодом: набирать шесть цифр с телефона долго и с ошибками */}
      <Image
        src={qrDataUrl}
        alt={`QR-код для входа в комнату ${code}`}
        width={168}
        height={168}
        unoptimized
        className="border-surface shadow-card rounded-[--radius-card] border-8"
      />

      <p className="tabular mt-8 text-lg font-semibold">
        Подключились: {players.length}
      </p>

      <div className="mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
        {players.map((player) => (
          <span
            key={player.participantId}
            className={cn(
              "animate-pop border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold",
              !player.connected && "opacity-50",
            )}
          >
            {player.nickname}
          </span>
        ))}
      </div>
    </section>
  );
}
