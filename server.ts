/**
 * Точка входа приложения: Next.js и Socket.IO в одном Node-процессе.
 * Запускается через tsx (см. скрипты dev/start в package.json), а не через `next dev`.
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { createIoServer } from "@/server/io";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOSTNAME ?? "localhost";

async function main() {
  const app = next({ dev, hostname, port });
  await app.prepare();

  const handle = app.getRequestHandler();
  const httpServer = createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error("Ошибка обработки запроса:", error);
      res.statusCode = 500;
      res.end("Internal Server Error");
    });
  });

  createIoServer(httpServer);

  httpServer.listen(port, () => {
    console.log(`▶ QuizVK готов: http://${hostname}:${port}`);
  });
}

main().catch((error) => {
  console.error("Не удалось запустить сервер:", error);
  process.exit(1);
});
