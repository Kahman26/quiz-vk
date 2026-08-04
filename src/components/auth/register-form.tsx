"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";

const ROLES = [
  {
    value: "ORGANIZER",
    title: "Провожу квизы",
    description: "Создание вопросов и запуск игр",
  },
  {
    value: "PARTICIPANT",
    title: "Участвую",
    description: "Подключение по коду и история игр",
  },
] as const;

export function RegisterForm() {
  const router = useRouter();
  const [role, setRole] = useState<string>("ORGANIZER");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors({});

    const data = Object.fromEntries(new FormData(event.currentTarget));

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const body = await response.json();

      if (!response.ok) {
        setErrors(body.errors ?? { email: "Не удалось зарегистрироваться" });
        return;
      }

      router.push(body.user.role === "ORGANIZER" ? "/organizer" : "/me");
      router.refresh();
    } catch {
      setErrors({ email: "Сервер не отвечает. Попробуйте ещё раз." });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <Field
          label="Имя"
          name="name"
          autoComplete="name"
          required
          error={errors.name}
        />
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
          autoComplete="new-password"
          required
          error={errors.password}
          hint="Не короче восьми символов"
        />

        {/* Роль карточками, а не списком: выбор определяет весь дальнейший
            интерфейс, поэтому обе опции видны сразу с пояснением */}
        <fieldset className="mb-4">
          <legend className="mb-2 text-sm font-semibold">
            Как будете пользоваться
          </legend>

          <div className="flex flex-col gap-2">
            {ROLES.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-[--radius-field] p-3 transition-colors duration-200",
                  role === option.value
                    ? "border-primary bg-surface-raised border-2"
                    : "border-border hover:bg-foreground/5 border",
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={(event) => setRole(event.target.value)}
                  className="mt-1"
                />
                <span>
                  <span className="block font-semibold">{option.title}</span>
                  <span className="text-muted-foreground block text-sm">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Button type="submit" block disabled={pending}>
          {pending ? "Создаём…" : "Создать аккаунт"}
        </Button>
      </form>
    </Card>
  );
}
