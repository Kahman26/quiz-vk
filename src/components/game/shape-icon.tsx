/**
 * Значок варианта ответа. Форма дублирует цвет: пара красный/зелёный
 * неразличима при дальтонизме, а участник ещё и сверяет свою плитку
 * с экраном ведущего — по форме это делать надёжнее, чем по оттенку.
 */
const SHAPES = [
  { path: "M16 4 L29 28 H3 Z", label: "треугольник" },
  { path: "M16 3 L29 16 L16 29 L3 16 Z", label: "ромб" },
  { path: "M16 3 A13 13 0 1 0 16 29 A13 13 0 1 0 16 3 Z", label: "круг" },
  {
    path: "M6 6 H26 A2 2 0 0 1 28 8 V24 A2 2 0 0 1 26 26 H6 A2 2 0 0 1 4 24 V8 A2 2 0 0 1 6 6 Z",
    label: "квадрат",
  },
  {
    path: "M16 3 L20 12 L30 13 L22 20 L25 30 L16 24 L7 30 L10 20 L2 13 L12 12 Z",
    label: "звезда",
  },
  { path: "M16 28 L5 17 A7 7 0 0 1 16 8 A7 7 0 0 1 27 17 Z", label: "сердце" },
];

export const SHAPE_COUNT = SHAPES.length;

export function shapeLabel(index: number): string {
  return SHAPES[index % SHAPES.length].label;
}

export function ShapeIcon({
  index,
  size = 32,
  className,
}: {
  index: number;
  size?: number;
  className?: string;
}) {
  const shape = SHAPES[index % SHAPES.length];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label={shape.label}
    >
      <path d={shape.path} fill="currentColor" />
    </svg>
  );
}

/** Цвета плиток из дизайн-системы, в порядке позиций */
export const ANSWER_COLORS = [
  "var(--answer-1)",
  "var(--answer-2)",
  "var(--answer-3)",
  "var(--answer-4)",
  "var(--secondary)",
  "var(--primary)",
];
