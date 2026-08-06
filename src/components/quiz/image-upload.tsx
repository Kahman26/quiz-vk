"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

const MAX_SIDE = 1400;
const JPEG_QUALITY = 0.85;

/**
 * Уменьшает картинку до отправки. Снимок с телефона весит 5–10 МБ, а на экране
 * ведущего занимает от силы 800px по высоте — гонять оригинал через сеть и хранить
 * его в БД нет смысла. Прозрачность PNG сохраняем, остальное переводим в JPEG.
 */
async function downscale(
  file: File,
): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  // GIF может быть анимированным — пережатие убило бы анимацию
  if (file.type === "image/gif" || scale === 1) {
    bitmap.close();
    return { blob: file, width: bitmap.width, height: bitmap.height };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const keepAlpha = file.type === "image/png" || file.type === "image/webp";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(
      resolve,
      keepAlpha ? "image/png" : "image/jpeg",
      keepAlpha ? undefined : JPEG_QUALITY,
    ),
  );

  return { blob: blob ?? file, width, height };
}

interface ImageUploadProps {
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  className?: string;
}

export function ImageUpload({
  value,
  onChange,
  label,
  className,
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);

    try {
      const { blob, width, height } = await downscale(file);

      const form = new FormData();
      form.append("file", blob, file.name);
      form.append("width", String(width));
      form.append("height", String(height));

      const response = await fetch("/api/images", {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      if (!response.ok) {
        setError(body.message ?? "Не удалось загрузить");
        return;
      }

      onChange(body.url);
    } catch {
      setError("Не удалось обработать файл");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <p className="mb-1.5 text-sm font-semibold">{label}</p>

      {value ? (
        <div className="flex items-start gap-3">
          {/* Обычный img, а не next/image: адрес динамический и уже отдаётся
              с иммутабельным кешем, оптимизатор здесь ничего не добавит */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt=""
            className="border-border max-h-32 rounded-[--radius-field] border"
          />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-destructive hover:bg-destructive/10 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[--radius-field] px-3 py-2 text-sm font-semibold transition-colors duration-200"
          >
            Убрать
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className={cn(
            "border-border text-muted-foreground w-full cursor-pointer rounded-[--radius-field] border border-dashed p-6 text-sm transition-colors duration-200",
            "hover:border-primary hover:text-primary disabled:cursor-wait",
          )}
        >
          {busy ? "Загружаем…" : "Выбрать изображение"}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />

      {error && (
        <p
          role="alert"
          className="text-destructive mt-1.5 text-sm font-semibold"
        >
          {error}
        </p>
      )}
    </div>
  );
}
