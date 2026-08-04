import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";

/** Текущий пользователь или null. Для серверных компонентов и роут-хендлеров. */
export async function getCurrentUser(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** Пускает дальше только вошедших. Иначе уводит на страницу входа. */
export async function requireUser(): Promise<SessionPayload> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Пускает дальше только нужную роль. Чужой кабинет не показывает и не отдаёт 403,
 * а перенаправляет в свой — так пользователь не упирается в тупик.
 */
export async function requireRole(role: Role): Promise<SessionPayload> {
  const user = await requireUser();
  if (user.role !== role) redirect(dashboardPathFor(user.role));
  return user;
}

export function dashboardPathFor(role: Role): string {
  return role === "ORGANIZER" ? "/organizer" : "/me";
}
