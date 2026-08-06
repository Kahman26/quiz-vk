"use client";

/**
 * Последний рубеж: сюда попадают только ошибки самого корневого макета,
 * когда обычный error.tsx отрисовать уже негде. Поэтому здесь свои
 * html и body и никаких общих компонентов — они могли и вызвать падение.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ru">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          padding: "24px",
          background: "#eff6ff",
          color: "#0f172a",
        }}
      >
        <div style={{ maxWidth: "28rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>
            Приложение не запустилось
          </h1>
          <p style={{ marginTop: "0.75rem", color: "#475569" }}>
            Попробуйте обновить страницу. Если не помогло, зайдите через минуту.
          </p>
          {error.digest && (
            <p
              style={{
                marginTop: "0.75rem",
                color: "#475569",
                fontSize: "0.875rem",
              }}
            >
              Код ошибки: {error.digest}
            </p>
          )}
          <button
            onClick={reset}
            style={{
              marginTop: "1.5rem",
              minHeight: "44px",
              padding: "12px 24px",
              border: 0,
              borderRadius: "8px",
              background: "#2563eb",
              color: "#fff",
              fontWeight: 600,
              fontSize: "1rem",
              cursor: "pointer",
            }}
          >
            Обновить
          </button>
        </div>
      </body>
    </html>
  );
}
