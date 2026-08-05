import type { LeaderboardRow } from "@/lib/game-types";
import { cn } from "@/lib/cn";

/**
 * Изменение позиции показываем стрелкой И числом: только цветом смысл
 * передавать нельзя. Строки переезжают анимацией — именно движение объясняет,
 * кто кого обогнал, статичный пересчёт этого не передаёт.
 */
function Delta({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span
        className="text-muted-foreground text-sm"
        aria-label="место не изменилось"
      >
        —
      </span>
    );
  }

  const up = value > 0;

  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-1 text-sm font-semibold",
        up ? "text-success" : "text-destructive",
      )}
      aria-label={up ? `поднялся на ${value}` : `опустился на ${-value}`}
    >
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      {Math.abs(value)}
    </span>
  );
}

export function LeaderboardList({
  rows,
  highlightId,
  compact = false,
}: {
  rows: LeaderboardRow[];
  highlightId?: string;
  compact?: boolean;
}) {
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((row) => (
        <li
          key={row.participantId}
          className={cn(
            "bg-surface grid grid-cols-[3rem_1fr_auto_auto] items-center gap-3 rounded-[--radius-field] border px-4 py-3 transition-all duration-300",
            row.participantId === highlightId
              ? "border-primary bg-surface-raised border-2"
              : "border-border",
          )}
        >
          <span
            className={cn(
              "font-display tabular text-center",
              compact ? "text-lg" : "text-xl",
            )}
          >
            {row.place}
          </span>
          <span className="min-w-0 truncate font-semibold">{row.nickname}</span>
          <Delta value={row.delta} />
          <span className="tabular font-bold">{row.score}</span>
        </li>
      ))}
    </ol>
  );
}
