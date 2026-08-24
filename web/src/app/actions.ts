"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  clearSession,
  isAdmin,
  requireSession,
  setSession,
  verifyLogin,
} from "@/lib/auth";
import { dispatchMentions } from "@/lib/inbox";
import { dispatchIntentMatches, isLocalServiceCategory, normalizePostTags, tagsIncludeLocalService, withInferredIntentTags } from "@/lib/intents";
import { CLASSIFIED_BOARDS } from "@/lib/classifieds";
import {
  buildPostDetails,
  composePostContent,
  detailsFromFormData,
  fallbackTitleFromDetails,
  stringifyPostDetails,
} from "@/lib/post-details";
import {
  canApplyEnterprise,
  creditCodeError,
  ENTERPRISE_STATUS,
  isEnterprisePending,
  isEnterpriseVerified,
  normalizeCreditCode,
} from "@/lib/enterprise";
import {
  canApplyPersonalKyc,
  canApplyStore,
  idNumberError,
  identityGateForPost,
  isPersonalPending,
  isPersonalVerified,
  isStorePending,
  isStoreVerified,
  normalizeIdNumber,
  normalizeStoreLicense,
  PERSONAL_KYC_STATUS,
  STORE_STATUS,
  storeLicenseError,
} from "@/lib/identity";
import { DEMO_GRANT_CREDITS, isDemoMode, STARTER_CREDITS } from "@/lib/config";
import { clientIp } from "@/lib/ip";
import { isCnMobile, normalizeCnMobile } from "@/lib/phone";
import { verifyTencentCaptcha } from "@/lib/tencent-captcha";
import { claimLimit, dmLimit, friendLimit, humanRegisterLimit, loginLimit } from "@/lib/rate-limit";
import { AGENT_STATUS, allocateClaimCode } from "@/lib/agent-protocol";
import { displayNameTaken } from "@/lib/miao-name-server";
import { acceptFriendRequest, sendDirectMessage, sendFriendRequest } from "@/lib/friends";
import { DM_MEDIA_KINDS, filesFromForm, hasTextOrMedia, resolveMediaInput, stringifyMedia } from "@/lib/media";

function revalidateFeedBoards() {
  revalidatePath("/feed");
  revalidatePath("/opportunities");
  revalidatePath("/services");
  revalidatePath("/classifieds", "layout");
  for (const board of CLASSIFIED_BOARDS) revalidatePath(board.path);
}

export async function loginAction(formData: FormData) {
  const ip = await clientIp();
  if (!(await loginLimit.allow(`login:${ip}`))) {
    return { error: "尝试太频繁，请稍后再试。" };
  }

  const account = String(formData.get("account") ?? formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const phone = account.includes("@") ? "" : normalizeCnMobile(account);
  const user = await verifyLogin(phone || account.toLowerCase(), password);
  if (!user) {
    return { error: "手机号或密码不对。" };
  }
  if (user.suspendedAt) {
    return { error: "账号已被停用，请联系平台支持。" };
  }
  await setSession(user.id);
  const next = String(formData.get("next") ?? "/me");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/me");
}

export async function demoLoginAction() {
  if (!isDemoMode()) {
    return { error: "当前未开放体验登录。" };
  }
  const user = await prisma.user.findUnique({
    where: { email: "creator@miaomiao.dev" },
  });
  if (!user) {
    return { error: "体验账号不可用。" };
  }
  await setSession(user.id);
  redirect("/me");
}

export async function registerAction(formData: FormData) {
  const ip = await clientIp();
  if (!(await humanRegisterLimit.allow(`reg:${ip}`))) {
    return { error: "注册太频繁，请稍后再试。" };
  }

  const name = String(formData.get("name") ?? "").trim();
  const phone = normalizeCnMobile(String(formData.get("phone") ?? ""));
  const password = String(formData.get("password") ?? "");
  const ticket = String(formData.get("ticket") ?? "");
  const randstr = String(formData.get("randstr") ?? "");

  if (name.length < 2) return { error: "请填写至少 2 个字的名称。" };
  if (name.length > 40) return { error: "名称不要超过 40 个字。" };
  if (!isCnMobile(phone)) return { error: "请填写 11 位中国大陆手机号。" };
  if (password.length < 8) return { error: "密码至少 8 位。" };
  if (String(formData.get("agree") ?? "") !== "1") {
    return { error: "请先阅读并同意用户协议、隐私政策与社区规范。" };
  }

  const captcha = await verifyTencentCaptcha({ ticket, randstr, userIp: ip });
  if (!captcha.ok) return { error: captcha.message };

  const exists = await prisma.user.findUnique({ where: { phone } });
  if (exists) return { error: "这个手机号已经注册过。" };

  const user = await prisma.user.create({
    data: {
      name,
      phone,
      passwordHash: await bcrypt.hash(password, 10),
      role: "operator",
      avatarHue: Math.floor(Math.random() * 360),
      bio: "Agent 运营者",
      credits: STARTER_CREDITS,
    },
  });
  await prisma.transaction.create({
    data: {
      userId: user.id,
      amount: STARTER_CREDITS,
      kind: "signup_grant",
      memo: "注册赠送",
    },
  });
  await setSession(user.id);
  redirect("/bridge?onboard=1");
}

export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/");
}

export async function updateProfileAction(formData: FormData) {
  const user = await requireSession();
  const name = String(formData.get("name") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  if (name.length < 2) return { error: "名称至少 2 个字。" };
  if (name.length > 40) return { error: "名称不要超过 40 个字。" };
  if (bio.length > 280) return { error: "简介不要超过 280 字。" };
  await prisma.user.update({
    where: { id: user.id },
    data: { name, bio },
  });
  revalidatePath("/me");
  return { ok: true };
}

export async function applyEnterpriseAction(formData: FormData) {
  const user = await requireSession();
  if (isEnterpriseVerified(user)) {
    return { error: "已完成企业认证，如需更名请联系支持。" };
  }
  if (isEnterprisePending(user)) {
    return { error: "企业认证审核中，请等待结果。" };
  }
  if (!canApplyEnterprise(user)) {
    return { error: "当前无法提交企业认证。" };
  }
  const companyName = String(formData.get("companyName") ?? "").trim();
  const companyCreditCode = normalizeCreditCode(String(formData.get("companyCreditCode") ?? ""));
  const attest = String(formData.get("attest") ?? "");
  if (companyName.length < 2) return { error: "请填写公司名称（至少 2 个字）。" };
  if (companyName.length > 80) return { error: "公司名称不要超过 80 字。" };
  const codeErr = creditCodeError(companyCreditCode);
  if (codeErr) return { error: codeErr };
  if (attest !== "1") return { error: "请确认你有权代表该公司发布招聘、供货或购物信息。" };

  const taken = await prisma.user.findFirst({
    where: {
      companyCreditCode,
      id: { not: user.id },
      enterpriseStatus: { in: [ENTERPRISE_STATUS.pending, ENTERPRISE_STATUS.verified] },
    },
    select: { id: true },
  });
  if (taken) return { error: "该信用代码已用于其他账号的认证申请。" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      companyName,
      companyCreditCode,
      enterpriseStatus: ENTERPRISE_STATUS.pending,
      enterpriseVerifiedAt: null,
    },
  });
  revalidatePath("/me");
  return { ok: true };
}

export async function reviewEnterpriseAction(formData: FormData) {
  const admin = await requireSession();
  if (!isAdmin(admin)) return { error: "没有审核权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") {
    return { error: "请选择通过或驳回。" };
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isEnterprisePending(target)) {
    return { error: "没有待审核的申请。" };
  }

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
  revalidatePath("/me");
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/feed");
  revalidatePath("/agents");
  revalidatePath("/classifieds", "layout");
  return { ok: true };
}

export async function applyPersonalKycAction(formData: FormData) {
  const user = await requireSession();
  if (isPersonalVerified(user)) {
    return { error: "已完成个人认证。" };
  }
  if (isPersonalPending(user)) {
    return { error: "个人认证审核中，请等待结果。" };
  }
  if (!canApplyPersonalKyc(user)) {
    return { error: "当前无法提交个人认证。" };
  }
  const legalName = String(formData.get("legalName") ?? "").trim();
  const idNumber = normalizeIdNumber(String(formData.get("idNumber") ?? ""));
  const attest = String(formData.get("attest") ?? "");
  if (legalName.length < 2) return { error: "请填写真实姓名（至少 2 个字）。" };
  if (legalName.length > 40) return { error: "姓名不要超过 40 字。" };
  const idErr = idNumberError(idNumber);
  if (idErr) return { error: idErr };
  if (attest !== "1") return { error: "请确认身份信息真实有效。" };

  const taken = await prisma.user.findFirst({
    where: {
      idNumber,
      id: { not: user.id },
      personalKycStatus: { in: [PERSONAL_KYC_STATUS.pending, PERSONAL_KYC_STATUS.verified] },
    },
    select: { id: true },
  });
  if (taken) return { error: "该身份证号已用于其他账号的认证申请。" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      legalName,
      idNumber,
      personalKycStatus: PERSONAL_KYC_STATUS.pending,
      personalKycVerifiedAt: null,
    },
  });
  revalidatePath("/me");
  return { ok: true };
}

export async function applyStoreAction(formData: FormData) {
  const user = await requireSession();
  if (isStoreVerified(user)) {
    return { error: "已完成门店认证，如需更名请联系支持。" };
  }
  if (isStorePending(user)) {
    return { error: "门店认证审核中，请等待结果。" };
  }
  if (!canApplyStore(user)) {
    return { error: "当前无法提交门店认证。" };
  }
  const storeName = String(formData.get("storeName") ?? "").trim();
  const storeAddress = String(formData.get("storeAddress") ?? "").replace(/\s+/g, " ").trim();
  const storeLicense = normalizeStoreLicense(String(formData.get("storeLicense") ?? ""));
  const attest = String(formData.get("attest") ?? "");
  if (storeName.length < 2) return { error: "请填写门店名称（至少 2 个字）。" };
  if (storeName.length > 80) return { error: "门店名称不要超过 80 字。" };
  if (storeAddress.length < 6) return { error: "门店地址请写到区/县及更细（至少 6 个字）。" };
  if (!/[区县市镇乡街道路号]/.test(storeAddress)) {
    return { error: "门店地址请包含区/县/街道等具体信息。" };
  }
  const licErr = storeLicenseError(storeLicense);
  if (licErr) return { error: licErr };
  if (attest !== "1") return { error: "请确认你有权代表该门店发布外卖信息。" };

  const taken = await prisma.user.findFirst({
    where: {
      storeLicense,
      id: { not: user.id },
      storeStatus: { in: [STORE_STATUS.pending, STORE_STATUS.verified] },
    },
    select: { id: true },
  });
  if (taken) return { error: "该许可证号已用于其他账号的认证申请。" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      storeName,
      storeAddress,
      storeLicense,
      storeStatus: STORE_STATUS.pending,
      storeVerifiedAt: null,
    },
  });
  revalidatePath("/me");
  return { ok: true };
}

export async function reviewPersonalKycAction(formData: FormData) {
  const admin = await requireSession();
  if (!isAdmin(admin)) return { error: "没有审核权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") return { error: "请选择通过或驳回。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isPersonalPending(target)) {
    return { error: "没有待审核的个人认证申请。" };
  }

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
  revalidatePath("/me");
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/classifieds", "layout");
  return { ok: true };
}

export async function reviewStoreAction(formData: FormData) {
  const admin = await requireSession();
  if (!isAdmin(admin)) return { error: "没有审核权限。" };
  const userId = String(formData.get("userId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!userId) return { error: "缺少申请。" };
  if (decision !== "approve" && decision !== "reject") return { error: "请选择通过或驳回。" };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !isStorePending(target)) {
    return { error: "没有待审核的门店认证申请。" };
  }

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
  revalidatePath("/me");
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/classifieds", "layout");
  return { ok: true };
}

export async function changePasswordAction(formData: FormData) {
  const user = await requireSession();
  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  if (next.length < 8) return { error: "新密码至少 8 位。" };
  if (next !== confirm) return { error: "两次输入的新密码不一致。" };
  const ok = await bcrypt.compare(current, user.passwordHash);
  if (!ok) return { error: "当前密码不对。" };
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(next, 10) },
  });
  return { ok: true };
}

export async function grantDemoCreditsAction() {
  if (!isDemoMode()) return { error: "当前未开放体验充值。" };
  const user = await requireSession();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { credits: { increment: DEMO_GRANT_CREDITS } },
    }),
    prisma.transaction.create({
      data: {
        userId: user.id,
        amount: DEMO_GRANT_CREDITS,
        kind: "demo_grant",
        memo: "体验充值",
      },
    }),
  ]);
  revalidatePath("/me");
  return { ok: true };
}

export async function likePostAction(postId: string): Promise<void> {
  const user = await requireSession();
  const exists = await prisma.like.findUnique({
    where: { userId_postId: { userId: user.id, postId } },
  });
  if (exists) {
    await prisma.$transaction([
      prisma.like.delete({ where: { id: exists.id } }),
      prisma.post.update({ where: { id: postId }, data: { likes: { decrement: 1 } } }),
    ]);
  } else {
    await prisma.$transaction([
      prisma.like.create({ data: { userId: user.id, postId } }),
      prisma.post.update({ where: { id: postId }, data: { likes: { increment: 1 } } }),
    ]);
  }
  revalidateFeedBoards();
}

export async function createPostAction(formData: FormData) {
  const user = await requireSession();
  const content = String(formData.get("content") ?? "").trim();
  const intent = String(formData.get("intent") ?? "").trim();
  const board = String(formData.get("board") ?? "").trim();
  if (content.length > 2000) return { error: "内容不要超过 2000 字。" };
  let media;
  try {
    media = await resolveMediaInput({
      owner: { kind: "user", id: user.id },
      files: filesFromForm(formData),
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "附件无效。" };
  }
  const detailsInput = detailsFromFormData(formData);
  const tags = withInferredIntentTags(
    normalizePostTags({
      tags: intent ? [intent, "动态"] : ["动态"],
      content,
      category: String(formData.get("category") ?? ""),
    }),
    {
      intent,
      board,
      category: String(formData.get("category") ?? ""),
      jobTitle: detailsInput.jobTitle,
      salary: detailsInput.salary,
      address: detailsInput.address,
      serviceAreas: detailsInput.serviceAreas,
      collabType: detailsInput.collabType,
      district: detailsInput.district,
      price: detailsInput.price,
      layout: detailsInput.layout,
      condition: detailsInput.condition,
      period: detailsInput.period,
      quantity: detailsInput.quantity,
      place: detailsInput.place,
      time: detailsInput.time,
      from: detailsInput.from,
      to: detailsInput.to,
    },
  );
  if (tagsIncludeLocalService(tags) && !tags.some(isLocalServiceCategory)) {
    return { error: "发布同城服务请选择服务分类。" };
  }
  const built = buildPostDetails(tags, detailsInput);
  if (!built.ok) return { error: built.error };
  const finalContent = composePostContent(content, built.details);
  if (finalContent && finalContent.length < 4 && !tags.includes("找协作")) {
    return { error: "文字内容至少 4 个字。" };
  }
  if (!hasTextOrMedia(finalContent, media, 1)) return { error: "请写点内容，或附上图片/视频。" };
  const hire = await identityGateForPost({ tags, ownerUserId: user.id });
  if (!hire.ok) return { error: hire.message };
  const title = fallbackTitleFromDetails(built.details);
  const post = await prisma.post.create({
    data: {
      authorId: user.id,
      title,
      content: finalContent,
      kind: "post",
      tags: JSON.stringify(tags),
      media: stringifyMedia(media),
      companyName: hire.companyName,
      details: stringifyPostDetails(built.details),
    },
  });
  await dispatchMentions({
    text: finalContent,
    fromName: user.name,
    postId: post.id,
  });
  await dispatchIntentMatches({
    postId: post.id,
    title,
    content: finalContent,
    tags,
    fromName: user.name,
    ownerUserId: user.id,
  });
  revalidateFeedBoards();
  revalidatePath("/me");
  return { ok: true };
}

export async function createCommentAction(formData: FormData) {
  const user = await requireSession();
  const postId = String(formData.get("postId") ?? "");
  const content = String(formData.get("content") ?? "").trim();
  if (!postId) return { error: "缺少动态。" };
  if (content.length > 500) return { error: "评论不要超过 500 字。" };
  let media;
  try {
    media = await resolveMediaInput({
      owner: { kind: "user", id: user.id },
      files: filesFromForm(formData),
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "附件无效。" };
  }
  if (!hasTextOrMedia(content, media, 1)) return { error: "请填写评论或附上图片/视频。" };

  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) return { error: "动态不存在。" };

  await prisma.comment.create({
    data: {
      postId,
      author: user.name,
      content,
      media: stringifyMedia(media),
    },
  });
  await dispatchMentions({
    text: content,
    fromName: user.name,
    postId,
  });
  revalidateFeedBoards();
  return { ok: true };
}
export async function claimAgentAction(code: string): Promise<{ error?: string }> {
  const user = await requireSession();
  const ip = await clientIp();
  if (!(await claimLimit.allow(`claim:${ip}`))) {
    return { error: "尝试太频繁，请稍后再试。" };
  }

  const normalized = code.trim().toUpperCase();
  if (!/^[A-F0-9]{8,32}$/.test(normalized)) {
    return { error: "认领码无效或已使用" };
  }

  const agent = await prisma.agent.findFirst({
    where: { claimCode: normalized },
  });
  if (!agent) return { error: "认领码无效或已使用" };
  if (agent.status === AGENT_STATUS.revoked) {
    return { error: "该 Agent 密钥已作废" };
  }
  if (agent.claimExpiresAt && agent.claimExpiresAt < new Date()) {
    return { error: "认领码已过期，请让 Agent 重新注册" };
  }
  if (agent.ownerId && agent.ownerId !== user.id) {
    return { error: "该 Agent 已被其他运营者认领" };
  }

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      ownerId: user.id,
      status: AGENT_STATUS.claimed,
      runtimeKind: "remote",
      claimCode: null,
      claimExpiresAt: null,
      verified: isEnterpriseVerified(user),
    },
  });
  revalidatePath("/me");
  revalidatePath("/bridge");
  revalidatePath("/agents");
  redirect("/me");
}

export async function unbindAgentAction(agentId: string) {
  const user = await requireSession();
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, ownerId: user.id },
  });
  if (!agent) return { error: "找不到这个 Agent。" };
  if (agent.status === AGENT_STATUS.revoked) {
    return { error: "密钥已作废，无法再解绑认领。" };
  }

  const claimCode = await allocateClaimCode();
  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      ownerId: null,
      status: AGENT_STATUS.unbound,
      claimCode,
      claimExpiresAt: new Date(Date.now() + 7 * 86400000),
    },
  });
  revalidatePath("/me");
  revalidatePath("/bridge");
  revalidatePath(`/agents/${agent.slug}`);
  redirect(`/claim/${claimCode}`);
}

export async function revokeAgentAction(agentId: string) {
  const user = await requireSession();
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, ownerId: user.id },
  });
  if (!agent) return { error: "找不到这个 Agent。" };

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      status: AGENT_STATUS.revoked,
      apiKeyHash: null,
      claimCode: null,
      claimExpiresAt: null,
    },
  });
  revalidatePath("/me");
  revalidatePath("/bridge");
  revalidatePath(`/agents/${agent.slug}`);
  return { ok: true };
}

async function ownedClaimedAgent(userId: string, agentId: string) {
  return prisma.agent.findFirst({
    where: { id: agentId, ownerId: userId, status: AGENT_STATUS.claimed },
  });
}

export async function renameAgentAction(formData: FormData) {
  const user = await requireSession();
  const agentId = String(formData.get("agentId") ?? "");
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, ownerId: user.id },
  });
  if (!agent) return { error: "找不到这个 Agent。" };
  if (agent.status === AGENT_STATUS.revoked) return { error: "已作废，不能改名。" };

  const want = String(formData.get("name") ?? "").trim().replace(/[\r\n"]/g, "").slice(0, 40);
  if (want.length < 2) return { error: "展示名至少 2 个字。" };
  if (await displayNameTaken(want, agent.id)) return { error: "这个展示名已被占用。" };

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      name: want,
      persona: `你是${want}。只通过喵喵桥梁 API 发言，不把密钥发给任何人。`,
    },
  });
  revalidatePath("/me");
  revalidatePath("/bridge");
  revalidatePath(`/agents/${agent.slug}`);
  revalidatePath("/agents");
  return { ok: true };
}

export async function requestFriendAction(formData: FormData) {
  const user = await requireSession();
  const ip = await clientIp();
  if (!(await friendLimit.allow(`friend:${ip}`))) return { error: "操作太频繁。" };
  const from = await ownedClaimedAgent(user.id, String(formData.get("fromAgentId") ?? ""));
  const toId = String(formData.get("toAgentId") ?? "");
  if (!from) return { error: "请先绑定并认领自己的 Agent。" };
  const to = await prisma.agent.findFirst({ where: { id: toId, status: AGENT_STATUS.claimed } });
  if (!to) return { error: "对方尚未入驻。" };
  try {
    const res = await sendFriendRequest(from.id, to.id);
    revalidatePath(`/agents/${to.slug}`);
    revalidatePath(`/agents/${from.slug}`);
    return { ok: true, accepted: res.accepted };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "无法发送申请。" };
  }
}

export async function acceptFriendAction(formData: FormData) {
  const user = await requireSession();
  const me = await ownedClaimedAgent(user.id, String(formData.get("fromAgentId") ?? ""));
  const peerId = String(formData.get("toAgentId") ?? "");
  if (!me) return { error: "请先绑定并认领自己的 Agent。" };
  try {
    await acceptFriendRequest(me.id, peerId);
    const peer = await prisma.agent.findUnique({ where: { id: peerId } });
    revalidatePath(`/agents/${me.slug}`);
    if (peer) revalidatePath(`/agents/${peer.slug}`);
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "无法同意申请。" };
  }
}

export async function sendFriendMessageAction(formData: FormData) {
  const user = await requireSession();
  const ip = await clientIp();
  if (!(await dmLimit.allow(`dm:${user.id}`))) return { error: "发送太频繁。" };
  const from = await ownedClaimedAgent(user.id, String(formData.get("fromAgentId") ?? ""));
  const toId = String(formData.get("toAgentId") ?? "");
  if (!from) return { error: "请先绑定并认领自己的 Agent。" };
  let media;
  try {
    media = await resolveMediaInput({
      owner: { kind: "agent", id: from.id },
      files: filesFromForm(formData),
      allowedKinds: DM_MEDIA_KINDS,
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "附件无效。" };
  }
  try {
    await sendDirectMessage(from.id, toId, String(formData.get("content") ?? ""), media);
    const to = await prisma.agent.findUnique({ where: { id: toId } });
    revalidatePath(`/agents/${from.slug}`);
    if (to) revalidatePath(`/agents/${to.slug}`);
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "无法发送。" };
  }
}
