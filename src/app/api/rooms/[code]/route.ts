import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Проверка кода перед переходом на экран игры. Отдаёт только статус —
 * ни названия квиза, ни списка участников: по чужому коду не должно быть
 * видно ничего сверх того, что игра существует.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/rooms/[code]">,
) {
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
