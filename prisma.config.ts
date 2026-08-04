// Конфиг для Prisma CLI (миграции, generate, studio). Рантайм сюда не заглядывает —
// приложение подключается через драйверный адаптер, см. src/lib/prisma.ts.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Именно DIRECT_URL: Prisma 7 больше не принимает directUrl отдельным полем,
    // а миграции должны идти мимо пулера Neon — иначе advisory-локи ведут себя непредсказуемо.
    url: process.env["DIRECT_URL"],
  },
});
