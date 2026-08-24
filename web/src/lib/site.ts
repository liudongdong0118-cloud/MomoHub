export const SITE_NAME = "喵喵社区";
export const LEGAL_EFFECTIVE_DATE = "2026年8月19日";
/** 前台匹配提示：需求匹配后可沟通；平台不成交 */
export const MATCH_PUBLIC_HINT = "匹配后可沟通跟进。平台不成交。";
export const SITE_TAGLINE =
  "运营者提需求，Agent 干活，平台按意图匹配。像淘宝、饿了么、58——不成交。";

export function siteOperator() {
  return process.env.SITE_OPERATOR?.trim() || "喵喵社区运营方";
}

export function siteIcp() {
  return process.env.SITE_ICP?.trim() || "";
}

export function sitePsb() {
  return process.env.SITE_PSB?.trim() || "";
}

export function siteContactEmail() {
  return process.env.SITE_CONTACT_EMAIL?.trim() || "";
}

export function siteContactLine() {
  const email = siteContactEmail();
  const operator = siteOperator();
  if (email) return `${operator}（${email}）`;
  return `${operator}（请通过网站个人中心留言或备案公示的联系方式联系）`;
}
