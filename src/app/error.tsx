"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/**
 * Экран на случай, когда серверный рендер упал. Чаще всего это недоступная
 * база: сообщение говорит, что делать, а не показывает стек.
 *
 * Причину наружу не выводим — в тексте ошибки Prisma может оказаться
 * строка подключения вместе с паролем.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ui] страница упала:", error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <Card className="max-w-md text-center">
        <h1 className="text-2xl">Что-то пошло не так</h1>
        <p className="text-muted-foreground mt-3">
          Страница не открылась. Обычно помогает повторить попытку — если не
          помогло, зайдите через минуту.
        </p>

        {error.digest && (
          <p className="text-muted-foreground mt-3 text-sm">
            Код ошибки: <span className="tabular">{error.digest}</span>
          </p>
        )}

        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={reset}>Повторить</Button>
          <Link
            href="/"
            className="text-muted-foreground hover:bg-foreground/5 inline-flex min-h-11 items-center rounded-[--radius-field] px-6 py-3 font-semibold transition-colors duration-200"
          >
            На главную
          </Link>
        </div>
      </Card>
    </main>
  );
}
