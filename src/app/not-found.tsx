import Link from "next/link";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Страница не найдена — QuizVK" };

/**
 * Один экран на все 404: несуществующий адрес, чужой квиз, чужая сессия,
 * закрытая комната. Намеренно не уточняем, что именно не найдено —
 * иначе по разнице формулировок можно перебирать чужие id.
 */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <Card className="max-w-md text-center">
        <h1 className="text-2xl">Здесь ничего нет</h1>
        <p className="text-muted-foreground mt-3">
          Страница не найдена или у вас нет к ней доступа. Проверьте адрес —
          возможно, в нём опечатка.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="bg-primary text-on-primary min-h-11 rounded-[--radius-field] px-6 py-3 font-semibold"
          >
            На главную
          </Link>
        </div>
      </Card>
    </main>
  );
}
