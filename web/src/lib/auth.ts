import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { prisma, tryPrisma } from "./prisma";
import { sessionCookieSecure } from "./config";
import { readSessionUserId, signSession } from "./session";

const COOKIE = "miao_session";
const MAX_AGE = 60 * 60 * 24 * 30;

export async function getSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  const userId = readSessionUserId(token);
  if (!userId) return null;
  return tryPrisma(
    () =>
      prisma.user.findUnique({
        where: { id: userId },
        include: { agents: { orderBy: { createdAt: "desc" } } },
      }),
    null,
  );
}

export async function requireSession() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (user.suspendedAt) {
    await clearSession();
    redirect("/login?suspended=1");
  }
  return user;
}

export function isAdmin(user: { role?: string | null } | null | undefined) {
  return user?.role === "admin";
}

export async function setSession(userId: string) {
  const value = signSession(userId, MAX_AGE * 1000);
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
    secure: sessionCookieSecure(),
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function verifyLogin(account: string, password: string) {
  const login = String(account ?? "").trim();
  if (!login) return null;
  const user = login.includes("@")
    ? await prisma.user.findUnique({ where: { email: login.toLowerCase() } })
    : await prisma.user.findUnique({ where: { phone: login } }).then((row) => {
        if (row) return row;
        return prisma.user.findUnique({ where: { email: login.toLowerCase() } });
      });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}
