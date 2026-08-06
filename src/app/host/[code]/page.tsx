import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { HostScreen } from "@/components/game/host-screen";
import { requireRole } from "@/lib/auth/current-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ведущий — QuizVK" };

export default async function HostPage({ params }: PageProps<"/host/[code]">) {
  const user = await requireRole("ORGANIZER");
  const { code } = await params;

  // Ведущего проверяем и здесь, и в рукопожатии сокета: страница может
  // открыться, а управление всё равно должно быть закрыто для чужого
  const session = await prisma.gameSession.findFirst({
    where: { code, hostId: user.userId },
    select: { id: true },
  });

  if (!session) notFound();

  // Адрес берём из запроса, а не из переменной окружения: в QR должен попасть
  // тот же хост, по которому ведущий сейчас открыл страницу, иначе телефоны
  // в локальной сети уйдут в никуда
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";

  const qrDataUrl = await QRCode.toDataURL(
    `${protocol}://${host}/play/${code}`,
    {
      margin: 1,
      width: 336,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    },
  );

  return (
    <HostScreen code={code} sessionId={session.id} qrDataUrl={qrDataUrl} />
  );
}
