import type { Metadata } from "next";
import { Onest, Russo_One } from "next/font/google";
import "./globals.css";

// Шрифты выбраны с учётом кириллицы — автоподбор плагина её не покрывал.
// См. design-system/quizvk/MASTER.md, раздел «Отступления от автогенерации».
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const russoOne = Russo_One({
  variable: "--font-russo-one",
  weight: "400",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "QuizVK",
  description: "Квизы в реальном времени: создание, проведение, лидерборд",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      className={`${onest.variable} ${russoOne.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
