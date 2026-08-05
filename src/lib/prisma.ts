import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Prisma 7 работает только через драйверный адаптер. Берём обычный pg поверх
// пулера Neon: приложение живёт долгоиграющим Node-процессом, поэтому serverless-драйвер
// на WebSocket здесь не нужен и только добавил бы задержку.
function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL не задан — проверьте .env");
  }

  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      // Живое соединение переживает провалы DNS: имя уже разрешено, и запрос
      // не упирается в EAI_AGAIN. Наблюдали такие провалы прямо посреди игры.
      // Но вечно держать соединения нельзя — оборванные тогда не вытесняются
      // и пул залипает на мёртвых сокетах, поэтому оставляем умеренный простой.
      max: 10,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      connectionTimeoutMillis: 10_000,
    }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// В dev Next перезагружает модули на каждое изменение — без синглтона
// накопились бы десятки пулов и лимит соединений Neon быстро кончился бы.
const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
