import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = { title: "Вход — QuizVK" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="mx-auto w-full max-w-md p-6 py-16">
      <h1 className="mb-6 text-3xl">Вход</h1>

      <LoginForm next={typeof next === "string" ? next : undefined} />

      <p className="text-muted-foreground mt-4 text-center text-sm">
        Нет аккаунта?{" "}
        <Link href="/register" className="text-primary font-semibold">
          Зарегистрироваться
        </Link>
      </p>
    </main>
  );
}
