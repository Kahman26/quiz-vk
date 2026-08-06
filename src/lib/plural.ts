/**
 * Склонение существительного при числе. «3 участников» вместо «3 участника»
 * бросается в глаза сразу и портит впечатление от готового продукта.
 *
 * Формы: 1 участник, 2 участника, 5 участников.
 */
export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;

  // 11–14 всегда берут форму множественного числа, несмотря на последнюю цифру
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function withPlural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  return `${count} ${plural(count, one, few, many)}`;
}

/** Секунды с запятой в качестве десятичного разделителя, как принято в русском */
export function formatSeconds(ms: number | null): string {
  if (ms === null) return "—";
  return `${(ms / 1000).toFixed(1).replace(".", ",")} с`;
}
