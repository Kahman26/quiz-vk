import type { LeaderboardRow } from "@/lib/game-types";
import { cn } from "@/lib/cn";

/**
 * Порядок столбцов 2–1–3: первое место в центре и выше остальных.
 * Появление снизу вверх начиная с третьего — интрига держится до первого.
 */
export function Podium({ rows }: { rows: LeaderboardRow[] }) {
  const [first, second, third] = rows;
  if (!first) return null;

  const columns = [
    { row: second, place: 2, height: "pt-10", delay: "delay-0" },
    { row: first, place: 1, height: "pt-6", delay: "delay-200" },
    { row: third, place: 3, height: "pt-14", delay: "delay-100" },
  ];

  return (
    <div className="mx-auto grid max-w-3xl grid-cols-3 items-end gap-6">
      {columns.map(({ row, place, height, delay }) =>
        row ? (
          <div key={place} className="text-center">
            <div
              className={cn(
                "animate-podium rounded-t-[--radius-card] border border-b-0 px-3 pb-6",
                height,
                delay,
                place === 1
                  ? "bg-accent text-on-accent border-transparent"
                  : "border-border bg-surface",
              )}
            >
              {place === 1 && (
                <span className="bg-surface text-foreground mb-2 inline-block rounded-full px-3 py-1 text-sm font-semibold">
                  Победитель
                </span>
              )}
              <p
                className={cn(
                  "truncate font-bold",
                  place === 1 ? "text-2xl" : "text-lg",
                )}
              >
                {row.nickname}
              </p>
              <p className="tabular text-sm opacity-80">{row.score}</p>
              <p
                className={cn(
                  "font-display tabular mt-3",
                  place === 1 ? "text-6xl" : "text-4xl",
                )}
              >
                {place}
              </p>
            </div>
          </div>
        ) : (
          <div key={place} />
        ),
      )}
    </div>
  );
}
