"use client";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { MAX_OPTIONS, MIN_OPTIONS } from "@/lib/validation/quiz";
import { ImageUpload } from "./image-upload";
import { OPTION_COLORS, TYPE_LABELS, type DraftQuestion } from "./types";
import type { QuestionType } from "@/generated/prisma/enums";

interface QuestionEditorProps {
  question: DraftQuestion;
  onChange: (patch: Partial<DraftQuestion>) => void;
  onDelete: () => void;
}

export function QuestionEditor({
  question,
  onChange,
  onDelete,
}: QuestionEditorProps) {
  const isText = question.type === "TEXT";

  function setOption(
    index: number,
    patch: Partial<DraftQuestion["options"][number]>,
  ) {
    const options = question.options.map((option, i) =>
      i === index ? { ...option, ...patch } : option,
    );
    onChange({ options });
  }

  function toggleCorrect(index: number) {
    // У одиночного выбора отметка правильного варианта переключает, а не добавляет:
    // иначе организатор случайно оставит два верных и вопрос не пройдёт проверку
    const options = question.options.map((option, i) => ({
      ...option,
      isCorrect:
        question.type === "SINGLE"
          ? i === index
          : i === index
            ? !option.isCorrect
            : option.isCorrect,
    }));
    onChange({ options });
  }

  function changeType(type: QuestionType) {
    if (type === "TEXT") {
      const filled = question.options.filter(
        (option) => option.text.trim() !== "",
      );
      onChange({
        type,
        options: (filled.length > 0
          ? filled
          : [{ text: "", imageUrl: null, isCorrect: true }]
        ).map((option) => ({ ...option, isCorrect: true })),
      });
      return;
    }

    // Из свободного ввода возвращаемся к минимум четырём вариантам
    const options = [...question.options];
    while (options.length < 4)
      options.push({ text: "", imageUrl: null, isCorrect: false });

    if (type === "SINGLE") {
      const first = options.findIndex((option) => option.isCorrect);
      onChange({
        type,
        options: options.map((option, i) => ({
          ...option,
          isCorrect: i === (first === -1 ? 0 : first),
        })),
      });
      return;
    }

    onChange({ type, options });
  }

  return (
    <Card>
      {question.locked && (
        <p
          role="status"
          className="bg-accent/20 mb-4 rounded-[--radius-field] p-3 text-sm font-semibold"
        >
          По этому вопросу уже отвечали в игре. Чтобы изменить его,
          продублируйте квиз и правьте копию — иначе отчёт о прошедшей игре
          потеряет смысл.
        </p>
      )}

      <fieldset disabled={question.locked} className="disabled:opacity-60">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TYPE_LABELS) as QuestionType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => changeType(type)}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors duration-200",
                  question.type === type
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border text-muted-foreground hover:bg-foreground/5",
                )}
              >
                {TYPE_LABELS[type]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onDelete}
            className="text-destructive hover:bg-destructive/10 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200"
          >
            Удалить вопрос
          </button>
        </div>

        <label className="mb-1.5 block text-sm font-semibold" htmlFor="q-text">
          Текст вопроса
        </label>
        <textarea
          id="q-text"
          value={question.text}
          onChange={(event) => onChange({ text: event.target.value })}
          rows={2}
          placeholder="О чём спрашиваем?"
          className="border-border bg-surface focus:border-primary focus:ring-primary/20 mb-4 w-full resize-y rounded-[--radius-field] border px-4 py-3 text-base transition-colors duration-200 focus:ring-3 focus:outline-none"
        />

        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              className="mb-1.5 block text-sm font-semibold"
              htmlFor="q-time"
            >
              Время на ответ, сек
            </label>
            <input
              id="q-time"
              type="number"
              min={5}
              max={300}
              value={question.timeLimitSec}
              onChange={(event) =>
                onChange({ timeLimitSec: Number(event.target.value) })
              }
              className="tabular border-border bg-surface focus:border-primary focus:ring-primary/20 min-h-11 w-full rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
            />
          </div>
          <div>
            <label
              className="mb-1.5 block text-sm font-semibold"
              htmlFor="q-points"
            >
              Баллы за верный ответ
            </label>
            <input
              id="q-points"
              type="number"
              min={100}
              max={5000}
              step={100}
              value={question.basePoints}
              onChange={(event) =>
                onChange({ basePoints: Number(event.target.value) })
              }
              className="tabular border-border bg-surface focus:border-primary focus:ring-primary/20 min-h-11 w-full rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
            />
          </div>
        </div>

        <ImageUpload
          label="Изображение вопроса"
          value={question.imageUrl}
          onChange={(imageUrl) => onChange({ imageUrl })}
          className="mb-5"
        />

        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">
            {isText ? "Допустимые ответы" : "Варианты ответа"}
          </p>
          {question.options.length < MAX_OPTIONS && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  options: [
                    ...question.options,
                    { text: "", imageUrl: null, isCorrect: isText },
                  ],
                })
              }
              className="text-primary cursor-pointer text-sm font-semibold"
            >
              + добавить
            </button>
          )}
        </div>

        {isText && (
          <p className="text-muted-foreground mb-3 text-sm">
            Ответ участника сравнивается без учёта регистра и лишних пробелов.
            Добавьте варианты написания, которые тоже считаются верными.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {question.options.map((option, index) => (
            <div key={index} className="flex items-center gap-3">
              {!isText && (
                <span
                  aria-hidden
                  className="h-10 w-3 flex-none rounded"
                  style={{ background: OPTION_COLORS[index] }}
                />
              )}

              <input
                value={option.text}
                onChange={(event) =>
                  setOption(index, { text: event.target.value })
                }
                placeholder={
                  isText ? "Вариант написания" : `Вариант ${index + 1}`
                }
                aria-label={
                  isText
                    ? `Допустимый ответ ${index + 1}`
                    : `Вариант ${index + 1}`
                }
                className="border-border bg-surface focus:border-primary focus:ring-primary/20 min-h-11 flex-1 rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
              />

              {!isText && (
                <label className="flex cursor-pointer items-center gap-2 text-sm whitespace-nowrap">
                  <input
                    type={question.type === "SINGLE" ? "radio" : "checkbox"}
                    name="correct"
                    checked={option.isCorrect}
                    onChange={() => toggleCorrect(index)}
                  />
                  верный
                </label>
              )}

              {question.options.length > (isText ? 1 : MIN_OPTIONS) && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      options: question.options.filter((_, i) => i !== index),
                    })
                  }
                  aria-label={`Удалить вариант ${index + 1}`}
                  className="text-muted-foreground hover:text-destructive cursor-pointer px-2 text-lg transition-colors duration-200"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </fieldset>
    </Card>
  );
}
