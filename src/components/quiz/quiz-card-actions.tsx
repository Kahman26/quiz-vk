"use client";

import { useState, useTransition } from "react";
import { duplicateQuiz, removeQuiz } from "@/app/(dashboard)/organizer/actions";

interface QuizCardActionsProps {
  quizId: string;
  /** Проведённые игры удалить нельзя — предупреждаем об архивации заранее */
  played: number;
}

export function QuizCardActions({ quizId, played }: QuizCardActionsProps) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="bg-destructive/10 mt-3 rounded-[--radius-field] p-3">
        <p className="text-sm font-semibold">
          {played > 0
            ? "Квиз участвовал в играх — он будет убран из списка, но история сохранится. Продолжить?"
            : "Удалить квиз со всеми вопросами?"}
        </p>
        <div className="mt-2 flex gap-2">
          <button
            disabled={pending}
            onClick={() => startTransition(() => void removeQuiz(quizId))}
            className="bg-destructive inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {played > 0 ? "Убрать" : "Удалить"}
          </button>
          <button
            onClick={() => setConfirming(false)}
            className="text-muted-foreground inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold"
          >
            Отмена
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 flex gap-1">
      <button
        disabled={pending}
        onClick={() => startTransition(() => void duplicateQuiz(quizId))}
        className="text-muted-foreground hover:bg-foreground/5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200 disabled:opacity-50"
      >
        Дублировать
      </button>
      <button
        onClick={() => setConfirming(true)}
        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200"
      >
        {played > 0 ? "Убрать" : "Удалить"}
      </button>
    </div>
  );
}
