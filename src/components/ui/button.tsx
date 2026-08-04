import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
}

// Наведение меняет цвет и тень, но не размер: скачок размера сдвигает соседние
// элементы (MASTER.md, запрет layout-shifting hovers).
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-hover hover:shadow-card",
  // Тёмный текст на янтарном — белый даёт контраст 2.15:1
  accent: "bg-accent text-on-accent hover:bg-accent-hover hover:shadow-card",
  secondary:
    "border-2 border-primary text-primary hover:bg-primary/10 bg-transparent",
  ghost: "text-muted-foreground hover:bg-foreground/5 bg-transparent",
  danger: "bg-destructive text-white hover:opacity-90",
};

const SIZES: Record<Size, string> = {
  md: "min-h-11 px-6 py-3 text-base",
  lg: "min-h-14 px-8 py-4 text-lg",
};

export function Button({
  variant = "primary",
  size = "md",
  block = false,
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[--radius-field] font-semibold transition-[background-color,box-shadow,color] duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
}
