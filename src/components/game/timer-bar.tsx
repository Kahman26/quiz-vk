"use client";

import { cn } from "@/lib/cn";

/**
 * Полоса вместо круглого индикатора: её видно боковым зрением, не отрывая
 * взгляда от вариантов. Движение линейное — это измеритель, а не украшение.
 *
 * Последние секунды меняют цвет, но не мигают: мигание под цейтнотом
 * раздражает и опасно для людей с фоточувствительностью.
 */
export function TimerBar({
  remainingMs,
  totalSec,
  className,
}: {
  remainingMs: number;
  totalSec: number;
  className?: string;
}) {
  const total = Math.max(1, totalSec * 1000);
  const ratio = Math.min(1, Math.max(0, remainingMs / total));
  const seconds = Math.ceil(remainingMs / 1000);
  const urgent = remainingMs <= 5000;

  return (
    <div className={className}>
      <div
        className="bg-border h-3 overflow-hidden rounded-full"
        role="timer"
        aria-label={`Осталось ${seconds} секунд`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-100 ease-linear",
            urgent ? "bg-destructive" : "bg-primary",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}
