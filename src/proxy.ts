import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

/**
 * В Next 16 middleware переименован в proxy — поведение то же.
 *
 * Первый рубеж: не пускает неавторизованных в кабинеты и не даёт вошедшим
 * снова открыть форму входа. Проверка роли — уже в серверных компонентах
 * (requireRole), потому что здесь нельзя ходить в базу.
 */
const PROTECTED = ["/organizer", "/me"];
const GUEST_ONLY = ["/login", "/register"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const session = await verifySession(
    request.cookies.get(SESSION_COOKIE)?.value,
  );

  if (!session && PROTECTED.some((path) => pathname.startsWith(path))) {
    const url = new URL("/login", request.url);
    // Чтобы после входа вернуть туда, куда человек шёл
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (session && GUEST_ONLY.some((path) => pathname.startsWith(path))) {
    const home = session.role === "ORGANIZER" ? "/organizer" : "/me";
    return NextResponse.redirect(new URL(home, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/organizer/:path*", "/me/:path*", "/login", "/register"],
};
