"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { useGame } from "@/hooks/use-game";
import { cn } from "@/lib/cn";
import { getSocket } from "@/lib/socket-client";
import { LeaderboardList } from "./leaderboard-list";
import { ANSWER_COLORS, ShapeIcon } from "./shape-icon";
import { TimerBar } from "./timer-bar";

/**
 * Экран участника. Играют с телефона, одной рукой, под таймер — всё,
 * что не помогает ответить за двадцать секунд, с экрана убрано.
 *
 * Плитки различаются цветом И формой: пара красный/зелёный неразличима
 * при дальтонизме, а участник ещё и сверяет свою плитку с экраном ведущего.
 * Текст вопроса сокращён до строки — полностью он крупно показан ведущим.
 */

interface StoredIdentity {
  participantId: string;
  resumeToken: string;
  nickname: string;
}

function storageKey(code: string) {
  return `quizvk:player:${code}`;
}

function readIdentity(code: string): StoredIdentity | null {
  try {
    const raw = localStorage.getItem(storageKey(code));
    return raw ? (JSON.parse(raw) as StoredIdentity) : null;
  } catch {
    return null;
  }
}

export function PlayerScreen({ code }: { code: string }) {
  const game = useGame();
  const [identity, setIdentity] = useState<StoredIdentity | null>(null);
  const [phase, setPhase] = useState<"checking" | "join" | "playing">(
    "checking",
  );
  const [nickname, setNickname] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const [picked, setPicked] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const resumeTried = useRef(false);

  // ── Возврат в игру ──
  // Личность лежит в localStorage: после перезагрузки вкладки участник
  // должен вернуться со своими баллами, а не начать заново.
  //
  // Попытку возврата делаем всегда, даже когда сохранённой личности нет:
  // так решение о переходе к форме имени принимается в одном месте —
  // в ответе сервера, а не двумя ветками с разной логикой.
  useEffect(() => {
    if (!game.connected || resumeTried.current) return;
    resumeTried.current = true;

    const stored = readIdentity(code);

    getSocket().emit(
      "player:resume",
      {
        code,
        participantId: stored?.participantId ?? "",
        resumeToken: stored?.resumeToken ?? "",
      },
      (result) => {
        if (result.ok && stored) {
          setIdentity(stored);
          setPhase("playing");
          return;
        }

        // Токена нет, он протух или игра другая — входим как новый участник
        localStorage.removeItem(storageKey(code));
        setPhase("join");
      },
    );
  }, [game.connected, code]);

  useEffect(() => {
    if (!game.connected) resumeTried.current = false;
  }, [game.connected]);

  // Новый вопрос — сбрасываем выбор. Сравнение в рендере, а не в эффекте:
  // иначе между сменой вопроса и сбросом успевает отрисоваться кадр,
  // где новые плитки уже показаны, но помечены выбором от прошлого вопроса.
  const questionId = game.question?.id ?? null;
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(
    questionId,
  );

  if (questionId !== lastQuestionId) {
    setLastQuestionId(questionId);
    setPicked([]);
    setTextAnswer("");
    setSubmitted(false);
  }

  const join = useCallback(() => {
    setPending(true);
    setJoinError(null);

    getSocket().emit("player:join", { code, nickname }, (result) => {
      setPending(false);

      if (!result.ok) {
        setJoinError(result.error ?? "Не удалось войти");
        return;
      }

      const stored: StoredIdentity = {
        participantId: result.participantId!,
        resumeToken: result.resumeToken!,
        nickname: result.nickname!,
      };

      localStorage.setItem(storageKey(code), JSON.stringify(stored));
      setIdentity(stored);
      setPhase("playing");
    });
  }, [code, nickname]);

  const send = useCallback(
    (optionIds: string[], text?: string) => {
      if (!game.question || submitted) return;

      // Подтверждаем нажатие сразу, не дожидаясь сервера: при задержке в сети
      // участник иначе жмёт второй раз, решив, что не попал
      setSubmitted(true);
      setPicked(optionIds);

      getSocket().emit(
        "player:answer",
        { questionId: game.question.id, optionIds, text },
        (result) => {
          // Расхождение с сервером — например, ответ не успел — обрабатываем
          // сменой состояния уже после, а не блокировкой заранее
          if (!result.ok) setSubmitted(false);
        },
      );
    },
    [game.question, submitted],
  );

  if (phase === "checking") {
    return <Centered>Подключаемся…</Centered>;
  }

  if (phase === "join") {
    return (
      <main className="mx-auto w-full max-w-md p-6 py-12">
        <p className="text-muted-foreground text-center text-sm">Комната</p>
        <p className="font-display tabular mb-8 text-center text-3xl tracking-[0.15em]">
          {code.slice(0, 3)} {code.slice(3)}
        </p>

        <Card>
          <h1 className="text-2xl">Как вас показывать?</h1>
          <p className="text-muted-foreground mt-2 mb-5 text-sm">
            Имя увидят ведущий и другие участники
          </p>

          <Field
            label="Никнейм"
            name="nickname"
            value={nickname}
            maxLength={20}
            onChange={(event) => setNickname(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && nickname.trim()) join();
            }}
            error={joinError ?? undefined}
            hint="До 20 символов"
          />

          <Button
            variant="accent"
            size="lg"
            block
            disabled={pending || nickname.trim().length === 0}
            onClick={join}
          >
            {pending ? "Входим…" : "Войти в игру"}
          </Button>
        </Card>
      </main>
    );
  }

  const status = game.session?.status ?? "LOBBY";

  if (!game.connected) {
    return (
      <Centered>
        <p className="font-display text-2xl">Переподключаемся…</p>
        <p className="text-muted-foreground mt-3 text-sm">
          Баллы сохранены. Как только связь вернётся, вы продолжите с текущего
          вопроса.
        </p>
      </Centered>
    );
  }

  if (game.finished) {
    return (
      <main className="mx-auto w-full max-w-md p-6 py-10">
        <p className="text-muted-foreground text-center text-sm">
          Ваш результат
        </p>
        <p className="font-display tabular text-center text-7xl">
          {game.you?.place ?? "—"}
        </p>
        <p className="text-muted-foreground mb-8 text-center">
          место из{" "}
          {game.rows.length > 0
            ? Math.max(...game.rows.map((r) => r.place))
            : "—"}
        </p>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm">Баллы</span>
            <span className="tabular font-bold">{game.you?.score ?? 0}</span>
          </div>
        </Card>

        {game.rows.length > 0 && (
          <div className="mt-8">
            <p className="text-muted-foreground mb-3 text-sm font-semibold">
              Лучшие
            </p>
            <LeaderboardList
              rows={game.rows}
              highlightId={identity?.participantId}
              compact
            />
          </div>
        )}
      </main>
    );
  }

  if (status === "LOBBY") {
    return (
      <Centered>
        <p className="text-muted-foreground text-sm">Вы в игре как</p>
        <p className="font-display my-3 text-3xl">{identity?.nickname}</p>
        <p className="text-muted-foreground">Ждём, когда ведущий начнёт</p>
        <p className="tabular text-muted-foreground mt-6 text-sm">
          Уже подключились: {game.players.length}
        </p>
      </Centered>
    );
  }

  if (status === "LEADERBOARD") {
    return (
      <main className="mx-auto w-full max-w-md p-6 py-8">
        <h1 className="mb-5 text-xl">
          После {game.session?.questionNumber} вопроса
        </h1>
        <LeaderboardList
          rows={game.rows}
          highlightId={identity?.participantId}
          compact
        />

        {game.you &&
          !game.rows.some(
            (row) => row.participantId === game.you?.participantId,
          ) && (
            <>
              <p className="text-muted-foreground mt-5 mb-2 text-sm">
                Вы сейчас
              </p>
              <LeaderboardList
                rows={[game.you]}
                highlightId={identity?.participantId}
                compact
              />
            </>
          )}
      </main>
    );
  }

  // Результат вопроса
  if (status === "REVEAL" && game.personal) {
    const { personal } = game;
    const missed = !personal.answered;
    // У вопроса с несколькими ответами возможен частичный зачёт: баллы
    // начислены, хотя ответ неполный. Без отдельного состояния экран
    // сказал бы «баллы не начислены» сразу после их начисления.
    const partial =
      personal.answered && !personal.isCorrect && personal.pointsAwarded > 0;
    const wrong = personal.answered && personal.pointsAwarded === 0;

    return (
      <main
        className={cn(
          "grid min-h-dvh place-items-center p-6 text-center",
          personal.isCorrect && "bg-success text-white",
          partial && "bg-accent text-on-accent",
          wrong && "bg-destructive text-white",
        )}
      >
        <div>
          {personal.isCorrect && (
            <>
              <p className="font-display text-4xl">Верно!</p>
              <p className="font-display tabular mt-3 text-5xl">
                + {personal.pointsAwarded}
              </p>
            </>
          )}

          {partial && (
            <>
              <p className="font-display text-4xl">Почти</p>
              <p className="font-display tabular mt-3 text-5xl">
                + {personal.pointsAwarded}
              </p>
              <p className="mt-3 opacity-80">Отмечены не все верные варианты</p>
            </>
          )}

          {wrong && (
            <>
              <p className="font-display text-4xl">Мимо</p>
              <p className="mt-3 opacity-90">
                Баллы за этот вопрос не начислены
              </p>
            </>
          )}

          {missed && (
            <>
              <span className="border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold">
                Время вышло
              </span>
              <p className="font-display mt-4 text-3xl">Не успели</p>
              <p className="text-muted-foreground mt-2">
                Ответ не был отправлен, баллы не начислены
              </p>
            </>
          )}

          <p
            className={cn(
              "mt-8 text-sm",
              missed ? "text-muted-foreground" : "opacity-80",
            )}
          >
            {personal.place} место ·{" "}
            <span className="tabular">{personal.score}</span> баллов
          </p>
        </div>
      </main>
    );
  }

  if (!game.question) return <Centered>Ждём вопрос…</Centered>;

  const isMultiple = game.question.type === "MULTIPLE";
  const isText = game.question.type === "TEXT";

  return (
    <main className="flex min-h-dvh flex-col p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="tabular border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold">
          {game.question.number} / {game.question.total}
        </span>

        {submitted ? (
          <span className="bg-success/15 text-success rounded-full px-3 py-1 text-sm font-semibold">
            Ответ принят
          </span>
        ) : (
          <span className="tabular border-border bg-surface rounded-full border px-3 py-1 text-sm font-semibold">
            {game.you ? `${game.you.place} место · ${game.you.score}` : "—"}
          </span>
        )}
      </div>

      <TimerBar
        remainingMs={game.remainingMs}
        totalSec={game.question.timeLimitSec}
        className="mb-3"
      />

      {/* Текст вопроса сокращён: полностью он крупно показан на экране ведущего */}
      <p className="mb-3 line-clamp-2 text-sm font-semibold">
        {game.question.text}
      </p>

      {game.question.imageUrl && (
        <Image
          src={game.question.imageUrl}
          alt=""
          width={400}
          height={200}
          unoptimized
          className="mb-3 max-h-32 w-full rounded-[--radius-field] object-contain"
        />
      )}

      {isText ? (
        <div className="flex flex-1 flex-col justify-center">
          <Field
            label="Ваш ответ"
            name="answer"
            value={textAnswer}
            disabled={submitted}
            onChange={(event) => setTextAnswer(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && textAnswer.trim())
                send([], textAnswer);
            }}
          />
          <Button
            variant="accent"
            size="lg"
            block
            disabled={submitted || textAnswer.trim().length === 0}
            onClick={() => send([], textAnswer)}
          >
            {submitted ? "Ответ принят" : "Ответить"}
          </Button>
        </div>
      ) : (
        <>
          <div className="grid flex-1 grid-cols-2 gap-3">
            {game.question.options.map((option, index) => {
              const chosen = picked.includes(option.id);

              return (
                <button
                  key={option.id}
                  disabled={submitted && !isMultiple}
                  onClick={() => {
                    if (isMultiple) {
                      setPicked((current) =>
                        current.includes(option.id)
                          ? current.filter((id) => id !== option.id)
                          : [...current, option.id],
                      );
                      return;
                    }
                    send([option.id]);
                  }}
                  className={cn(
                    "shadow-card flex min-h-[8rem] items-center gap-3 rounded-[--radius-card] p-4 text-left text-white transition-[opacity,transform] duration-200",
                    "active:scale-[0.97]",
                    submitted && !chosen && "opacity-40",
                    chosen && "outline-foreground outline-4 outline-offset-2",
                  )}
                  style={{ background: ANSWER_COLORS[index] }}
                >
                  <ShapeIcon index={index} size={32} className="flex-none" />
                  <span className="text-base font-semibold">{option.text}</span>
                </button>
              );
            })}
          </div>

          {isMultiple && (
            <Button
              variant="accent"
              size="lg"
              block
              className="mt-3"
              disabled={submitted || picked.length === 0}
              onClick={() => send(picked)}
            >
              {submitted ? "Ответ принят" : `Ответить (${picked.length})`}
            </Button>
          )}
        </>
      )}

      {!game.hostConnected && (
        <p className="bg-accent/20 mt-3 rounded-[--radius-field] p-3 text-center text-sm font-semibold">
          Ведущий переподключается — игра продолжается
        </p>
      )}
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm">{children}</div>
    </main>
  );
}
