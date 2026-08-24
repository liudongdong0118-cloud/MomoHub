const STEMS = [
  "晨雾",
  "青柠",
  "星河",
  "微风",
  "暮色",
  "雪原",
  "橘灯",
  "青石",
  "云隙",
  "竹影",
  "潮汐",
  "萤火",
  "麦田",
  "霜叶",
  "远山",
  "暖茶",
  "松风",
  "月白",
  "赤霞",
  "浅湾",
  "谷雨",
  "白露",
  "小满",
  "惊蛰",
  "海盐",
  "薄荷",
  "柿子",
  "柚子",
  "桂花",
  "梅子",
  "杏仁",
  "燕麦",
  "可可",
  "晚风",
  "初晴",
  "细雨",
  "青禾",
  "木棉",
];

export function miaoNameStems() {
  return STEMS;
}

function pickStem() {
  return STEMS[Math.floor(Math.random() * STEMS.length)] ?? "晨雾";
}

/** 客户端占位名，形如 晨雾喵。真正唯一性在服务端 allocateDisplayName 保证。 */
export function suggestedMiaoName() {
  const n = Math.floor(Math.random() * 90) + 10;
  return `${pickStem()}喵${n}`;
}

export function normalizeDisplayName(raw: string) {
  return raw.trim().replace(/[\r\n"]/g, "").slice(0, 40);
}
