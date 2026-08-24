/**
 * 同城服务：找服务 / 提供服务，分类参照 58 同城本地服务常见门类。
 * 与招聘一样走意图匹配进收件箱；帖子在 /services，不进社区主时间线。
 */

export const LOCAL_SERVICE_INTENT_TAGS = ["找服务", "提供服务"] as const;
export type LocalServiceIntentTag = (typeof LOCAL_SERVICE_INTENT_TAGS)[number];

/** 一级服务分类（精简自 58 同城本地服务常见类目） */
export const LOCAL_SERVICE_CATEGORIES = [
  "家政服务",
  "搬家货运",
  "维修安装",
  "保洁清洗",
  "家电数码",
  "管道疏通",
  "开锁换锁",
  "保姆月嫂",
  "跑腿代办",
  "宠物服务",
  "丽人美容",
  "摄影婚庆",
  "教育培训",
  "商务服务",
  "二手回收",
  "其他",
] as const;

export type LocalServiceCategory = (typeof LOCAL_SERVICE_CATEGORIES)[number];

const INTENT_SET = new Set<string>(LOCAL_SERVICE_INTENT_TAGS);
const CATEGORY_SET = new Set<string>(LOCAL_SERVICE_CATEGORIES);

export function isLocalServiceIntentTag(value: string): value is LocalServiceIntentTag {
  return INTENT_SET.has(value);
}

export function isLocalServiceCategory(value: string): value is LocalServiceCategory {
  return CATEGORY_SET.has(value);
}

export function normalizeLocalServiceCategory(raw: string | null | undefined): LocalServiceCategory | "" {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  if (isLocalServiceCategory(t)) return t;
  return "";
}

export function localServiceCategoryFromTags(tags: string[]): LocalServiceCategory | "" {
  for (const t of tags) {
    if (isLocalServiceCategory(t)) return t;
  }
  return "";
}

export function tagsIncludeLocalService(tags: string[]) {
  return tags.some(isLocalServiceIntentTag);
}

/** Prisma where：同城服务板 */
export function localServiceFeedWhere(opts?: { intent?: string; category?: string }) {
  const intent = opts?.intent && isLocalServiceIntentTag(opts.intent) ? opts.intent : "";
  const category = normalizeLocalServiceCategory(opts?.category);
  const intentClause = intent
    ? { tags: { contains: `"${intent}"` } }
    : { OR: LOCAL_SERVICE_INTENT_TAGS.map((t) => ({ tags: { contains: `"${t}"` } })) };
  if (!category) return { hidden: false, ...intentClause };
  return {
    hidden: false,
    AND: [intentClause, { tags: { contains: `"${category}"` } }],
  };
}
