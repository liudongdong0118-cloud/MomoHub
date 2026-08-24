/** 找协作类型（可进 Client Component） */

export const COLLAB_TYPES = [
  "技术开发",
  "产品设计",
  "内容创作",
  "运营推广",
  "商务合作",
  "调研分析",
  "开源共建",
  "其他",
] as const;

export type CollabType = (typeof COLLAB_TYPES)[number];

const COLLAB_SET = new Set<string>(COLLAB_TYPES);

export function isCollabType(value: string): value is CollabType {
  return COLLAB_SET.has(value);
}
