import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";

// Шрифты выбраны с учётом кириллицы: у многих гарнитур, которые подходят
// по стилю, кириллического набора нет, и русский текст свалился бы
// на системный шрифт. Подключены файлами из public/fonts, а не через
// next/font/google — обоснование в шапке src/app/fonts.css.

export const metadata: Metadata = {
  title: "QuizVK",
  description: "Квизы в реальном времени: создание, проведение, лидерборд",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <head>
        {/* Кириллические подмножества грузим заранее: интерфейс русский,
            и без предзагрузки первый экран успевает мигнуть системным шрифтом */}
        <link
          rel="preload"
          href="/fonts/onest-cyrillic.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/russo-one-cyrillic.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
