"use client";

import { Card } from "@/components/ui/card";
import type { DraftSettings } from "./types";

interface SettingsPanelProps {
  settings: DraftSettings;
  onChange: (patch: Partial<DraftSettings>) => void;
}

const TOGGLES: {
  key: keyof DraftSettings;
  title: string;
  description: string;
}[] = [
  {
    key: "shuffleQuestions",
    title: "Перемешивать вопросы",
    description: "Порядок будет свой в каждой игре",
  },
  {
    key: "shuffleOptions",
    title: "Перемешивать варианты",
    description: "Мешает списывать у соседа по расположению плитки",
  },
  {
    key: "allowGuests",
    title: "Пускать без регистрации",
    description: "Гости играют по никнейму, но игра не попадёт в их историю",
  },
  {
    key: "showLeaderboardBetweenQuestions",
    title: "Лидерборд между вопросами",
    description: "Показывать таблицу после каждого вопроса",
  },
];

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  return (
    <Card>
      <h2 className="mb-4 text-lg">Правила проведения</h2>

      <div className="mb-5">
        <label className="mb-1.5 block text-sm font-semibold" htmlFor="s-time">
          Время на вопрос по умолчанию, сек
        </label>
        <input
          id="s-time"
          type="number"
          min={5}
          max={300}
          value={settings.defaultTimeLimitSec}
          onChange={(event) =>
            onChange({ defaultTimeLimitSec: Number(event.target.value) })
          }
          className="tabular border-border bg-surface focus:border-primary focus:ring-primary/20 min-h-11 w-full rounded-[--radius-field] border px-4 py-3 focus:ring-3 focus:outline-none"
        />
        <p className="text-muted-foreground mt-1.5 text-sm">
          Подставляется новым вопросам. У уже созданных время не меняется.
        </p>
      </div>

      <fieldset className="mb-5">
        <legend className="mb-2 text-sm font-semibold">
          Начисление баллов
        </legend>
        <div className="flex flex-col gap-2">
          <label className="border-border flex cursor-pointer items-start gap-3 rounded-[--radius-field] border p-3">
            <input
              type="radio"
              name="pointsMode"
              checked={settings.pointsMode === "STANDARD"}
              onChange={() => onChange({ pointsMode: "STANDARD" })}
              className="mt-1"
            />
            <span>
              <span className="block font-semibold">За скорость</span>
              <span className="text-muted-foreground block text-sm">
                Чем быстрее верный ответ, тем больше баллов — от 100% до 50%
                номинала
              </span>
            </span>
          </label>

          <label className="border-border flex cursor-pointer items-start gap-3 rounded-[--radius-field] border p-3">
            <input
              type="radio"
              name="pointsMode"
              checked={settings.pointsMode === "NO_TIME_BONUS"}
              onChange={() => onChange({ pointsMode: "NO_TIME_BONUS" })}
              className="mt-1"
            />
            <span>
              <span className="block font-semibold">Поровну</span>
              <span className="text-muted-foreground block text-sm">
                Все, кто ответил верно, получают одинаково. Честнее при разной
                скорости интернета
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        {TOGGLES.map((toggle) => (
          <label
            key={toggle.key}
            className="border-border flex cursor-pointer items-start gap-3 rounded-[--radius-field] border p-3"
          >
            <input
              type="checkbox"
              checked={Boolean(settings[toggle.key])}
              onChange={(event) =>
                onChange({ [toggle.key]: event.target.checked })
              }
              className="mt-1"
            />
            <span>
              <span className="block font-semibold">{toggle.title}</span>
              <span className="text-muted-foreground block text-sm">
                {toggle.description}
              </span>
            </span>
          </label>
        ))}
      </div>
    </Card>
  );
}
