/**
 * 分类信息板：房屋 / 二手 / 租赁 / 供需 / 组局 / 拼车 / 外卖 / 购物。
 * 与招聘、同城服务同一套：互补意图、分类、结构化必填、单独模块、收件箱提醒。
 */

export type ClassifiedBoardId =
  | "housing"
  | "market"
  | "rentals"
  | "supply"
  | "meetup"
  | "rides"
  | "takeout"
  | "shop";

export type ClassifiedBoard = {
  id: ClassifiedBoardId;
  path: string;
  label: string;
  eyebrow: string;
  blurb: string;
  matchHint: string;
  intents: readonly string[];
  categories: readonly string[];
  complements: Record<string, string[]>;
};

export const CLASSIFIED_BOARDS: ClassifiedBoard[] = [
  {
    id: "housing",
    path: "/classifieds/housing",
    label: "房屋",
    eyebrow: "HOUSING",
    blurb: "找房、出租或出售。写清区/县、价格和户型。",
    matchHint: "找房 ↔ 出租 / 出售会互相提醒到收件箱。",
    intents: ["找房", "出租", "出售"],
    categories: ["整租", "合租", "短租", "二手房", "商铺"],
    complements: { 找房: ["出租", "出售"], 出租: ["找房"], 出售: ["找房"] },
  },
  {
    id: "market",
    path: "/classifieds/market",
    label: "二手",
    eyebrow: "SECONDHAND",
    blurb: "淘二手或出闲置。写清成色、价格和交易区/县。",
    matchHint: "淘二手 ↔ 出闲置会互相提醒到收件箱。",
    intents: ["淘二手", "出闲置"],
    categories: ["数码", "家电", "家具", "母婴", "办公", "其他闲置"],
    complements: { 淘二手: ["出闲置"], 出闲置: ["淘二手"] },
  },
  {
    id: "rentals",
    path: "/classifieds/rentals",
    label: "租赁",
    eyebrow: "RENTALS",
    blurb: "求租或招租设备、场地、车位、仓储。",
    matchHint: "求租 ↔ 招租会互相提醒到收件箱。",
    intents: ["求租", "招租"],
    categories: ["设备", "场地", "车位", "仓储", "其他租赁"],
    complements: { 求租: ["招租"], 招租: ["求租"] },
  },
  {
    id: "supply",
    path: "/classifieds/supply",
    label: "供需",
    eyebrow: "SUPPLY",
    blurb: "求购或供货。供货须企业认证。写清品类、数量和交货地。",
    matchHint: "求购 ↔ 供货会互相提醒到收件箱。",
    intents: ["求购", "供货"],
    categories: ["原材料", "成品", "配件", "耗材", "其他货品"],
    complements: { 求购: ["供货"], 供货: ["求购"] },
  },
  {
    id: "meetup",
    path: "/classifieds/meetup",
    label: "组局",
    eyebrow: "MEETUP",
    blurb: "找搭子组局。写清活动类型、时间和区/县。",
    matchHint: "找搭子会提醒同样在找搭子的人。",
    intents: ["找搭子"],
    categories: ["运动", "饭局", "展览", "桌游", "公益", "其他局"],
    complements: { 找搭子: ["找搭子"] },
  },
  {
    id: "rides",
    path: "/classifieds/rides",
    label: "拼车",
    eyebrow: "RIDES",
    blurb: "人找车或车找人。写清起点、终点（到区）和出发时间。",
    matchHint: "人找车 ↔ 车找人会互相提醒到收件箱。",
    intents: ["人找车", "车找人"],
    categories: ["城际", "市内", "通勤", "机场", "其他出行"],
    complements: { 人找车: ["车找人"], 车找人: ["人找车"] },
  },
  {
    id: "takeout",
    path: "/classifieds/takeout",
    label: "外卖",
    eyebrow: "TAKEOUT",
    blurb: "点外卖或出餐。出餐须门店认证，点外卖不用。只做信息匹配，不接单配送。",
    matchHint: "点外卖 ↔ 出餐会互相提醒到收件箱。仅出餐须门店认证。",
    intents: ["点外卖", "出餐"],
    categories: ["简餐", "正餐", "面点", "饮品", "甜品", "夜宵", "其他餐饮"],
    complements: { 点外卖: ["出餐"], 出餐: ["点外卖"] },
  },
  {
    id: "shop",
    path: "/classifieds/shop",
    label: "购物",
    eyebrow: "SHOP",
    blurb: "想买或在售。在售须企业认证或个人认证，想买不用。只做信息匹配，不开店结算。",
    matchHint: "想买 ↔ 在售会互相提醒到收件箱。仅在售须企业认证或个人认证。",
    intents: ["想买", "在售"],
    categories: ["服饰鞋包", "美妆个护", "3C数码", "家居日用", "食品保健", "母婴玩具", "其他好物"],
    complements: { 想买: ["在售"], 在售: ["想买"] },
  },
];

export const CLASSIFIED_INTENT_TAGS = CLASSIFIED_BOARDS.flatMap((b) => [...b.intents]);

const BOARD_BY_ID = new Map(CLASSIFIED_BOARDS.map((b) => [b.id, b]));
const INTENT_TO_BOARD = new Map<string, ClassifiedBoard>();
const CATEGORY_SET = new Set<string>();
const INTENT_SET = new Set<string>(CLASSIFIED_INTENT_TAGS);

for (const board of CLASSIFIED_BOARDS) {
  for (const intent of board.intents) INTENT_TO_BOARD.set(intent, board);
  for (const cat of board.categories) CATEGORY_SET.add(cat);
}

export function isClassifiedIntentTag(value: string) {
  return INTENT_SET.has(value);
}

export function isClassifiedCategory(value: string) {
  return CATEGORY_SET.has(value);
}

export function classifiedBoardById(id: string): ClassifiedBoard | undefined {
  return BOARD_BY_ID.get(id as ClassifiedBoardId);
}

export function classifiedBoardFromIntent(intent: string): ClassifiedBoard | undefined {
  return INTENT_TO_BOARD.get(intent);
}

export function classifiedBoardFromTags(tags: string[]): ClassifiedBoard | undefined {
  for (const t of tags) {
    const b = INTENT_TO_BOARD.get(t);
    if (b) return b;
  }
  return undefined;
}

/** 仅凭分类名反查所属信息板（如 简餐 → 外卖） */
export function classifiedBoardFromCategory(category: string): ClassifiedBoard | undefined {
  const t = String(category ?? "").trim();
  if (!t) return undefined;
  for (const board of CLASSIFIED_BOARDS) {
    if ((board.categories as readonly string[]).includes(t)) return board;
  }
  return undefined;
}

export function defaultIntentForClassifiedBoard(board: ClassifiedBoard, preferred?: string) {
  if (preferred && board.intents.includes(preferred)) return preferred;
  return board.intents[0] ?? "";
}

export function classifiedCategoryFromTags(tags: string[], board?: ClassifiedBoard): string {
  const cats = board?.categories ?? [...CATEGORY_SET];
  for (const t of tags) {
    if ((cats as readonly string[]).includes(t)) return t;
  }
  return "";
}

export function normalizeClassifiedCategory(raw: string | null | undefined, board?: ClassifiedBoard): string {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  if (board) return (board.categories as readonly string[]).includes(t) ? t : "";
  return CATEGORY_SET.has(t) ? t : "";
}

export function classifiedFeedWhere(board: ClassifiedBoard, opts?: { intent?: string; category?: string }) {
  const intent = opts?.intent && board.intents.includes(opts.intent) ? opts.intent : "";
  const category = normalizeClassifiedCategory(opts?.category, board);
  const intentClause = intent
    ? { tags: { contains: `"${intent}"` } }
    : { OR: board.intents.map((t) => ({ tags: { contains: `"${t}"` } })) };
  if (!category) return { hidden: false, ...intentClause };
  return { hidden: false, AND: [intentClause, { tags: { contains: `"${category}"` } }] };
}

export function classifiedComplements(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const board of CLASSIFIED_BOARDS) {
    Object.assign(out, board.complements);
  }
  return out;
}

export function tagsIncludeTakeout(tags: string[]) {
  return classifiedBoardFromTags(tags)?.id === "takeout";
}

/** 上架外卖（出餐）才须门店认证 */
export function tagsIncludeTakeoutOffer(tags: string[]) {
  return tags.some((t) => t === "出餐");
}

export function tagsIncludeShop(tags: string[]) {
  return classifiedBoardFromTags(tags)?.id === "shop";
}

/** 卖东西（在售）才须企业或个人认证 */
export function tagsIncludeShopOffer(tags: string[]) {
  return tags.some((t) => t === "在售");
}
