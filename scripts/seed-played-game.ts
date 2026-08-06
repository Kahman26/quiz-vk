/**
 * Разыгрывает партию целиком и оставляет её в базе — нужна для проверки
 * отчёта и выгрузки на реальных данных, а не на выдуманных строках.
 *
 * Запуск: npx tsx scripts/seed-played-game.ts (сервер должен быть запущен)
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { io, type Socket } from "socket.io-client";
import { PrismaClient } from "../src/generated/prisma/client";
import { SOCKET_PATH } from "../src/lib/socket-events";

const BASE = `http://localhost:${process.env.PORT ?? 3000}`;
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const opened: Socket[] = [];

function once<T>(socket: Socket, event: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`нет события ${event}`)),
      timeoutMs,
    );
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function ask<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`нет подтверждения ${event}`)),
      8000,
    );
    socket.emit(event, payload, (result: T) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

async function connect(cookie?: string): Promise<Socket> {
  const socket = io(BASE, {
    path: SOCKET_PATH,
    transports: ["websocket"],
    extraHeaders: cookie ? { Cookie: cookie } : undefined,
  });
  opened.push(socket);
  await once(socket, "connect", 6000);
  return socket;
}

async function login(email: string): Promise<string> {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "demo1234" }),
  });
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("quizvk_session="));
  if (!raw) throw new Error(`не вошли как ${email}`);
  return raw.split(";")[0];
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const organizer = await prisma.user.findUniqueOrThrow({
    where: { email: "organizer@quizvk.demo" },
  });
  const quiz = await prisma.quiz.findFirstOrThrow({
    where: { ownerId: organizer.id, title: "Древний Рим" },
    include: {
      questions: {
        orderBy: { order: "asc" },
        include: { options: { orderBy: { order: "asc" } } },
      },
    },
  });

  // Пять вопросов, включая множественный выбор и свободный ввод: отчёт
  // должен корректно показать все типы
  const questions = quiz.questions.slice(0, 5).map((question) => ({
    id: question.id,
    type: question.type,
    text: question.text,
    imageUrl: question.imageUrl,
    timeLimitSec: 8,
    basePoints: question.basePoints,
    options: question.options.map((option) => ({
      id: option.id,
      text: option.text,
      imageUrl: option.imageUrl,
      isCorrect: option.isCorrect,
    })),
  }));

  const code = String(Math.floor(100_000 + Math.random() * 900_000));
  const session = await prisma.gameSession.create({
    data: {
      quizId: quiz.id,
      hostId: organizer.id,
      code,
      status: "LOBBY",
      quizSnapshot: {
        questions,
        settings: {
          allowGuests: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          showLeaderboardBetweenQuestions: false,
          pointsMode: "STANDARD",
        },
      },
    },
  });

  const host = await connect(await login("organizer@quizvk.demo"));
  await ask(host, "host:join", { code });

  // Двое залогинены, один гость — в отчёте гость помечается отдельно
  const players: { socket: Socket; nickname: string }[] = [];
  for (const [nickname, email] of [
    ["Пётр", "petr@quizvk.demo"],
    ["Мария", "maria@quizvk.demo"],
    ["Гость", null],
  ] as [string, string | null][]) {
    const socket = await connect(email ? await login(email) : undefined);
    await ask(socket, "player:join", { code, nickname });
    players.push({ socket, nickname });
  }

  // Каждая подписка ставится до действия, которое вызывает событие: сервер
  // отвечает мгновенно, и обратный порядок гарантированно теряет событие
  let shown = once<{ question: { id: string; type: string } }>(
    host,
    "question:show",
  );
  host.emit("host:start");

  for (let index = 0; index < questions.length; index += 1) {
    const current = await shown;
    const question = questions[index];
    const correct = question.options.filter((option) => option.isCorrect);
    const wrong = question.options.find((option) => !option.isCorrect);

    // Разные исходы, чтобы в отчёте были и верные, и неверные, и пропуски
    const plans: (() => Promise<unknown>)[] = [
      // Пётр отвечает верно и быстро
      () =>
        ask(players[0].socket, "player:answer", {
          questionId: current.question.id,
          optionIds: question.type === "TEXT" ? [] : correct.map((o) => o.id),
          text: question.type === "TEXT" ? correct[0].text : undefined,
        }),
      // Мария — верно, но не полностью на множественном выборе
      () =>
        ask(players[1].socket, "player:answer", {
          questionId: current.question.id,
          optionIds:
            question.type === "TEXT"
              ? []
              : question.type === "MULTIPLE"
                ? [correct[0].id]
                : correct.map((o) => o.id),
          text: question.type === "TEXT" ? correct[0].text : undefined,
        }),
      // Гость на каждом втором вопросе ошибается, на третьем молчит
      () =>
        index % 3 === 2
          ? Promise.resolve()
          : ask(players[2].socket, "player:answer", {
              questionId: current.question.id,
              optionIds:
                question.type === "TEXT" ? [] : wrong ? [wrong.id] : [],
              text: question.type === "TEXT" ? "неверный ответ" : undefined,
            }),
    ];

    // Подписываемся до отправки ответов: когда отвечают все, вопрос
    // закрывается мгновенно и событие успевает уйти раньше подписки
    const revealed = once(host, "question:reveal", 12_000);

    await wait(400);
    await plans[0]();
    await wait(700);
    await plans[1]();
    await wait(500);
    await plans[2]();

    // Ждём закрытия вопроса: либо все ответили, либо таймаут
    await revealed;
    await wait(200);

    const isLast = index === questions.length - 1;
    if (!isLast) shown = once(host, "question:show");
    host.emit("host:next");
    await wait(300);
  }

  // Последний host:next уже отправлен в цикле — финал мог наступить до подписки
  const finished = once(host, "session:finished", 4000).catch(() => null);
  host.emit("host:end");
  await finished;
  await wait(1500);

  console.log("сессия:", session.id);
  console.log("код:", code);
  console.log(`отчёт: ${BASE}/organizer/session/${session.id}`);
  console.log(`выгрузка: ${BASE}/api/sessions/${session.id}/export`);
}

main()
  .catch((error) => {
    console.error("не удалось разыграть партию:", error.message ?? error);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const socket of opened) socket.close();
    await prisma.$disconnect();
  });
