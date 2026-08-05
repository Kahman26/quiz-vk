/**
 * Сквозная проверка игрового движка без интерфейса.
 *
 * Поднимает ведущего и трёх участников на реальных сокетах и прогоняет
 * полную партию: лобби → вопросы → лидерборд → финал. По дороге проверяет
 * то, что ломается на демонстрации: подглядывание правильного ответа,
 * ответ после таймаута, двойная отправка, обрыв связи посреди вопроса.
 *
 * Запуск: npm run test:game (сервер должен быть запущен на PORT)
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { io, type Socket } from "socket.io-client";
import { PrismaClient } from "../src/generated/prisma/client";
import type {
  PersonalResult,
  QuestionReveal,
  SessionState,
} from "../src/lib/game-types";
import { SOCKET_PATH } from "../src/lib/socket-events";

const BASE = `http://localhost:${process.env.PORT ?? 3000}`;
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

let failures = 0;

function check(label: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    console.log(`  OK   ${label}`);
  } else {
    failures += 1;
    console.log(
      `  FAIL ${label}${detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`,
    );
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ждёт событие с таймаутом — иначе зависший тест выглядит как работающий */
function once<T>(socket: Socket, event: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Не дождались события ${event}`)),
      timeoutMs,
    );
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/**
 * Отправка с подтверждением. Свой таймаут обязателен: у socket.io подтверждения
 * бессрочные, и обработчик, упавший до вызова ack, вешает тест навсегда
 * вместо того, чтобы показать ошибку.
 */
function ask<T>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(new Error(`Сервер не подтвердил ${event} за ${timeoutMs} мс`)),
      timeoutMs,
    );
    socket.emit(event, payload, (result: T) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

interface Ack {
  ok: boolean;
  error?: string;
  participantId?: string;
  resumeToken?: string;
  nickname?: string;
}

async function login(email: string): Promise<string> {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "demo1234" }),
  });

  if (!response.ok) throw new Error(`Не удалось войти как ${email}`);
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("quizvk_session="));
  if (!raw) throw new Error("Сервер не выдал куку сессии");
  return raw.split(";")[0];
}

/**
 * Все открытые сокеты держим на учёте. Незакрытый сокет не даёт процессу
 * завершиться, и упавший тест выглядит как зависший, вместо того чтобы
 * показать причину падения.
 */
const opened: Socket[] = [];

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

function closeAll(): void {
  for (const socket of opened) socket.close();
}

async function main() {
  console.log("Подготовка данных…");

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

  // Своя короткая сессия вместо демо-квиза на 4 минуты: ждать реальные
  // таймеры в тесте бессмысленно, логика фаз от длительности не зависит
  const questions = quiz.questions.slice(0, 3).map((question, index) => ({
    id: question.id,
    type: question.type,
    text: question.text,
    imageUrl: question.imageUrl,
    timeLimitSec: index === 2 ? 3 : 10,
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
          showLeaderboardBetweenQuestions: true,
          pointsMode: "STANDARD",
        },
      },
    },
  });

  console.log(`Комната ${code}, вопросов: ${questions.length}\n`);

  const host = await connect(await login("organizer@quizvk.demo"));

  // ── Права ведущего ──
  console.log("Права на управление игрой");

  const stranger = await connect(await login("sergey@quizvk.demo"));
  const strangerJoin = await ask<Ack>(stranger, "host:join", { code });
  check(
    "участник не может стать ведущим",
    strangerJoin.ok === false,
    strangerJoin,
  );
  stranger.close();

  const guestHost = await connect();
  const guestJoin = await ask<Ack>(guestHost, "host:join", { code });
  check("гость не может стать ведущим", guestJoin.ok === false, guestJoin);
  guestHost.close();

  const hostJoin = await ask<Ack>(host, "host:join", { code });
  check("владелец квиза становится ведущим", hostJoin.ok === true, hostJoin);

  // ── Подключение участников ──
  console.log("\nПодключение участников");

  const players: {
    socket: Socket;
    participantId: string;
    resumeToken: string;
    nickname: string;
  }[] = [];

  for (const nickname of ["Пётр", "Мария", "Пётр"]) {
    const socket = await connect();
    const result = await ask<Ack>(socket, "player:join", { code, nickname });
    if (!result.ok)
      throw new Error(`Не подключить ${nickname}: ${result.error}`);

    players.push({
      socket,
      participantId: result.participantId!,
      resumeToken: result.resumeToken!,
      nickname: result.nickname!,
    });
  }

  check("подключились трое", players.length === 3);
  check(
    "одинаковые имена разведены цифрой",
    players[2].nickname === "Пётр 2",
    players.map((player) => player.nickname),
  );

  const [petr, maria, petr2] = players;

  const lateJoin = await connect();

  // ── Вопрос 1 ──
  console.log("\nВопрос 1 — утечка правильного ответа и подсчёт баллов");

  const shown = once<{ question: { id: string } }>(
    petr.socket,
    "question:show",
  );
  host.emit("host:start");
  const q1 = await shown;

  const serialized = JSON.stringify(q1.question);
  check(
    "в отправленном вопросе нет поля isCorrect",
    !serialized.includes("isCorrect"),
    serialized.slice(0, 140),
  );

  const afterStart = await ask<Ack>(lateJoin, "player:join", {
    code,
    nickname: "Опоздавший",
  });
  check(
    "после старта присоединиться нельзя",
    afterStart.ok === false,
    afterStart,
  );
  lateJoin.close();

  const correctId = questions[0].options.find((option) => option.isCorrect)!.id;
  const wrongId = questions[0].options.find((option) => !option.isCorrect)!.id;

  const petrAnswer = await ask<Ack>(petr.socket, "player:answer", {
    questionId: q1.question.id,
    optionIds: [correctId],
  });
  check("быстрый верный ответ принят", petrAnswer.ok);

  const dup = await ask<Ack>(petr.socket, "player:answer", {
    questionId: q1.question.id,
    optionIds: [correctId],
  });
  check("повторный ответ отклонён", dup.ok === false, dup);

  await wait(2500);
  await ask<Ack>(maria.socket, "player:answer", {
    questionId: q1.question.id,
    optionIds: [correctId],
  });

  const petrResult = once<PersonalResult>(petr.socket, "question:result");
  const mariaResult = once<PersonalResult>(maria.socket, "question:result");
  const reveal = once<QuestionReveal>(host, "question:reveal");

  await ask<Ack>(petr2.socket, "player:answer", {
    questionId: q1.question.id,
    optionIds: [wrongId],
  });

  const [petrScore, mariaScore, revealed] = await Promise.all([
    petrResult,
    mariaResult,
    reveal,
  ]);

  check(
    "правильный ответ раскрыт только сейчас",
    revealed.correctOptionIds.includes(correctId),
  );
  check(
    "быстрый ответ дороже медленного",
    petrScore.pointsAwarded > mariaScore.pointsAwarded,
    {
      петр: petrScore.pointsAwarded,
      мария: mariaScore.pointsAwarded,
    },
  );
  check(
    "верный ответ принёс баллы",
    petrScore.isCorrect && petrScore.pointsAwarded > 0,
  );
  check(
    "распределение ответов посчитано",
    revealed.distribution.reduce((sum, item) => sum + item.count, 0) === 3,
    revealed.distribution,
  );
  check(
    "ответили все трое",
    revealed.answeredCount === 3,
    revealed.answeredCount,
  );

  // ── Вопрос 2 ──
  console.log("\nВопрос 2 — обрыв связи и возврат в игру");

  host.emit("host:next");
  await once(host, "leaderboard:update");
  host.emit("host:next");
  const q2 = await once<{ question: { id: string } }>(
    maria.socket,
    "question:show",
  );

  const correct2 = questions[1].options.find((option) => option.isCorrect)!.id;
  await ask<Ack>(maria.socket, "player:answer", {
    questionId: q2.question.id,
    optionIds: [correct2],
  });
  await ask<Ack>(petr.socket, "player:answer", {
    questionId: q2.question.id,
    optionIds: [correct2],
  });

  // Пётр «перезагружает вкладку» уже после того, как ответил
  petr.socket.close();
  await wait(300);

  const petrBack = await connect();

  // Слушателя вешаем до отправки: состояние приходит внутри обработчика resume,
  // то есть раньше, чем вернётся подтверждение
  const stateAfterResume = once<SessionState>(petrBack, "session:state");

  const resumed = await ask<Ack>(petrBack, "player:resume", {
    code,
    participantId: petr.participantId,
    resumeToken: petr.resumeToken,
  });
  check("возврат по токену удался", resumed.ok === true, resumed);
  check("имя сохранилось", resumed.nickname === "Пётр", resumed.nickname);

  const state = await stateAfterResume;
  check(
    "вернувшийся видит текущий вопрос",
    state.question !== null && state.status === "QUESTION",
    { status: state.status },
  );

  const hijack = await connect();
  const stolen = await ask<Ack>(hijack, "player:resume", {
    code,
    participantId: petr.participantId,
    resumeToken: "подобранный-токен",
  });
  check("чужой игрок не захватывается без токена", stolen.ok === false, stolen);
  hijack.close();

  const afterResume = await ask<Ack>(petrBack, "player:answer", {
    questionId: q2.question.id,
    optionIds: [correct2],
  });
  check(
    "ответ после перезагрузки не засчитан повторно",
    afterResume.ok === false,
    afterResume,
  );

  const revealed2 = once<QuestionReveal>(host, "question:reveal");
  await ask<Ack>(petr2.socket, "player:answer", {
    questionId: q2.question.id,
    optionIds: [correct2],
  });
  await revealed2;

  // ── Вопрос 3 ──
  console.log("\nВопрос 3 — истечение времени");

  host.emit("host:next");
  await once(host, "leaderboard:update");
  host.emit("host:next");
  const q3 = await once<{ question: { id: string } }>(host, "question:show");

  const revealed3 = once<QuestionReveal>(host, "question:reveal", 12_000);
  const timeoutResult = once<PersonalResult>(
    maria.socket,
    "question:result",
    12_000,
  );

  // Никто не отвечает — вопрос обязан закрыться сам
  const closed = await revealed3;
  check(
    "вопрос закрылся по таймауту без ответов",
    closed.answeredCount === 0,
    closed.answeredCount,
  );

  const late = await ask<Ack>(petrBack, "player:answer", {
    questionId: q3.question.id,
    optionIds: [correct2],
  });
  check("ответ после истечения времени отклонён", late.ok === false, late);

  const missed = await timeoutResult;
  check(
    "не ответивший получил ноль баллов",
    missed.answered === false && missed.pointsAwarded === 0,
    missed,
  );

  // ── Финал ──
  console.log("\nЗавершение игры");

  const finished = once<{
    rows: { nickname: string; score: number; place: number }[];
  }>(host, "session:finished");
  host.emit("host:next");
  const final = await finished;

  check(
    "лидерборд построен на всех участников",
    final.rows.length === 3,
    final.rows.length,
  );
  check(
    "места отсортированы по убыванию баллов",
    final.rows.every(
      (row, index) => index === 0 || final.rows[index - 1].score >= row.score,
    ),
    final.rows,
  );
  check(
    "победитель — тот, кто отвечал быстро и верно",
    final.rows[0].nickname === "Пётр",
    final.rows,
  );

  // ── Сохранность в БД ──
  console.log("\nЗапись в базу");
  await wait(1200);

  const stored = await prisma.gameSession.findUniqueOrThrow({
    where: { id: session.id },
    include: {
      participants: { include: { answers: { include: { selections: true } } } },
    },
  });

  check(
    "сессия помечена завершённой",
    stored.status === "FINISHED",
    stored.status,
  );
  check("время окончания записано", stored.endedAt !== null);
  check(
    "участники сохранены",
    stored.participants.length === 3,
    stored.participants.length,
  );

  const petrRow = stored.participants.find((p) => p.nickname === "Пётр")!;
  const petrFinal = final.rows.find((row) => row.nickname === "Пётр")!;
  check("баллы участника записаны", petrRow.score === petrFinal.score, {
    вБазе: petrRow.score,
    вИгре: petrFinal.score,
  });
  check(
    "ответов ровно два, дубля нет",
    petrRow.answers.length === 2,
    petrRow.answers.length,
  );
  check(
    "выбранные варианты сохранены связями",
    petrRow.answers.every((answer) => answer.selections.length === 1),
    petrRow.answers.map((answer) => answer.selections.length),
  );

  // ── Уборка ──
  await prisma.gameSession.delete({ where: { id: session.id } });

  console.log(
    failures === 0
      ? "\nВсе проверки пройдены."
      : `\nПровалено проверок: ${failures}.`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

// Страховка на случай, если что-то всё же зависнет: лучше упасть с диагнозом,
// чем молча ждать до таймаута запускающего
const watchdog = setTimeout(() => {
  console.error("\nТест не уложился в 120 секунд — принудительное завершение");
  closeAll();
  process.exit(1);
}, 120_000);
watchdog.unref();

main()
  .catch((error) => {
    console.error(
      "\nТест упал:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(watchdog);
    closeAll();
    await prisma.$disconnect();
  });
