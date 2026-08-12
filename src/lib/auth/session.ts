/**
 * Сессия пользователя: JWT в httpOnly-куке.
 *
 * Самописная сессия вместо Auth.js — потому что тот же токен должен проверяться
 * в рукопожатии Socket.IO, а не только в HTTP-роутах Next. Здесь это три строки
 * на `jose`, который работает и в Node, и в edge-рантайме middleware.
 * У Auth.js та же задача решается внутренней функцией decode() с точным
 * совпадением соли и имени куки — API, менявшийся между бета-версиями.
 */
import { jwtVerify, SignJWT } from "jose";
import type { Role } from "@/generated/prisma/enums";

export const SESSION_COOKIE = "quizvk_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 дней

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: Role;
}

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET не задан — проверьте .env");
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(getSecret());
}

/** Возвращает null на любой некорректный токен — истёкший, подделанный, обрезанный. */
export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
    });

    const { userId, email, name, role } = payload as Record<string, unknown>;
    if (
      typeof userId !== "string" ||
      typeof email !== "string" ||
      typeof name !== "string" ||
      (role !== "ORGANIZER" && role !== "PARTICIPANT")
    ) {
      return null;
    }

    return { userId, email, name, role };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE_SEC,
};

/** Достаёт токен сессии из заголовка Cookie — нужно в рукопожатии Socket.IO. */
export function readSessionCookie(
  cookieHeader: string | undefined,
): string | undefined {
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }

  return undefined;
}
