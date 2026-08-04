import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Текст ошибки. Показывается под полем — там, где взгляд уже находится. */
  error?: string;
  hint?: ReactNode;
}

export function Field({
  label,
  error,
  hint,
  id,
  className,
  ...props
}: FieldProps) {
  const inputId = id ?? props.name;
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;

  return (
    <div className="mb-4">
      {/* Видимый лейбл, а не плейсхолдер: плейсхолдер исчезает при вводе */}
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>

      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "bg-surface min-h-11 w-full rounded-[--radius-field] border px-4 py-3 text-base transition-colors duration-200",
          "focus:border-primary focus:ring-primary/20 focus:ring-3 focus:outline-none",
          error ? "border-destructive border-2" : "border-border",
          className,
        )}
        {...props}
      />

      {error && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-destructive mt-1.5 text-sm font-semibold"
        >
          {error}
        </p>
      )}

      {!error && hint && (
        <p
          id={`${inputId}-hint`}
          className="text-muted-foreground mt-1.5 text-sm"
        >
          {hint}
        </p>
      )}
    </div>
  );
}
