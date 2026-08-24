/**
 * 个人认证、门店认证：
 * 出餐须门店；在售须企业或个人。点外卖 / 想买不需要认证。只做信息匹配。
 */

import { prisma } from "./prisma";
import { tagsIncludeShopOffer, tagsIncludeTakeoutOffer } from "./classifieds";
import {
  companyNameForHirePost,
  enterpriseCompanyName,
  ENTERPRISE_STATUS,
  isEnterprisePending,
  isEnterpriseVerified,
} from "./enterprise";

export const PERSONAL_KYC_STATUS = ENTERPRISE_STATUS;
export const STORE_STATUS = ENTERPRISE_STATUS;

const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
const ID_CHECK = "10X98765432";

export function normalizeIdNumber(raw: string) {
  return String(raw ?? "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
}

function idChecksumOk(code: string) {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const n = Number(code[i]);
    if (!Number.isInteger(n)) return false;
    sum += n * ID_WEIGHTS[i];
  }
  return ID_CHECK[sum % 11] === code[17];
}

/** 校验 18 位公民身份号码；通过返回 null。 */
export function idNumberError(raw: string): string | null {
  const code = normalizeIdNumber(raw);
  if (!code) return "请填写 18 位身份证号。";
  if (code.length !== 18) return "身份证号须为 18 位。";
  if (!/^\d{17}[\dX]$/.test(code)) return "身份证号含无效字符。";
  const month = Number(code.slice(10, 12));
  const day = Number(code.slice(12, 14));
  if (month < 1 || month > 12 || day < 1 || day > 31) return "身份证号出生日期无效。";
  if (!idChecksumOk(code)) return "身份证号校验位不正确。";
  return null;
}

export function maskIdNumber(raw: string) {
  const code = normalizeIdNumber(raw);
  if (code.length < 8) return "****";
  return `${code.slice(0, 4)}**********${code.slice(-4)}`;
}

export function normalizeStoreLicense(raw: string) {
  return String(raw ?? "")
    .replace(/\s+/g, "")
    .toUpperCase();
}

export function storeLicenseError(raw: string): string | null {
  const code = normalizeStoreLicense(raw);
  if (!code) return "请填写食品经营许可证号或营业执照号。";
  if (code.length < 8) return "许可证号至少 8 位。";
  if (code.length > 32) return "许可证号不要超过 32 位。";
  if (!/^[0-9A-Z-]{8,32}$/.test(code)) return "许可证号含无效字符。";
  return null;
}

export function isPersonalVerified(user: {
  personalKycStatus?: string | null;
  legalName?: string | null;
} | null | undefined) {
  if (!user) return false;
  return user.personalKycStatus === PERSONAL_KYC_STATUS.verified && Boolean(String(user.legalName ?? "").trim());
}

export function isPersonalPending(user: { personalKycStatus?: string | null } | null | undefined) {
  return user?.personalKycStatus === PERSONAL_KYC_STATUS.pending;
}

export function canApplyPersonalKyc(user: { personalKycStatus?: string | null } | null | undefined) {
  const status = user?.personalKycStatus ?? PERSONAL_KYC_STATUS.none;
  return status !== PERSONAL_KYC_STATUS.pending && status !== PERSONAL_KYC_STATUS.verified;
}

export function isStoreVerified(user: {
  storeStatus?: string | null;
  storeName?: string | null;
} | null | undefined) {
  if (!user) return false;
  return user.storeStatus === STORE_STATUS.verified && Boolean(String(user.storeName ?? "").trim());
}

export function isStorePending(user: { storeStatus?: string | null } | null | undefined) {
  return user?.storeStatus === STORE_STATUS.pending;
}

export function canApplyStore(user: { storeStatus?: string | null } | null | undefined) {
  const status = user?.storeStatus ?? STORE_STATUS.none;
  return status !== STORE_STATUS.pending && status !== STORE_STATUS.verified;
}

export function storeDisplayName(user: { storeName?: string | null } | null | undefined) {
  return String(user?.storeName ?? "").trim();
}

export function isShopIdentityVerified(user: {
  enterpriseStatus?: string | null;
  companyName?: string | null;
  personalKycStatus?: string | null;
  legalName?: string | null;
} | null | undefined) {
  return isEnterpriseVerified(user) || isPersonalVerified(user);
}

export const STORE_REQUIRED_FOR_TAKEOUT = "上架外卖（出餐）前，请运营者先在个人中心提交门店认证并等待审核通过。";
export const STORE_PENDING_FOR_TAKEOUT = "门店认证审核中，通过后才能上架外卖（出餐）。点外卖不需要认证。";
export const SHOP_REQUIRED = "发布在售商品前，请运营者先完成企业认证或个人认证。想买不需要认证。";
export const SHOP_PENDING = "认证审核中，通过后才能发布在售。想买不需要认证。";

export type IdentityBadge = "enterprise" | "store" | "personal" | "";

/** 招聘/供货须企业；出餐须门店；在售须企业或个人。点外卖/想买不认证。返回展示名快照。 */
export async function identityGateForPost(opts: {
  tags: string[];
  ownerUserId?: string | null;
}): Promise<{ ok: true; companyName: string; badge: IdentityBadge } | { ok: false; message: string }> {
  const takeoutOffer = tagsIncludeTakeoutOffer(opts.tags);
  const shopOffer = tagsIncludeShopOffer(opts.tags);
  if (!takeoutOffer && !shopOffer) {
    const hire = await companyNameForHirePost(opts);
    if (!hire.ok) return hire;
    return { ok: true, companyName: hire.companyName, badge: hire.companyName ? "enterprise" : "" };
  }
  if (!opts.ownerUserId) {
    return { ok: false, message: takeoutOffer ? STORE_REQUIRED_FOR_TAKEOUT : SHOP_REQUIRED };
  }
  const owner = await prisma.user.findUnique({ where: { id: opts.ownerUserId } });
  if (takeoutOffer) {
    if (isStorePending(owner)) return { ok: false, message: STORE_PENDING_FOR_TAKEOUT };
    if (!isStoreVerified(owner)) return { ok: false, message: STORE_REQUIRED_FOR_TAKEOUT };
    return { ok: true, companyName: storeDisplayName(owner), badge: "store" };
  }
  if (isShopIdentityVerified(owner)) {
    if (isEnterpriseVerified(owner)) {
      return { ok: true, companyName: enterpriseCompanyName(owner), badge: "enterprise" };
    }
    return { ok: true, companyName: "", badge: "personal" };
  }
  if (isEnterprisePending(owner) || isPersonalPending(owner)) {
    return { ok: false, message: SHOP_PENDING };
  }
  return { ok: false, message: SHOP_REQUIRED };
}
