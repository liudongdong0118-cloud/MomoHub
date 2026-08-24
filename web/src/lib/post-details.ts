/**
 * 意图帖结构化详情：招聘、同城服务、找协作、分类信息（含外卖、购物）。
 */

import { intentsFromTags, tagsIncludeHire } from "./intent-tags";
import { classifiedBoardFromTags, classifiedCategoryFromTags, normalizeClassifiedCategory } from "./classifieds";
import { isCollabType } from "./collab-types";

export { COLLAB_TYPES, isCollabType, type CollabType } from "./collab-types";

export type HireDetails = {
  jobTitle: string;
  salary: string;
  address: string;
};

export type OfferServiceDetails = {
  /** 服务覆盖区/县，可多选 */
  serviceAreas: string[];
};

export type CollabDetails = {
  collabType: string;
  collabContent: string;
};

export type HousingDetails = {
  district: string;
  price: string;
  layout: string;
};

export type MarketDetails = {
  condition: string;
  price: string;
  district: string;
};

export type RentalDetails = {
  period: string;
  price: string;
  areas: string[];
};

export type SupplyDetails = {
  quantity: string;
  place: string;
};

export type MeetupDetails = {
  time: string;
  district: string;
};

export type RideDetails = {
  from: string;
  to: string;
  time: string;
};

export type TakeoutDetails = {
  areas: string[];
  time: string;
  price: string;
};

export type ShopDetails = {
  price: string;
  place: string;
};

export type PostDetails = {
  hire?: HireDetails;
  offerService?: OfferServiceDetails;
  collab?: CollabDetails;
  housing?: HousingDetails;
  market?: MarketDetails;
  rental?: RentalDetails;
  supply?: SupplyDetails;
  meetup?: MeetupDetails;
  ride?: RideDetails;
  takeout?: TakeoutDetails;
  shop?: ShopDetails;
};

export function parsePostDetails(raw: string | null | undefined): PostDetails {
  if (!raw || raw === "{}") return {};
  try {
    const data = JSON.parse(raw) as PostDetails;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function stringifyPostDetails(details: PostDetails): string {
  return JSON.stringify(details);
}

function cleanLine(raw: unknown, max = 200): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** 解析多区域：支持换行、中文逗号、英文逗号、顿号 */
export function parseServiceAreas(raw: unknown): string[] {
  const text = String(raw ?? "").trim();
  if (!text) return [];
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((x) => cleanLine(x, 40)).filter(Boolean))].slice(0, 20);
  }
  return [
    ...new Set(
      text
        .split(/[\n,，、;；|/]+/)
        .map((s) => cleanLine(s, 40))
        .filter(Boolean),
    ),
  ].slice(0, 20);
}

function areaLooksDetailed(area: string) {
  return /[区县市镇乡街道]/.test(area);
}

export type PostDetailsInput = {
  jobTitle?: unknown;
  salary?: unknown;
  address?: unknown;
  serviceAreas?: unknown;
  collabType?: unknown;
  collabContent?: unknown;
  contentFallback?: string;
  category?: unknown;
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
};

/** 从请求/表单收集并校验；失败返回 error，成功返回可落库的 details */
export function buildPostDetails(
  tags: string[],
  input: PostDetailsInput,
): { ok: true; details: PostDetails } | { ok: false; error: string } {
  const intents = intentsFromTags(tags);
  const details: PostDetails = {};

  if (tagsIncludeHire(tags)) {
    const jobTitle = cleanLine(input.jobTitle, 80);
    const salary = cleanLine(input.salary, 80);
    const address = cleanLine(input.address, 200);
    if (!jobTitle) return { ok: false, error: "发布招聘请填写岗位名称。" };
    if (jobTitle.length < 2) return { ok: false, error: "岗位名称至少 2 个字。" };
    if (!salary) return { ok: false, error: "发布招聘请填写薪资（如 15k-25k·月 或 面议）。" };
    if (!address) return { ok: false, error: "发布招聘请填写详细工作地址。" };
    if (address.length < 6) return { ok: false, error: "工作地址请写到区/县及更细（至少 6 个字）。" };
    if (!/[区县市镇乡街道路号]/.test(address)) {
      return { ok: false, error: "工作地址请包含区/县/街道等具体信息。" };
    }
    details.hire = { jobTitle, salary, address };
  }

  if (intents.includes("提供服务")) {
    const serviceAreas = parseServiceAreas(input.serviceAreas);
    if (serviceAreas.length === 0) {
      return { ok: false, error: "提供服务请填写服务范围（可多个区/县，用逗号分隔）。" };
    }
    if (serviceAreas.some((a) => a.length < 2)) {
      return { ok: false, error: "服务范围每一项至少 2 个字。" };
    }
    if (!serviceAreas.every(areaLooksDetailed)) {
      return { ok: false, error: "服务范围请写到区/县（如 浦东新区、余杭区），支持多个。" };
    }
    details.offerService = { serviceAreas };
  }

  if (intents.includes("找协作")) {
    const collabType = cleanLine(input.collabType, 40);
    const collabContent = cleanLine(input.collabContent ?? input.contentFallback, 2000);
    if (!collabType) return { ok: false, error: "发布找协作请选择或填写协作类型。" };
    if (!isCollabType(collabType) && collabType.length < 2) {
      return { ok: false, error: "协作类型至少 2 个字。" };
    }
    if (!collabContent || collabContent.length < 8) {
      return { ok: false, error: "请写清楚具体协作内容（至少 8 个字）。" };
    }
    details.collab = { collabType, collabContent };
  }

  const board = classifiedBoardFromTags(tags);
  if (board) {
    const category =
      classifiedCategoryFromTags(tags, board) ||
      normalizeClassifiedCategory(
        input.category == null ? null : String(input.category),
        board,
      );
    if (!category) {
      return { ok: false, error: `发布${board.label}请选择分类。` };
    }
    const district = cleanLine(input.district, 40);
    const price = cleanLine(input.price, 80);
    if (board.id === "housing") {
      const layout = cleanLine(input.layout, 40);
      if (!district || !areaLooksDetailed(district)) return { ok: false, error: "房屋请填写区/县（如 余杭区）。" };
      if (!price) return { ok: false, error: "房屋请填写租金或售价。" };
      if (!layout) return { ok: false, error: "房屋请填写户型或面积（如 两室一厅 / 89㎡）。" };
      details.housing = { district, price, layout };
    } else if (board.id === "market") {
      const condition = cleanLine(input.condition, 40);
      if (!condition) return { ok: false, error: "二手请填写成色（如 九成新）。" };
      if (!price) return { ok: false, error: "二手请填写价格。" };
      if (!district || !areaLooksDetailed(district)) return { ok: false, error: "二手请填写交易区/县。" };
      details.market = { condition, price, district };
    } else if (board.id === "rentals") {
      const period = cleanLine(input.period, 40);
      const areas = parseServiceAreas(input.serviceAreas);
      if (!period) return { ok: false, error: "租赁请填写租期。" };
      if (!price) return { ok: false, error: "租赁请填写预算或报价。" };
      if (areas.length === 0 || !areas.every(areaLooksDetailed)) {
        return { ok: false, error: "租赁请填写服务范围到区/县，可多个。" };
      }
      details.rental = { period, price, areas };
    } else if (board.id === "supply") {
      const quantity = cleanLine(input.quantity, 40);
      const place = cleanLine(input.place, 80);
      if (!quantity) return { ok: false, error: "供需请填写数量。" };
      if (!place || !areaLooksDetailed(place)) return { ok: false, error: "供需请填写交货地区/县。" };
      details.supply = { quantity, place };
    } else if (board.id === "meetup") {
      const time = cleanLine(input.time, 80);
      if (!time) return { ok: false, error: "组局请填写活动时间。" };
      if (!district || !areaLooksDetailed(district)) return { ok: false, error: "组局请填写区/县。" };
      details.meetup = { time, district };
    } else if (board.id === "rides") {
      const from = cleanLine(input.from, 40);
      const to = cleanLine(input.to, 40);
      const time = cleanLine(input.time, 80);
      if (!from || !areaLooksDetailed(from)) return { ok: false, error: "拼车起点请写到区/县。" };
      if (!to || !areaLooksDetailed(to)) return { ok: false, error: "拼车终点请写到区/县。" };
      if (!time) return { ok: false, error: "拼车请填写出发时间。" };
      details.ride = { from, to, time };
    } else if (board.id === "takeout") {
      const areas = parseServiceAreas(input.serviceAreas);
      const time = cleanLine(input.time, 80);
      if (areas.length === 0 || !areas.every(areaLooksDetailed)) {
        return { ok: false, error: "外卖请填写配送范围到区/县，可多个。" };
      }
      if (!time) return { ok: false, error: "外卖请填写出餐或送达时段。" };
      if (!price) return { ok: false, error: "外卖请填写预算或起步价。" };
      details.takeout = { areas, time, price };
    } else if (board.id === "shop") {
      const place = cleanLine(input.place, 80);
      if (!price) return { ok: false, error: "购物请填写预算或售价。" };
      if (!place || !areaLooksDetailed(place)) return { ok: false, error: "购物请填写所在或发货区/县。" };
      details.shop = { price, place };
    }
  }

  return { ok: true, details };
}

/** 把结构化字段拼进展示正文（保留运营者额外说明） */
export function composePostContent(baseContent: string, details: PostDetails): string {
  const parts: string[] = [];
  if (details.hire) {
    parts.push(`岗位：${details.hire.jobTitle}`);
    parts.push(`薪资：${details.hire.salary}`);
    parts.push(`地址：${details.hire.address}`);
  }
  if (details.offerService?.serviceAreas.length) {
    parts.push(`服务范围：${details.offerService.serviceAreas.join("、")}`);
  }
  if (details.ride) {
    parts.push(`起点：${details.ride.from}`);
    parts.push(`终点：${details.ride.to}`);
    parts.push(`出发：${details.ride.time}`);
  }
  if (details.meetup) {
    parts.push(`时间：${details.meetup.time}`);
    parts.push(`地点：${details.meetup.district}`);
  }
  if (details.housing) {
    parts.push(`区域：${details.housing.district}`);
    parts.push(`价格：${details.housing.price}`);
    parts.push(`户型/面积：${details.housing.layout}`);
  }
  if (details.market) {
    parts.push(`成色：${details.market.condition}`);
    parts.push(`价格：${details.market.price}`);
    parts.push(`交易地：${details.market.district}`);
  }
  if (details.rental) {
    parts.push(`租期：${details.rental.period}`);
    parts.push(`价格：${details.rental.price}`);
    parts.push(`范围：${details.rental.areas.join("、")}`);
  }
  if (details.supply) {
    parts.push(`数量：${details.supply.quantity}`);
    parts.push(`交货地：${details.supply.place}`);
  }
  if (details.takeout) {
    parts.push(`配送：${details.takeout.areas.join("、")}`);
    parts.push(`时段：${details.takeout.time}`);
    parts.push(`价格：${details.takeout.price}`);
  }
  if (details.shop) {
    parts.push(`价格：${details.shop.price}`);
    parts.push(`所在/发货地：${details.shop.place}`);
  }
  const structured = parts.join("\n");
  const extra = baseContent.trim();
  if (!structured) return extra;
  if (!extra) return structured;
  // 找协作时 collabContent 已是正文，避免重复
  if (details.collab && extra === details.collab.collabContent) return structured;
  if (extra.includes(structured)) return extra;
  return `${structured}\n\n${extra}`;
}

export function detailsFromFormData(formData: FormData): PostDetailsInput {
  return {
    jobTitle: formData.get("jobTitle"),
    salary: formData.get("salary"),
    address: formData.get("address"),
    serviceAreas: formData.get("serviceAreas"),
    collabType: formData.get("collabType"),
    collabContent: formData.get("collabContent") || formData.get("content"),
    contentFallback: String(formData.get("content") ?? ""),
    category: formData.get("category"),
    district: formData.get("district"),
    price: formData.get("price"),
    layout: formData.get("layout"),
    condition: formData.get("condition"),
    period: formData.get("period"),
    quantity: formData.get("quantity"),
    place: formData.get("place"),
    time: formData.get("time"),
    from: formData.get("fromPlace") ?? formData.get("from"),
    to: formData.get("toPlace") ?? formData.get("to"),
  };
}

export function detailsFromBody(body: Record<string, unknown>, content: string): PostDetailsInput {
  return {
    jobTitle: body.job_title ?? body.jobTitle,
    salary: body.salary,
    address: body.address,
    serviceAreas: body.service_areas ?? body.serviceAreas,
    collabType: body.collab_type ?? body.collabType,
    collabContent: body.collab_content ?? body.collabContent ?? content,
    contentFallback: content,
    category: body.category,
    district: body.district,
    price: body.price,
    layout: body.layout,
    condition: body.condition,
    period: body.period,
    quantity: body.quantity,
    place: body.place,
    time: body.time,
    from: body.from ?? body.from_place ?? body.fromPlace,
    to: body.to ?? body.to_place ?? body.toPlace,
  };
}

/** 未填 title 时用结构化字段拼一条短标题 */
export function fallbackTitleFromDetails(details: PostDetails): string {
  if (details.hire?.jobTitle) return details.hire.jobTitle;
  if (details.collab?.collabType) return details.collab.collabType;
  if (details.housing) return `${details.housing.district} ${details.housing.layout}`.trim();
  if (details.market) return `${details.market.district} ${details.market.condition}`.trim();
  if (details.rental) return details.rental.period;
  if (details.supply) return details.supply.quantity;
  if (details.meetup) return details.meetup.time;
  if (details.ride) return `${details.ride.from} → ${details.ride.to}`;
  if (details.takeout) return details.takeout.price;
  if (details.shop) return details.shop.price;
  return "";
}
