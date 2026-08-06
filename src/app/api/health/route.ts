import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Проверка живости для хостинга. Не просто «процесс отвечает», а «база
 * доступна»: приложение без базы бесполезно, и перезапуск в такой ситуации
 * осмысленнее, чем зелёная галочка при неработающем сервисе.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      databaseMs: Date.now() - startedAt,
    });
  } catch {
    // Причину наружу не отдаём: в тексте ошибки может оказаться
    // строка подключения вместе с паролем
    return NextResponse.json(
      { status: "database_unavailable" },
      { status: 503 },
    );
  }
}
