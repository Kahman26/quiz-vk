"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  addQuestion,
  deleteQuestion,
  duplicateQuiz,
  reorderQuestions,
  updateQuestion,
  updateQuizMeta,
  updateQuizSettings,
} from "@/app/(dashboard)/organizer/actions";
import { startGame } from "@/app/(dashboard)/organizer/start-game";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { findProblems } from "@/lib/quiz-readiness";
import { QuestionEditor } from "./question-editor";
import { SettingsPanel } from "./settings-panel";
import { TYPE_LABELS, type DraftQuestion, type DraftSettings } from "./types";

const AUTOSAVE_MS = 900;

type SaveState = "idle" | "saving" | "saved" | "error";

interface QuizEditorProps {
  quizId: string;
  initialTitle: string;
  initialDescription: string;
  initialCategoryId: string | null;
  categories: { id: string; name: string }[];
  initialQuestions: DraftQuestion[];
  initialSettings: DraftSettings;
}

export function QuizEditor({
  quizId,
  initialTitle,
  initialDescription,
  initialCategoryId,
  categories,
  initialQuestions,
  initialSettings,
}: QuizEditorProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [categoryId, setCategoryId] = useState(initialCategoryId ?? "");
  const [questions, setQuestions] = useState(initialQuestions);
  const [settings, setSettings] = useState(initialSettings);
  const [selectedId, setSelectedId] = useState(initialQuestions[0]?.id ?? null);
  const [tab, setTab] = useState<"questions" | "settings">("questions");
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const selected =
    questions.find((question) => question.id === selectedId) ?? null;
  const problems = findProblems(questions);
  const problemIds = new Set(problems.map((problem) => problem.questionId));

  // ─── Автосохранение ───
  // Сохраняем не по кнопке, а через паузу после последней правки: организатор
  // печатает вопрос и переходит к следующему, не думая о сохранении.

  const savedSnapshot = useRef<string>("");

  useEffect(() => {
    const snapshot = JSON.stringify({ title, description, categoryId });
    if (savedSnapshot.current === "") {
      savedSnapshot.current = snapshot;
      return;
    }
    if (savedSnapshot.current === snapshot) return;

    const timer = setTimeout(() => {
      setSave("saving");
      void updateQuizMeta(quizId, {
        title,
        description,
        categoryId: categoryId || null,
      }).then((result) => {
        savedSnapshot.current = snapshot;
        setSave(result.ok ? "saved" : "error");
        if (!result.ok) setError(result.message);
        else startTransition(() => router.refresh());
      });
    }, AUTOSAVE_MS);

    return () => clearTimeout(timer);
  }, [quizId, title, description, categoryId, router]);

  const savedQuestion = useRef<string>("");

  useEffect(() => {
    if (!selected || selected.locked) return;

    const snapshot = JSON.stringify(selected);
    if (
      savedQuestion.current === "" ||
      !savedQuestion.current.includes(selected.id)
    ) {
      savedQuestion.current = snapshot;
      return;
    }
    if (savedQuestion.current === snapshot) return;

    const timer = setTimeout(() => {
      setSave("saving");
      void updateQuestion(quizId, selected.id, {
        type: selected.type,
        text: selected.text || "—",
        imageUrl: selected.imageUrl,
        timeLimitSec: selected.timeLimitSec,
        basePoints: selected.basePoints,
        options: selected.options.map((option) => ({
          text: option.text || "—",
          imageUrl: option.imageUrl,
          isCorrect: option.isCorrect,
        })),
      }).then((result) => {
        savedQuestion.current = snapshot;
        setSave(result.ok ? "saved" : "error");
        setError(result.ok ? null : result.message);
      });
    }, AUTOSAVE_MS);

    return () => clearTimeout(timer);
  }, [quizId, selected]);

  const savedSettings = useRef<string>("");

  useEffect(() => {
    const snapshot = JSON.stringify(settings);
    if (savedSettings.current === "") {
      savedSettings.current = snapshot;
      return;
    }
    if (savedSettings.current === snapshot) return;

    const timer = setTimeout(() => {
      setSave("saving");
      void updateQuizSettings(quizId, settings).then((result) => {
        savedSettings.current = snapshot;
        setSave(result.ok ? "saved" : "error");
        setError(result.ok ? null : result.message);
      });
    }, AUTOSAVE_MS);

    return () => clearTimeout(timer);
  }, [quizId, settings]);

  // ─── Действия со списком ───

  function patchSelected(patch: Partial<DraftQuestion>) {
    if (!selectedId) return;
    setQuestions((list) =>
      list.map((question) =>
        question.id === selectedId ? { ...question, ...patch } : question,
      ),
    );
  }

  async function onAdd() {
    const result = await addQuestion(quizId, "SINGLE");
    if (!result.ok || !result.questionId) {
      setError(result.ok ? "Не удалось добавить вопрос" : result.message);
      return;
    }

    const fresh: DraftQuestion = {
      id: result.questionId,
      order: questions.length + 1,
      type: "SINGLE",
      text: "",
      imageUrl: null,
      timeLimitSec: settings.defaultTimeLimitSec,
      basePoints: 1000,
      options: [
        { text: "", imageUrl: null, isCorrect: true },
        { text: "", imageUrl: null, isCorrect: false },
        { text: "", imageUrl: null, isCorrect: false },
        { text: "", imageUrl: null, isCorrect: false },
      ],
      locked: false,
    };

    setQuestions((list) => [...list, fresh]);
    setSelectedId(fresh.id);
    savedQuestion.current = "";
  }

  async function onDelete(questionId: string) {
    const result = await deleteQuestion(quizId, questionId);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setQuestions((list) => {
      const rest = list.filter((question) => question.id !== questionId);
      const renumbered = rest.map((question, index) => ({
        ...question,
        order: index + 1,
      }));
      setSelectedId(renumbered[0]?.id ?? null);
      return renumbered;
    });
    setError(null);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= questions.length || from === to) return;

    const list = [...questions];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);

    const renumbered = list.map((question, index) => ({
      ...question,
      order: index + 1,
    }));
    setQuestions(renumbered);

    setSave("saving");
    void reorderQuestions(
      quizId,
      renumbered.map((question) => question.id),
    ).then((result) => {
      setSave(result.ok ? "saved" : "error");
      if (!result.ok) setError(result.message);
    });
  }

  const totalSec = questions.reduce(
    (sum, question) => sum + question.timeLimitSec,
    0,
  );

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 p-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="Название квиза"
          className="font-display focus:border-primary min-w-0 flex-1 border-b-2 border-transparent bg-transparent text-3xl transition-colors duration-200 focus:outline-none"
        />

        <div className="flex items-center gap-3">
          <SaveBadge state={save} />
          <Button
            variant="ghost"
            onClick={() => startTransition(() => void duplicateQuiz(quizId))}
          >
            Дублировать
          </Button>
          <Button
            variant="accent"
            disabled={problems.length > 0}
            title={
              problems.length > 0 ? "Сначала исправьте замечания" : undefined
            }
            onClick={() =>
              startTransition(async () => {
                // Готовность сервер проверяет ещё раз: блокировка кнопки
                // спасает от опечатки, но не от запроса мимо интерфейса
                const result = await startGame(quizId);
                if (result?.error) setError(result.error);
              })
            }
          >
            Запустить игру
          </Button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive mb-4 rounded-[--radius-field] p-3 text-sm font-semibold"
        >
          {error}
        </p>
      )}

      <div className="mb-6 flex gap-2">
        {(["questions", "settings"] as const).map((value) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-200",
              tab === value
                ? "bg-primary text-on-primary"
                : "text-muted-foreground hover:bg-foreground/5",
            )}
          >
            {value === "questions" ? "Вопросы" : "Правила"}
          </button>
        ))}
      </div>

      {tab === "settings" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <SettingsPanel
            settings={settings}
            onChange={(patch) =>
              setSettings((current) => ({ ...current, ...patch }))
            }
          />

          <Card>
            <h2 className="mb-4 text-lg">Описание и категория</h2>

            <label
              className="mb-1.5 block text-sm font-semibold"
              htmlFor="q-desc"
            >
              Описание
            </label>
            <textarea
              id="q-desc"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="О чём этот квиз"
              className="border-border bg-surface focus:border-primary focus:ring-primary/20 mb-4 w-full resize-y rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
            />

            <label
              className="mb-1.5 block text-sm font-semibold"
              htmlFor="q-cat"
            >
              Категория
            </label>
            <select
              id="q-cat"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="border-border bg-surface focus:border-primary focus:ring-primary/20 min-h-11 w-full rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
            >
              <option value="">Без категории</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Вопросы</span>
              <span className="tabular text-muted-foreground text-sm">
                {questions.length} шт · {Math.round(totalSec / 60)} мин
              </span>
            </div>

            <ol className="flex flex-col gap-2">
              {questions.map((question, index) => (
                <li
                  key={question.id}
                  draggable
                  onDragStart={() => setDragId(question.id)}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (!dragId) return;
                    move(
                      questions.findIndex((item) => item.id === dragId),
                      index,
                    );
                    setDragId(null);
                  }}
                  className={cn(
                    "bg-surface flex items-center gap-3 rounded-[--radius-field] border p-3 transition-colors duration-200",
                    question.id === selectedId
                      ? "border-primary border-2"
                      : "border-border hover:bg-foreground/5",
                    problemIds.has(question.id) &&
                      question.id !== selectedId &&
                      "border-destructive border-dashed",
                    dragId === question.id && "opacity-50",
                  )}
                >
                  <span
                    aria-hidden
                    className="text-muted-foreground cursor-grab"
                  >
                    ⠿
                  </span>

                  <button
                    onClick={() => setSelectedId(question.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <span className="tabular border-border bg-surface-raised grid size-8 flex-none place-items-center rounded-full border text-sm font-bold">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {question.text || "Без текста"}
                      </span>
                      <span className="text-muted-foreground block text-sm">
                        {TYPE_LABELS[question.type]} · {question.timeLimitSec}с
                      </span>
                    </span>
                  </button>

                  {/* Клавиатурная замена перетаскиванию: drag-and-drop
                      недоступен без мыши, а порядок менять нужно всем */}
                  <span className="flex flex-none flex-col">
                    <button
                      onClick={() => move(index, index - 1)}
                      disabled={index === 0}
                      aria-label={`Переместить вопрос ${index + 1} вверх`}
                      className="text-muted-foreground cursor-pointer px-1 disabled:opacity-30"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => move(index, index + 1)}
                      disabled={index === questions.length - 1}
                      aria-label={`Переместить вопрос ${index + 1} вниз`}
                      className="text-muted-foreground cursor-pointer px-1 disabled:opacity-30"
                    >
                      ▼
                    </button>
                  </span>
                </li>
              ))}
            </ol>

            <Button
              variant="secondary"
              block
              onClick={() => void onAdd()}
              className="mt-3"
            >
              Добавить вопрос
            </Button>

            {problems.length > 0 && (
              <Card className="border-destructive/40 mt-4">
                <p className="mb-2 text-sm font-semibold">
                  Перед запуском нужно исправить
                </p>
                <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
                  {problems.map((problem, index) => (
                    <li key={index}>
                      {problem.questionOrder
                        ? `Вопрос ${problem.questionOrder}: ${problem.message}`
                        : problem.message}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          {selected ? (
            <QuestionEditor
              key={selected.id}
              question={selected}
              onChange={patchSelected}
              onDelete={() => void onDelete(selected.id)}
            />
          ) : (
            <Card className="grid place-items-center text-center">
              <div>
                <p className="font-semibold">В квизе пока нет вопросов</p>
                <p className="text-muted-foreground mt-2 text-sm">
                  Добавьте первый — он появится в списке слева.
                </p>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  if (state === "idle") return null;

  const label = {
    saving: "Сохраняем…",
    saved: "Сохранено",
    error: "Не сохранилось",
  }[state];

  const tone = {
    saving: "text-muted-foreground",
    saved: "text-success",
    error: "text-destructive",
  }[state];

  return (
    <span role="status" className={cn("text-sm font-semibold", tone)}>
      {label}
    </span>
  );
}
