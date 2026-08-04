import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata = { title: "Регистрация — QuizVK" };

export default function RegisterPage() {
  return (
    <main className="mx-auto w-full max-w-md p-6 py-16">
      <h1 className="mb-6 text-3xl">Регистрация</h1>

      <RegisterForm />

      <p className="text-muted-foreground mt-4 text-center text-sm">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="text-primary font-semibold">
          Войти
        </Link>
      </p>
    </main>
  );
}
