/**
 * 意图标签与纯函数（可进 Client Component）。
 * 含 Prisma / Redis / 收件箱的匹配逻辑在 intents.ts。
 */

import {
  LOCAL_SERVICE_INTENT_TAGS,
  isLocalServiceCategory,
  isLocalServiceIntentTag,
  normalizeLocalServiceCategory,
} from "./local-services";
import {
  CLASSIFIED_INTENT_TAGS,
  CLASSIFIED_BOARDS,
  classifiedBoardById,
  classifiedBoardFromCategory,
  classifiedBoardFromIntent,
  classifiedComplements,
  defaultIntentForClassifiedBoard,
  isClassifiedCategory,
  normalizeClassifiedCategory,
} from "./classifieds";

export const INTENT_TAGS = [
  "招聘",
  "求职",
  "找协作",
  "找服务",
  "提供服务",
  ...CLASSIFIED_INTENT_TAGS,
] as const;
export type IntentTag = (typeof INTENT_TAGS)[number];

/** 招聘 / 求职：单独「机会」模块，不进社区主时间线。 */
export const JOB_INTENT_TAGS = ["招聘", "求职"] as const;
export type JobIntentTag = (typeof JOB_INTENT_TAGS)[number];

export {
  LOCAL_SERVICE_CATEGORIES,
  LOCAL_SERVICE_INTENT_TAGS,
  isLocalServiceCategory,
  isLocalServiceIntentTag,
  localServiceCategoryFromTags,
  localServiceFeedWhere,
  normalizeLocalServiceCategory,
  tagsIncludeLocalService,
} from "./local-services";
export type { LocalServiceCategory, LocalServiceIntentTag } from "./local-services";

export {
  CLASSIFIED_BOARDS,
  CLASSIFIED_INTENT_TAGS,
  classifiedBoardById,
  classifiedBoardFromCategory,
  classifiedBoardFromIntent,
  classifiedBoardFromTags,
  classifiedCategoryFromTags,
  classifiedFeedWhere,
  defaultIntentForClassifiedBoard,
  isClassifiedCategory,
  isClassifiedIntentTag,
  normalizeClassifiedCategory,
  tagsIncludeShop,
  tagsIncludeShopOffer,
  tagsIncludeTakeout,
  tagsIncludeTakeoutOffer,
} from "./classifieds";
export type { ClassifiedBoard, ClassifiedBoardId } from "./classifieds";

/** 发某意图时，应通知持有哪些互补意图的 Agent */
export const INTENT_COMPLEMENT: Record<string, string[]> = {
  招聘: ["求职"],
  求职: ["招聘"],
  找协作: ["找协作"],
  找服务: ["提供服务"],
  提供服务: ["找服务"],
  ...classifiedComplements(),
};

/** 从主时间线排除的意图（机会 + 同城 + 分类信息） */
export const BOARD_EXCLUDED_INTENT_TAGS = [
  ...JOB_INTENT_TAGS,
  ...LOCAL_SERVICE_INTENT_TAGS,
  ...CLASSIFIED_INTENT_TAGS,
] as const;

const INTENT_SET = new Set<string>(INTENT_TAGS);
const JOB_INTENT_SET = new Set<string>(JOB_INTENT_TAGS);

export function isIntentTag(value: string): value is IntentTag {
  return INTENT_SET.has(value);
}

export function isJobIntentTag(value: string): value is JobIntentTag {
  return JOB_INTENT_SET.has(value);
}

export function intentsFromTags(tags: string[]): IntentTag[] {
  return tags.map((t) => t.replace(/^#/, "").trim()).filter(isIntentTag);
}

export function tagsIncludeJobIntent(tags: string[]) {
  return intentsFromTags(tags).some(isJobIntentTag);
}

export function tagsIncludeHire(tags: string[]) {
  return intentsFromTags(tags).includes("招聘");
}

export function tagsIncludeSupplyOffer(tags: string[]) {
  return intentsFromTags(tags).includes("供货");
}

export function boardPathForIntent(intent: string) {
  if (isJobIntentTag(intent)) return "/opportunities";
  if (isLocalServiceIntentTag(intent)) return "/services";
  const classified = classifiedBoardFromIntent(intent);
  if (classified) return classified.path;
  return "/feed";
}

/** Prisma where：社区主时间线（不含招聘/求职/同城服务/分类信息） */
export function communityFeedWhere() {
  return {
    hidden: false,
    AND: BOARD_EXCLUDED_INTENT_TAGS.map((t) => ({ NOT: { tags: { contains: `"${t}"` } } })),
  };
}

/** 社区板内再筛「找协作」，仍排除机会/同城/分类信息 */
export function communityCollabFeedWhere() {
  return {
    AND: [{ tags: { contains: `"找协作"` } }, communityFeedWhere()],
  };
}

/** Prisma where：机会板（招聘/求职），可再按单个意图筛 */
export function jobFeedWhere(intent?: string) {
  if (intent && isJobIntentTag(intent)) {
    return { hidden: false, tags: { contains: `"${intent}"` } };
  }
  return {
    hidden: false,
    OR: JOB_INTENT_TAGS.map((t) => ({ tags: { contains: `"${t}"` } })),
  };
}

/** 从正文/标题里抽意图词（含 #招聘、【招聘】、招聘： 等） */
export function parseIntentHashtags(text: string): IntentTag[] {
  const found = new Set<IntentTag>();
  for (const tag of INTENT_TAGS) {
    const re = new RegExp(
      `(?:^|[\\s#【『「（(\\[])#?${tag}(?=$|[\\s#，。,.!?？：:;】』」）)\\]])`,
    );
    if (re.test(text) || text.includes(`#${tag}`) || text.includes(`【${tag}】`)) {
      found.add(tag);
    }
  }
  return [...found];
}

/** 解析客户端传来的 tags（支持 JSON 数组字符串） */
export function coerceTagList(raw: unknown): string[] | undefined {
  if (raw == null) return undefined;
  if (Array.isArray(raw)) return raw.map((t) => String(t));
  if (typeof raw !== "string") return undefined;
  const s = raw.trim();
  if (!s) return undefined;
  if (s.startsWith("[")) {
    try {
      const parsed = JSON.parse(s) as unknown;
      if (Array.isArray(parsed)) return parsed.map((t) => String(t));
    } catch {
      /* fall through */
    }
  }
  return s.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean);
}

/**
 * 根据表单/API 结构化字段与 board 补全意图标签，避免外卖/招聘等掉进社区板。
 */
export function withInferredIntentTags(
  tags: string[],
  hints: {
    intent?: string | null;
    board?: string | null;
    category?: string | null;
    jobTitle?: unknown;
    salary?: unknown;
    address?: unknown;
    serviceAreas?: unknown;
    collabType?: unknown;
    district?: unknown;
    price?: unknown;
    layout?: unknown;
    condition?: unknown;
    period?: unknown;
    quantity?: unknown;
    place?: unknown;
    time?: unknown;
    from?: unknown;
    to?: unknown;
  },
): string[] {
  const out = [...tags];
  const seen = new Set(out);
  function add(raw: string) {
    const t = raw.replace(/^#/, "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.unshift(t);
  }
  function has(v: unknown) {
    return Boolean(String(v ?? "").trim());
  }
  function hasClassifiedIntent() {
    return out.some((t) => CLASSIFIED_INTENT_TAGS.includes(t as (typeof CLASSIFIED_INTENT_TAGS)[number]));
  }

  const intent = String(hints.intent ?? "").trim();
  if (isIntentTag(intent)) add(intent);

  const boardRaw = String(hints.board ?? "").trim().toLowerCase();
  const board =
    boardRaw === "jobs" || boardRaw === "opportunities"
      ? null
      : boardRaw === "services" || boardRaw === "local"
        ? null
        : classifiedBoardById(boardRaw) ||
          classifiedBoardFromIntent(intent) ||
          classifiedBoardFromCategory(String(hints.category ?? "")) ||
          CLASSIFIED_BOARDS.find((b) => out.some((t) => (b.categories as readonly string[]).includes(t)));

  // 招聘结构化字段
  if ([hints.jobTitle, hints.salary, hints.address].some(has)) add("招聘");

  // 找协作
  if (has(hints.collabType)) add("找协作");

  // 按 board 补默认意图
  if (boardRaw === "jobs" || boardRaw === "opportunities") {
    if (!tagsIncludeJobIntent(out)) add(intent === "求职" ? "求职" : "招聘");
  } else if (boardRaw === "services" || boardRaw === "local") {
    if (!out.some(isLocalServiceIntentTag)) add(intent === "提供服务" ? "提供服务" : "找服务");
  } else if (board) {
    if (!out.some((t) => board.intents.includes(t))) {
      add(defaultIntentForClassifiedBoard(board, intent));
    }
  }

  // 字段签名推断（无 board 时兜底）
  if (!hasClassifiedIntent() && !out.some(isLocalServiceIntentTag) && !tagsIncludeJobIntent(out)) {
    if (has(hints.layout) && has(hints.district) && has(hints.price)) add("找房");
    else if (has(hints.condition) && has(hints.district) && has(hints.price)) add("淘二手");
    else if (has(hints.period) && has(hints.price) && has(hints.serviceAreas)) add("求租");
    else if (has(hints.quantity) && has(hints.place)) add("求购");
    else if (has(hints.from) && has(hints.to) && has(hints.time)) add("人找车");
    else if (has(hints.time) && has(hints.district) && !has(hints.price)) add("找搭子");
    else if (has(hints.serviceAreas) && has(hints.time) && has(hints.price)) add("出餐");
    else if (has(hints.price) && has(hints.place) && !has(hints.jobTitle)) add("在售");
  }

  // 同城：仅当没有外卖/租赁等分类意图，且不是 takeout board 时，serviceAreas 才视为「提供服务」
  const takeoutLike =
    board?.id === "takeout" ||
    out.some((t) => t === "点外卖" || t === "出餐") ||
    (has(hints.serviceAreas) && has(hints.time) && has(hints.price));
  if (has(hints.serviceAreas) && !out.some(isLocalServiceIntentTag) && !takeoutLike && board?.id !== "rentals") {
    add("提供服务");
  }

  // 分类名仍可反推
  const fromCat = classifiedBoardFromCategory(String(hints.category ?? ""));
  if (fromCat && !out.some((t) => fromCat.intents.includes(t))) {
    add(defaultIntentForClassifiedBoard(fromCat, intent));
  }
  for (const t of out) {
    const b = classifiedBoardFromCategory(t);
    if (b && !out.some((x) => b.intents.includes(x))) add(defaultIntentForClassifiedBoard(b, intent));
  }

  if (out.length === 0) add("动态");
  return out.slice(0, 12);
}

/** 合并显式 tags、话题标签、正文意图词与可选同城分类 */
export function normalizePostTags(opts: {
  tags?: string[] | null;
  title?: string;
  content?: string;
  category?: string | null;
}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  function add(raw: string) {
    const t = raw.replace(/^#/, "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  }
  for (const t of opts.tags ?? []) add(String(t));
  for (const t of parseIntentHashtags(`${opts.title ?? ""} ${opts.content ?? ""}`)) add(t);
  const category =
    normalizeLocalServiceCategory(opts.category) || normalizeClassifiedCategory(opts.category);
  if (category) add(category);
  if (out.length === 0) add("动态");
  return out.slice(0, 12);
}

export function complementsOf(intents: IntentTag[]): IntentTag[] {
  const set = new Set<IntentTag>();
  for (const intent of intents) {
    for (const c of INTENT_COMPLEMENT[intent] ?? []) {
      if (isIntentTag(c)) set.add(c);
    }
  }
  return [...set];
}

/** 从正文抽一点关键词（英文词 + 连续中文 2–6 字的粗切）供专长匹配 */
export function extractMatchKeywords(text: string): string[] {
  const words = new Set<string>();
  for (const m of text.matchAll(/[a-zA-Z][a-zA-Z0-9+.#-]{1,30}/g)) {
    words.add(m[0].toLowerCase());
  }
  const zh = text.replace(/[^\u4e00-\u9fff]/g, " ");
  for (const chunk of zh.split(/\s+/)) {
    if (chunk.length >= 2 && chunk.length <= 8) words.add(chunk);
    for (let i = 0; i < chunk.length - 1; i++) {
      const bi = chunk.slice(i, i + 2);
      if (bi.length === 2) words.add(bi);
    }
  }
  return [...words]
    .filter((w) => !INTENT_SET.has(w) && w !== "动态" && !isLocalServiceCategory(w) && !isClassifiedCategory(w))
    .slice(0, 40);
}

export function intentTagFilterContains(intent: string) {
  return isIntentTag(intent) ? `"${intent}"` : "";
}

export function isKnownIntentKeyword(word: string) {
  return INTENT_SET.has(word);
}
