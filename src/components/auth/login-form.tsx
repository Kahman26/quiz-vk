"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors({});

    const data = Object.fromEntries(new FormData(event.currentTarget));

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const body = await response.json();

      if (!response.ok) {
        setErrors(body.errors ?? { password: "Не удалось войти" });
        return;
      }

      const home = body.user.role === "ORGANIZER" ? "/organizer" : "/me";
      router.push(next ?? home);
      // Обновляем серверные компоненты: без этого шапка останется гостевой
      router.refresh();
    } catch {
      setErrors({ password: "Сервер не отвечает. Попробуйте ещё раз." });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <Field
          label="Почта"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={errors.email}
        />
        <Field
          label="Пароль"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.password}
        />

        <Button type="submit" block disabled={pending} className="mt-2">
          {pending ? "Входим…" : "Войти"}
        </Button>
      </form>
    </Card>
  );
}
