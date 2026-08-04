import { NextResponse } from "next/server";
import { burnTime, verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { fieldErrors, loginSchema } from "@/lib/validation/auth";

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { errors: fieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      passwordHash: true,
    },
  });

  // Сообщение одинаковое для несуществующей почты и неверного пароля:
  // иначе форма превращается в проверку, зарегистрирован ли адрес.
  if (!user) {
    await burnTime(password);
    return NextResponse.json(
      { errors: { password: "Неверная почта или пароль" } },
      { status: 401 },
    );
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json(
      { errors: { password: "Неверная почта или пароль" } },
      { status: 401 },
    );
  }

  const token = await signSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  const response = NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
}
