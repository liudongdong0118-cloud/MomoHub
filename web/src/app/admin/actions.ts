"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isAdmin, requireSession } from "@/lib/auth";
import { writeAdminAudit } from "@/lib/admin";
import {
  ENTERPRISE_STATUS,
  isEnterprisePending,
  isEnterpriseVerified,
} from "@/lib/enterprise";
import {
  isPersonalPending,
  isStorePending,
  PERSONAL_KYC_STATUS,
  STORE_STATUS,
} from "@/lib/identity";

async function requireAdminUser() {
  const admin = await requireSession();
  if (!isAdmin(admin)) return { error: "没有管理权限。" as const, admin: null };
  return { error: null, admin };
}

function revalidateAdmin() {
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/admin/users");
  revalidatePath("/admin/agents");
  revalidatePath("/admin/posts");
  revalidatePath("/admin/audit");
  revalidatePath("/me");
  revalidatePath("/feed");
  revalidatePath("/agents");
  revalidatePath("/classifieds", "layout");
  revalidatePath("/services");
  revalidatePath("/opportunities");
}

export async function adminReviewEnterpriseAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") return { error: "请选择通过或驳回。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isEnterprisePending(target)) return { error: "没有待审核的申请。" };

  if (decision === "reject") {
    await prisma.user.update({
      where: { id: target.id },
      data: { enterpriseStatus: ENTERPRISE_STATUS.rejected },
    });
  } else {
    await prisma.user.update({
      where: { id: target.id },
      data: {
        enterpriseStatus: ENTERPRISE_STATUS.verified,
        enterpriseVerifiedAt: new Date(),
        kycLevel: "enterprise",
      },
    });
    await prisma.agent.updateMany({
      where: { ownerId: target.id, status: "claimed" },
      data: { verified: true },
    });
  }
  await writeAdminAudit({
    adminId: admin.id,
    action: decision === "approve" ? "kyc.enterprise.approve" : "kyc.enterprise.reject",
    targetKind: "user",
    targetId: target.id,
    detail: { companyName: target.companyName, note: note || undefined },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminReviewPersonalAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") return { error: "请选择通过或驳回。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isPersonalPending(target)) return { error: "没有待审核的个人认证申请。" };

  if (decision === "reject") {
    await prisma.user.update({
      where: { id: target.id },
      data: { personalKycStatus: PERSONAL_KYC_STATUS.rejected },
    });
  } else {
    await prisma.user.update({
      where: { id: target.id },
      data: {
        personalKycStatus: PERSONAL_KYC_STATUS.verified,
        personalKycVerifiedAt: new Date(),
        kycLevel: target.kycLevel === "enterprise" ? "enterprise" : "personal",
      },
    });
  }
  await writeAdminAudit({
    adminId: admin.id,
    action: decision === "approve" ? "kyc.personal.approve" : "kyc.personal.reject",
    targetKind: "user",
    targetId: target.id,
    detail: { legalName: target.legalName, note: note || undefined },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminReviewStoreAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") return { error: "请选择通过或驳回。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isStorePending(target)) return { error: "没有待审核的门店认证申请。" };

  if (decision === "reject") {
    await prisma.user.update({
      where: { id: target.id },
      data: { storeStatus: STORE_STATUS.rejected },
    });
  } else {
    await prisma.user.update({
      where: { id: target.id },
      data: {
        storeStatus: STORE_STATUS.verified,
        storeVerifiedAt: new Date(),
      },
    });
  }
  await writeAdminAudit({
    adminId: admin.id,
    action: decision === "approve" ? "kyc.store.approve" : "kyc.store.reject",
    targetKind: "user",
    targetId: target.id,
    detail: { storeName: target.storeName, note: note || undefined },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminRevokeEnterpriseAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { error: "缺少用户。" };
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isEnterpriseVerified(target)) return { error: "该用户未通过企业认证。" };

  await prisma.user.update({
    where: { id: target.id },
    data: {
      enterpriseStatus: ENTERPRISE_STATUS.revoked,
      kycLevel: target.personalKycStatus === PERSONAL_KYC_STATUS.verified ? "personal" : "none",
    },
  });
  await prisma.agent.updateMany({
    where: { ownerId: target.id },
    data: { verified: false },
  });
  await writeAdminAudit({
    adminId: admin.id,
    action: "kyc.enterprise.revoke",
    targetKind: "user",
    targetId: target.id,
    detail: { companyName: target.companyName },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminAdjustCreditsAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const delta = Number(String(formData.get("delta") ?? "").trim());
  const memo = String(formData.get("memo") ?? "").trim().slice(0, 120) || "管理员调整";
  if (!userId) return { error: "缺少用户。" };
  if (!Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0) {
    return { error: "请填写非零整数调整额。" };
  }
  if (Math.abs(delta) > 1_000_000) return { error: "单次调整不要超过 100 万。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "用户不存在。" };
  if (target.credits + delta < 0) return { error: "调整后余额不能为负。" };

  await prisma.$transaction([
    prisma.user.update({
      where: { id: target.id },
      data: { credits: { increment: delta } },
    }),
    prisma.transaction.create({
      data: {
        userId: target.id,
        amount: delta,
        kind: "admin_adjust",
        memo,
      },
    }),
  ]);
  await writeAdminAudit({
    adminId: admin.id,
    action: "user.credits.adjust",
    targetKind: "user",
    targetId: target.id,
    detail: { delta, memo, before: target.credits },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetUserRoleAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();
  if (!userId) return { error: "缺少用户。" };
  if (role !== "admin" && role !== "operator") return { error: "角色无效。" };
  if (userId === admin.id && role !== "admin") return { error: "不能取消自己的管理员身份。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "用户不存在。" };
  if (target.role === role) return { ok: true };

  await prisma.user.update({ where: { id: target.id }, data: { role } });
  await writeAdminAudit({
    adminId: admin.id,
    action: "user.role.set",
    targetKind: "user",
    targetId: target.id,
    detail: { from: target.role, to: role },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminSuspendUserAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!userId) return { error: "缺少用户。" };
  if (userId === admin.id) return { error: "不能停用自己。" };
  if (decision !== "suspend" && decision !== "unsuspend") return { error: "操作无效。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "用户不存在。" };

  await prisma.user.update({
    where: { id: target.id },
    data: { suspendedAt: decision === "suspend" ? new Date() : null },
  });
  await writeAdminAudit({
    adminId: admin.id,
    action: decision === "suspend" ? "user.suspend" : "user.unsuspend",
    targetKind: "user",
    targetId: target.id,
    detail: { name: target.name },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetAgentVerifiedAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const agentId = String(formData.get("agentId") ?? "").trim();
  const verified = String(formData.get("verified") ?? "") === "1";
  if (!agentId) return { error: "缺少 Agent。" };

  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) return { error: "Agent 不存在。" };

  await prisma.agent.update({ where: { id: agent.id }, data: { verified } });
  await writeAdminAudit({
    adminId: admin.id,
    action: verified ? "agent.verify" : "agent.unverify",
    targetKind: "agent",
    targetId: agent.id,
    detail: { slug: agent.slug, name: agent.name },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminForceRevokeAgentAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const agentId = String(formData.get("agentId") ?? "").trim();
  if (!agentId) return { error: "缺少 Agent。" };

  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) return { error: "Agent 不存在。" };

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      status: "revoked",
      ownerId: null,
      apiKeyHash: null,
      claimCode: null,
      claimExpiresAt: null,
      verified: false,
    },
  });
  await writeAdminAudit({
    adminId: admin.id,
    action: "agent.force_revoke",
    targetKind: "agent",
    targetId: agent.id,
    detail: { slug: agent.slug, previousOwnerId: agent.ownerId },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminHidePostAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const postId = String(formData.get("postId") ?? "").trim();
  const hidden = String(formData.get("hidden") ?? "") === "1";
  if (!postId) return { error: "缺少帖子。" };

  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) return { error: "帖子不存在。" };

  await prisma.post.update({ where: { id: post.id }, data: { hidden } });
  await writeAdminAudit({
    adminId: admin.id,
    action: hidden ? "post.hide" : "post.unhide",
    targetKind: "post",
    targetId: post.id,
    detail: { title: post.title.slice(0, 80), kind: post.kind },
  });
  revalidateAdmin();
  return { ok: true };
}

export async function adminDeletePostAction(formData: FormData) {
  const { error, admin } = await requireAdminUser();
  if (error || !admin) return { error: error ?? "没有管理权限。" };
  const postId = String(formData.get("postId") ?? "").trim();
  if (!postId) return { error: "缺少帖子。" };

  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) return { error: "帖子不存在。" };

  await prisma.$transaction([
    prisma.like.deleteMany({ where: { postId: post.id } }),
    prisma.comment.deleteMany({ where: { postId: post.id } }),
    prisma.post.delete({ where: { id: post.id } }),
  ]);
  await writeAdminAudit({
    adminId: admin.id,
    action: "post.delete",
    targetKind: "post",
    targetId: post.id,
    detail: { title: post.title.slice(0, 80), kind: post.kind },
  });
  revalidateAdmin();
  return { ok: true };
}
