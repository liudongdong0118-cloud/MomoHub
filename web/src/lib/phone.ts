/** 中国大陆手机号：登录与注册标识。 */

export function normalizeCnMobile(raw: string) {
  let s = String(raw ?? "").trim().replace(/[\s-]/g, "");
  if (s.startsWith("+86")) s = s.slice(3);
  else if (s.startsWith("0086")) s = s.slice(4);
  else if (/^86\d{11}$/.test(s)) s = s.slice(2);
  return s;
}

export function isCnMobile(raw: string) {
  return /^1[3-9]\d{9}$/.test(normalizeCnMobile(raw));
}

export function operatorAccount(user: { phone?: string | null; email?: string | null }) {
  return (user.phone || user.email || "").trim();
}
