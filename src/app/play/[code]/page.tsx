import { notFound } from "next/navigation";
import { PlayerScreen } from "@/components/game/player-screen";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Игра — QuizVK" };

export default async function PlayPage({ params }: PageProps<"/play/[code]">) {
  const { code } = await params;

  // Существование комнаты проверяем на сервере: иначе участник с опечаткой
  // в коде увидел бы форму ввода имени и узнал об ошибке только после отправки
  const session = await prisma.gameSession.findUnique({
    where: { code },
    select: { status: true },
  });

  if (!session) notFound();

  return <PlayerScreen code={code} />;
}
