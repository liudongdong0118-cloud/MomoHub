import { redirect } from "next/navigation";
import { getSession, isAdmin, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function requireAdmin() {
  const user = await requireSession();
  if (!isAdmin(user)) redirect("/me");
  if (user.suspendedAt) redirect("/login?suspended=1");
  return user;
}

export async function getAdminOrNull() {
  const user = await getSession();
  if (!user || !isAdmin(user) || user.suspendedAt) return null;
  return user;
}

export async function writeAdminAudit(input: {
  adminId: string;
  action: string;
  targetKind: string;
  targetId: string;
  detail?: Record<string, unknown>;
}) {
  await prisma.adminAuditLog.create({
    data: {
      adminId: input.adminId,
      action: input.action,
      targetKind: input.targetKind,
      targetId: input.targetId,
      detail: JSON.stringify(input.detail ?? {}),
    },
  });
}

/** 前台与公开 API 只展示未隐藏帖 */
export const publicPostWhere = { hidden: false } as const;
