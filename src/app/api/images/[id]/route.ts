import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/images/[id]">,
) {
  const { id } = await params;

  const image = await prisma.uploadedImage.findUnique({
    where: { id },
    select: { bytes: true, mimeType: true },
  });

  if (!image) {
    return NextResponse.json(
      { message: "Изображение не найдено" },
      { status: 404 },
    );
  }

  // Картинки не меняются: id новый на каждую загрузку, поэтому кешируем навсегда.
  // Доступ намеренно не ограничен ролью — картинку вопроса видят все участники игры,
  // а угадать cuid нельзя.
  return new NextResponse(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
