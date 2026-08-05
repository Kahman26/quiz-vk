"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/**
 * Вход по коду — на первом экране, а не за кнопкой «Войти»: подключиться
 * к игре нужно чаще, чем зарегистрироваться, и участник обычно спешит.
 */
export function JoinByCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const digits = code.replace(/\D/g, "");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (digits.length !== 6) {
      setError("Код состоит из шести цифр");
      return;
    }

    setPending(true);
    setError(null);

    // Проверяем существование до перехода: ошибку лучше показать здесь,
    // чем на пустой странице игры
    const response = await fetch(`/api/rooms/${digits}`);
    if (!response.ok) {
      const body = await response
        .json()
        .catch(() => ({ message: "Комната не найдена" }));
      setError(body.message ?? "Комната не найдена");
      setPending(false);
      return;
    }

    router.push(`/play/${digits}`);
  }

  return (
    <Card>
      <h2 className="text-2xl">Присоединиться к игре</h2>
      <p className="text-muted-foreground mt-2 mb-5 text-sm">
        Введите код с экрана ведущего
      </p>

      <form onSubmit={onSubmit}>
        <label
          htmlFor="room-code"
          className="mb-1.5 block text-sm font-semibold"
        >
          Код комнаты
        </label>
        <input
          id="room-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          inputMode="numeric"
          autoComplete="off"
          placeholder="000000"
          maxLength={7}
          aria-describedby={error ? "room-code-error" : undefined}
          aria-invalid={error ? true : undefined}
          className="font-display tabular border-border bg-surface focus:border-primary focus:ring-primary/20 mb-2 min-h-16 w-full rounded-[--radius-field] border px-4 text-center text-3xl tracking-[0.3em] focus:ring-3 focus:outline-none"
        />

        {error && (
          <p
            id="room-code-error"
            role="alert"
            className="text-destructive mb-2 text-sm font-semibold"
          >
            {error}
          </p>
        )}

        <Button type="submit" size="lg" block disabled={pending}>
          {pending ? "Ищем комнату…" : "Присоединиться"}
        </Button>
      </form>
    </Card>
  );
}
