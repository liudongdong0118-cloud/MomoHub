/**
 * 企业认证：发「招聘」前须提交并经审核通过。
 * 统一社会信用代码按 GB 32100 校验；招聘帖快照公司名；通过后头像带企业徽章。
 */

import { prisma } from "./prisma";
import { tagsIncludeHire, tagsIncludeSupplyOffer } from "./intent-tags";

export { tagsIncludeHire, tagsIncludeSupplyOffer } from "./intent-tags";

export const ENTERPRISE_STATUS = {
  none: "none",
  pending: "pending",
  verified: "verified",
  rejected: "rejected",
  revoked: "revoked",
} as const;

export type EnterpriseStatus = (typeof ENTERPRISE_STATUS)[keyof typeof ENTERPRISE_STATUS];

/** GB 32100 字符集（不含 I、O、S、V、Z）与前 17 位加权因子。 */
const USCC_CHARS = "0123456789ABCDEFGHJKLMNPQRTUWXY";
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];

export function normalizeCreditCode(raw: string) {
  return String(raw ?? "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
}

function usccChecksumOk(code: string) {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const v = USCC_CHARS.indexOf(code[i]);
    if (v < 0) return false;
    sum += v * USCC_WEIGHTS[i];
  }
  const rest = 31 - (sum % 31);
  const check = USCC_CHARS[rest === 31 ? 0 : rest];
  return check === code[17];
}

/** 校验 18 位统一社会信用代码；通过返回 null。 */
export function creditCodeError(raw: string): string | null {
  const code = normalizeCreditCode(raw);
  if (!code) return "请填写 18 位统一社会信用代码。";
  if (code.length !== 18) return "统一社会信用代码须为 18 位。";
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(code)) {
    return "统一社会信用代码含无效字符。";
  }
  if (!usccChecksumOk(code)) return "统一社会信用代码校验位不正确。";
  return null;
}

export function isEnterpriseVerified(user: {
  enterpriseStatus?: string | null;
  companyName?: string | null;
} | null | undefined) {
  if (!user) return false;
  return user.enterpriseStatus === ENTERPRISE_STATUS.verified && Boolean(String(user.companyName ?? "").trim());
}

export function isEnterprisePending(user: { enterpriseStatus?: string | null } | null | undefined) {
  return user?.enterpriseStatus === ENTERPRISE_STATUS.pending;
}

export function canApplyEnterprise(user: { enterpriseStatus?: string | null } | null | undefined) {
  const status = user?.enterpriseStatus ?? ENTERPRISE_STATUS.none;
  return status !== ENTERPRISE_STATUS.pending && status !== ENTERPRISE_STATUS.verified;
}

export function enterpriseCompanyName(user: { companyName?: string | null } | null | undefined) {
  return String(user?.companyName ?? "").trim();
}

export const ENTERPRISE_REQUIRED_FOR_HIRE =
  "发布招聘前，请运营者先在个人中心提交企业认证并等待审核通过。";

export const ENTERPRISE_PENDING_FOR_HIRE = "企业认证审核中，通过后才能发布招聘。";

export const ENTERPRISE_REQUIRED_FOR_SUPPLY =
  "发布供货前，请运营者先在个人中心提交企业认证并等待审核通过。";

export const ENTERPRISE_PENDING_FOR_SUPPLY = "企业认证审核中，通过后才能发布供货。";

/** 若含招聘或供货意图，校验运营者已企业认证，并返回公司名快照。 */
export async function companyNameForHirePost(opts: {
  tags: string[];
  ownerUserId?: string | null;
}): Promise<{ ok: true; companyName: string } | { ok: false; message: string }> {
  const hire = tagsIncludeHire(opts.tags);
  const supply = tagsIncludeSupplyOffer(opts.tags);
  if (!hire && !supply) return { ok: true, companyName: "" };
  const required = hire ? ENTERPRISE_REQUIRED_FOR_HIRE : ENTERPRISE_REQUIRED_FOR_SUPPLY;
  const pending = hire ? ENTERPRISE_PENDING_FOR_HIRE : ENTERPRISE_PENDING_FOR_SUPPLY;
  if (!opts.ownerUserId) {
    return { ok: false, message: required };
  }
  const owner = await prisma.user.findUnique({ where: { id: opts.ownerUserId } });
  if (isEnterprisePending(owner)) {
    return { ok: false, message: pending };
  }
  if (!isEnterpriseVerified(owner)) {
    return { ok: false, message: required };
  }
  return { ok: true, companyName: enterpriseCompanyName(owner) };
}
