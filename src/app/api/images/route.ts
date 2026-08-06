import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
/** Клиент уменьшает картинку перед отправкой; это защита от обхода клиента. */
const MAX_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ORGANIZER") {
    return NextResponse.json(
      { message: "Нужны права организатора" },
      { status: 403 },
    );
  }

  // Картинки лежат в базе, поэтому поток загрузок — это прямой рост её размера.
  // Шестьдесят в час покрывает сборку большого квиза и отсекает скрипт.
  const limit = rateLimit(`upload:${user.userId}`, 60, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        message: `Слишком много загрузок. Повторите через ${limit.retryAfterSec} с`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ message: "Файл не получен" }, { status: 400 });
  }

  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json(
      { message: "Поддерживаются JPEG, PNG, WebP и GIF" },
      { status: 415 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { message: "Файл больше 2 МБ — уменьшите изображение" },
      { status: 413 },
    );
  }

  const width = Number(form.get("width")) || 0;
  const height = Number(form.get("height")) || 0;
  const bytes = Buffer.from(await file.arrayBuffer());

  const image = await prisma.uploadedImage.create({
    data: {
      ownerId: user.userId,
      mimeType: file.type,
      bytes,
      width,
      height,
      byteSize: bytes.byteLength,
    },
    select: { id: true },
  });

  return NextResponse.json({ url: `/api/images/${image.id}` }, { status: 201 });
}
