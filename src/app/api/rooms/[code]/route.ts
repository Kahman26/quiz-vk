import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * Проверка кода перед переходом на экран игры. Отдаёт только статус —
 * ни названия квиза, ни списка участников: по чужому коду не должно быть
 * видно ничего сверх того, что игра существует.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/rooms/[code]">,
) {
  // Кодов всего 900 000, и проверка кода — открытый эндпоинт: без ограничения
  // весь диапазон перебирается скриптом за считанные минуты, и посторонний
  // находит все активные комнаты
  const limit = rateLimit(`room-lookup:${clientIp(request)}`, 20, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        message: `Слишком много попыток. Повторите через ${limit.retryAfterSec} с`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  const { code } = await params;

  const session = await prisma.gameSession.findUnique({
    where: { code },
    select: { status: true },
  });

  if (!session) {
    return NextResponse.json(
      { message: "Комната с таким кодом не найдена" },
      { status: 404 },
    );
  }

  if (session.status === "FINISHED") {
    return NextResponse.json(
      { message: "Эта игра уже закончилась" },
      { status: 410 },
    );
  }

  if (session.status !== "LOBBY") {
    return NextResponse.json(
      { message: "Игра уже началась — присоединиться нельзя" },
      { status: 409 },
    );
  }

  return NextResponse.json({ status: session.status });
}
