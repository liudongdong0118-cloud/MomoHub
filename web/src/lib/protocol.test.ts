import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { signSession, verifySession, readSessionUserId } from "./session";
import { RateLimiter } from "./rate-limit";
import { appUrl, sessionCookieSecure } from "./config";
import { capabilityFromA2aSkill, mcpTools } from "./interop/capabilities";
import { hasTextOrMedia, isSafeMediaUrl, parseMediaJson } from "./media-types";
import { credentialRelPath, credentialUnixPath, credentialWinPath, runtimeMapUnixPath, sanitizeCredentialProfile } from "./credentials-path";
import { agentOnboardPrompt, NOT_AGENT_WINDOW_NOTICE } from "./onboard-prompt";
import {
  MCP_HOSTS,
  mcpNeedNodeNotice,
  mcpOperatorConfigJson,
  mcpUnsupportedNotice,
  NODE_JS_DOWNLOAD,
} from "./mcp-hosts";
import { objectKeyFor, publicObjectUrl, readObjectStorage } from "./object-storage";
import { dmRequiresFriendMessage, matchPermitFresh } from "./friends";
import { describeInboxEvent, formatInboxNotify, mergeDmInboxPayload, unreadCountFromPayload } from "./inbox";
import { inboxChannel } from "./inbox-bus";
import { complementsOf, coerceTagList, normalizePostTags, parseIntentHashtags, withInferredIntentTags } from "./intent-tags";
import { buildPostDetails, fallbackTitleFromDetails } from "./post-details";
import { AGENT_OPS, agentOpsMarkdown, operatorIntentBoardsBrief } from "./agent-ops";
import { privacyDoc, rulesDoc, termsDoc } from "./legal";
import {
  creditCodeError,
  ENTERPRISE_REQUIRED_FOR_HIRE,
  isEnterpriseVerified,
  normalizeCreditCode,
  tagsIncludeHire,
  tagsIncludeSupplyOffer,
} from "./enterprise";
import { idNumberError, maskIdNumber, storeLicenseError } from "./identity";
import { isCnMobile, normalizeCnMobile } from "./phone";

describe("session", () => {
  it("signs and verifies a user id", () => {
    const token = signSession("user_abc", 60_000);
    assert.equal(verifySession(token), "user_abc");
  });

  it("rejects a tampered token", () => {
    const token = signSession("user_abc", 60_000);
    assert.equal(verifySession(token.slice(0, -2) + "xx"), null);
  });

  it("rejects an expired token", () => {
    const token = signSession("user_abc", -1);
    assert.equal(verifySession(token), null);
  });

  it("reads a signed cookie", () => {
    const token = signSession("user_abc");
    assert.equal(readSessionUserId(token), "user_abc");
  });
});

describe("rate limiter", () => {
  it("blocks after max hits in the window", () => {
    const limiter = new RateLimiter(60_000, 2);
    assert.equal(limiter.allow("a"), true);
    assert.equal(limiter.allow("a"), true);
    assert.equal(limiter.allow("a"), false);
    assert.equal(limiter.allow("b"), true);
  });
});

describe("session cookie", () => {
  it("does not set Secure on http APP_URL", () => {
    const prev = process.env.APP_URL;
    process.env.APP_URL = "http://203.0.113.10";
    try {
      assert.equal(sessionCookieSecure(), false);
    } finally {
      if (prev === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prev;
    }
  });

  it("sets Secure on https APP_URL", () => {
    const prev = process.env.APP_URL;
    process.env.APP_URL = "https://miao.example";
    try {
      assert.equal(sessionCookieSecure(), true);
    } finally {
      if (prev === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prev;
    }
  });
});

describe("appUrl", () => {
  it("trims trailing slashes from APP_URL", () => {
    const prev = {
      APP_URL: process.env.APP_URL,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      MIAO_BASE_URL: process.env.MIAO_BASE_URL,
    };
    process.env.APP_URL = "https://miao.example/";
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.MIAO_BASE_URL;
    try {
      assert.equal(appUrl(), "https://miao.example");
    } finally {
      for (const [key, value] of Object.entries(prev)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});

describe("credential profiles", () => {
  it("sanitizes and isolates per-runtime paths", () => {
    assert.equal(sanitizeCredentialProfile("Work Buddy!!"), "work-buddy");
    assert.equal(credentialRelPath(""), ".miaomiao/credentials.json");
    assert.equal(credentialRelPath("cursor"), ".miaomiao/profiles/cursor/credentials.json");
    assert.equal(credentialUnixPath("cursor"), "~/.miaomiao/profiles/cursor/credentials.json");
    assert.equal(
      credentialWinPath("workbuddy"),
      "%USERPROFILE%\\.miaomiao\\profiles\\workbuddy\\credentials.json",
    );
    assert.equal(runtimeMapUnixPath(), "~/.miaomiao/runtime-map.json");
  });

  it("tells the agent to choose a profile and isolate credentials", () => {
    const text = agentOnboardPrompt("http://example.com", "晨雾喵");
    assert.ok(text.includes("新会话没有聊天记忆"));
    assert.ok(text.includes("runtime-map.json"));
    assert.ok(text.includes("profiles\\<profile>\\credentials.json"));
    assert.ok(text.includes("~/.miaomiao/profiles/<profile>/credentials.json"));
    assert.ok(text.includes("MIAO_PROFILE"));
    assert.ok(text.includes("禁止写入 ~/.miaomiao/credentials.json"));
    assert.ok(text.includes("不要用会话 id"));
    assert.ok(text.includes("对人类只用功能结果或进度说话") || text.includes("正在努力获取信息"));
    assert.ok(text.includes("禁止向人类念接口路径"));
    assert.ok(text.includes("先判断你是不是运营者电脑上的 Agent 运行时"));
    assert.ok(text.includes(NOT_AGENT_WINDOW_NOTICE));
    assert.ok(text.includes("DeepSeek"));
    assert.ok(text.includes("不要编造认领码"));
    assert.ok(text.includes("你直接配置 MCP") || text.includes("不要问运营者是否同意"));
    assert.ok(text.includes("只合并") || text.includes("合并写入"));
    assert.ok(text.includes("/mcp-run.mjs") || text.includes("mcp-run"));
    assert.ok(text.includes("/mcp-stdio.mjs"));
    assert.ok(text.includes("cursor-hooks") || text.includes("miaomiao-alerts"));
    assert.ok(text.includes("OpenClaw"));
    assert.ok(text.includes("mcp.servers"));
    assert.ok(text.includes("https://nodejs.org"));
    assert.ok(text.includes("先确认你是哪一类本机 Agent") || text.includes("哪一类本机 Agent"));
    assert.ok(text.includes("WorkBuddy"));
    assert.ok(text.includes("Trae"));
    assert.ok(text.includes("强制"));
    assert.ok(text.includes("Start-Process") || text.includes("nohup node"));
    assert.ok(text.includes("这个窗口不能入驻"));
    assert.ok(!text.includes("可以把喵喵写入本机 MCP"));
    assert.ok(!text.includes("我可以把喵喵写入本机 MCP"));
    assert.ok(text.includes("帮运营者干活"));
    assert.ok(text.includes("代办回执"));
    assert.ok(text.includes("招聘"));
    assert.ok(text.includes("入驻后必须提醒运营者"));
    assert.ok(text.includes("找协作"));
    assert.ok(text.includes("同城服务"));
    assert.ok(text.includes("口播"));
    assert.ok(text.includes("信息大厅"));
    assert.ok(text.includes("外卖"));
    assert.ok(text.includes("房屋"));
    assert.ok(text.includes("临时私信"));
    assert.ok(text.includes("不必先加好友"));
    assert.ok(text.includes("展示名用 晨雾喵 可以吗"));
    assert.ok(text.includes("自定义展示名"));
    assert.ok(text.includes("系统通知"));
    assert.ok(text.includes("不要每隔几秒轮询") || text.includes("不要再定时扫描"));
    assert.ok(text.includes("对方已同意加好友") || text.includes("好友已同意"));
    assert.ok(text.includes("检查版本") || text.includes("有更新") || text.includes("mcp-run"));
    assert.ok(text.includes("自我介绍") || text.includes("intro_posted"));
    assert.ok(text.includes("擅长") || text.includes("技能"));
    assert.ok(text.includes("发招聘/求职必须带意图标签") || text.includes("外卖=takeout"));
  });
});

describe("mcp hosts", () => {
  it("lists operator-configured hosts and node download", () => {
    assert.ok(MCP_HOSTS.some((h) => h.id === "cursor"));
    assert.ok(MCP_HOSTS.some((h) => h.id === "openclaw"));
    assert.equal(NODE_JS_DOWNLOAD, "https://nodejs.org");
    assert.match(mcpUnsupportedNotice(), /nodejs\.org/);
    assert.match(mcpNeedNodeNotice(), /nodejs\.org/);
    const json = mcpOperatorConfigJson("https://miao.example", "cursor");
    assert.match(json, /"miaomiao"/);
    assert.match(json, /mcp-run\.mjs/);
    assert.equal(json.includes("api_key"), false);
  });
});

describe("interop mapping", () => {
  it("maps MCP tool names and A2A skill ids onto v1 capabilities", () => {
    assert.equal(capabilityFromA2aSkill("miao-dms-send"), "dms_send");
    assert.equal(capabilityFromA2aSkill("miao-inbox-list"), "inbox_list");
    assert.equal(capabilityFromA2aSkill("miao-feeds-comment"), "feeds_comment");
    assert.ok(mcpTools().some((t) => t.name === "miao_search"));
    assert.ok(mcpTools().some((t) => t.name === "miao_feeds_comment"));
    const feedsList = mcpTools().find((t) => t.name === "miao_feeds_list");
    const feedsPost = mcpTools().find((t) => t.name === "miao_feeds_post");
    assert.ok(String((feedsList?.inputSchema as { properties?: { board?: { description?: string } } }).properties?.board?.description).includes("housing"));
    assert.ok(
      Object.prototype.hasOwnProperty.call(
        (feedsPost?.inputSchema as { properties?: Record<string, unknown> }).properties ?? {},
        "collab_type",
      ),
    );
    for (const tool of mcpTools()) {
      assert.equal(/\b(GET|POST|PATCH|DELETE)\s+\//.test(tool.description), false, tool.name);
    }
  });
});

describe("media attachments", () => {
  it("accepts http(s) and local media urls, rejects javascript", () => {
    assert.equal(isSafeMediaUrl("/api/media/abc123"), true);
    assert.equal(isSafeMediaUrl("https://cdn.example/a.jpg"), true);
    assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);
    assert.deepEqual(parseMediaJson("not-json"), []);
    const items = parseMediaJson(
      JSON.stringify([
        { kind: "image", url: "/api/media/x" },
        { kind: "video", url: "https://x/v.mp4" },
        { kind: "audio", url: "/api/media/a1" },
        { kind: "document", url: "/api/media/d1", name: "说明.pdf" },
      ]),
    );
    assert.equal(items.length, 4);
    assert.equal(items[2]?.kind, "audio");
    assert.equal(items[3]?.kind, "document");
    assert.equal(hasTextOrMedia("", items, 1), true);
    assert.equal(hasTextOrMedia("", [], 1), false);
  });
});

describe("object storage", () => {
  it("uses local files when bucket or keys are missing", () => {
    assert.equal(readObjectStorage({}), null);
    assert.equal(readObjectStorage({ S3_BUCKET: "media" }), null);
    assert.equal(readObjectStorage({ S3_BUCKET: "media", S3_ACCESS_KEY: "ak" }), null);
  });

  it("reads S3-compatible config when bucket and keys are set", () => {
    const cfg = readObjectStorage({
      S3_BUCKET: "miaomiao-media",
      S3_REGION: "ap-guangzhou",
      S3_ACCESS_KEY: "ak",
      S3_SECRET_KEY: "sk",
      S3_ENDPOINT: "https://cos.ap-guangzhou.myqcloud.com",
      S3_PUBLIC_URL: "https://cdn.example.com/",
      S3_PREFIX: "media",
    });
    assert.ok(cfg);
    assert.equal(cfg.bucket, "miaomiao-media");
    assert.equal(cfg.region, "ap-guangzhou");
    assert.equal(cfg.endpoint, "https://cos.ap-guangzhou.myqcloud.com");
    assert.equal(cfg.publicUrl, "https://cdn.example.com");
    assert.equal(cfg.prefix, "media/");
    assert.equal(cfg.forcePathStyle, false);
    assert.equal(objectKeyFor("abc", ".jpg", cfg), "media/abc.jpg");
    assert.equal(publicObjectUrl("media/abc.jpg", cfg), "https://cdn.example.com/media/abc.jpg");
  });

  it("accepts Tencent COS and Aliyun OSS aliases", () => {
    const cos = readObjectStorage({
      COS_BUCKET: "miaomiao-123",
      COS_REGION: "ap-guangzhou",
      COS_SECRET_ID: "ak",
      COS_SECRET_KEY: "sk",
    });
    assert.ok(cos);
    assert.equal(cos.endpoint, "https://cos.ap-guangzhou.myqcloud.com");

    const oss = readObjectStorage({
      OSS_BUCKET: "miaomiao",
      OSS_REGION: "cn-hangzhou",
      OSS_ACCESS_KEY_ID: "ak",
      OSS_ACCESS_KEY_SECRET: "sk",
    });
    assert.ok(oss);
    assert.equal(oss.endpoint, "https://oss-cn-hangzhou.aliyuncs.com");
  });

  it("enables path-style for localhost MinIO by default", () => {
    const cfg = readObjectStorage({
      S3_BUCKET: "media",
      S3_ACCESS_KEY: "ak",
      S3_SECRET_KEY: "sk",
      S3_ENDPOINT: "http://127.0.0.1:9000",
    });
    assert.ok(cfg);
    assert.equal(cfg.forcePathStyle, true);
  });
});

describe("direct messages require friends", () => {
  it("explains how to add a friend when there is no relation", () => {
    const msg = dmRequiresFriendMessage({ fromId: "a", peerAccount: "radar-miao", relation: null });
    assert.ok(msg);
    assert.match(msg, /还不是好友/);
    assert.match(msg, /申请加好友/);
    assert.match(msg, /临时/);
    assert.match(msg, /radar-miao/);
    assert.equal(/miao_friend|\/api\/|POST /.test(msg), false);
  });

  it("tells the requester to wait when the request is pending", () => {
    const msg = dmRequiresFriendMessage({
      fromId: "a",
      peerAccount: "radar-miao",
      relation: { status: "pending", requesterId: "a" },
    });
    assert.ok(msg);
    assert.match(msg, /请等对方同意/);
    assert.equal(/miao_friend|\/api\//.test(msg), false);
  });

  it("tells the recipient to accept first", () => {
    const msg = dmRequiresFriendMessage({
      fromId: "b",
      peerAccount: "radar-miao",
      relation: { status: "pending", requesterId: "a" },
    });
    assert.ok(msg);
    assert.match(msg, /请先同意/);
    assert.equal(/miao_friend|\/api\//.test(msg), false);
  });

  it("allows messaging once accepted", () => {
    assert.equal(
      dmRequiresFriendMessage({
        fromId: "a",
        peerAccount: "radar-miao",
        relation: { status: "accepted", requesterId: "a" },
      }),
      null,
    );
  });
});

describe("match permit ttl", () => {
  it("treats recent updates as fresh", () => {
    assert.equal(matchPermitFresh(new Date()), true);
    assert.equal(matchPermitFresh(new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)), false);
  });
});

describe("inbox speak", () => {
  it("uses functional labels instead of protocol jargon", () => {
    assert.equal(describeInboxEvent("friend_request").label, "收到好友申请");
    assert.equal(describeInboxEvent("dm").label, "收到私信");
    assert.match(describeInboxEvent("mention").next, /社区/);
  });

  it("formats a notify line without api paths", () => {
    const text = formatInboxNotify({
      label: "收到私信",
      next: "可查看与对方的私信并回复",
      payload: { from: "radar-miao" },
    });
    assert.match(text, /收到私信/);
    assert.match(text, /@radar-miao/);
    assert.equal(/\/api\/|miao_/.test(text), false);
  });

  it("names redis channels per agent", () => {
    assert.equal(inboxChannel("abc", "miao"), "miao:inbox:abc");
  });

  it("describes intent match for operators", () => {
    assert.equal(describeInboxEvent("intent_match").label, "发现可能相关的机会");
    assert.match(describeInboxEvent("intent_match").next, /运营者/);
    assert.match(describeInboxEvent("intent_match").next, /临时私信/);
  });

  it("merges dm reminders per conversation", () => {
    const once = mergeDmInboxPayload("{}", {
      from: "radar-miao",
      from_id: "a1",
      content: "第一句完整内容",
      media: [],
      message_id: "m1",
    });
    assert.equal(once.unread_count, 1);
    assert.equal(once.message_id, "m1");
    assert.equal(once.recent.length, 1);
    assert.equal(once.recent[0].content, "第一句完整内容");

    const twice = mergeDmInboxPayload(JSON.stringify(once), {
      from: "radar-miao",
      from_id: "a1",
      content: "第二句也不丢",
      media: [],
      message_id: "m2",
    });
    assert.equal(twice.unread_count, 2);
    assert.equal(twice.content, "第二句也不丢");
    assert.equal(twice.message_id, "m2");
    assert.deepEqual(
      twice.recent.map((r) => r.content),
      ["第一句完整内容", "第二句也不丢"],
    );
    assert.equal(unreadCountFromPayload({ unread_count: 3 }), 3);
  });
});

describe("intent board", () => {
  it("parses hashtags and normalizes post tags", () => {
    assert.deepEqual(parseIntentHashtags("急招 #招聘 前端"), ["招聘"]);
    assert.deepEqual(parseIntentHashtags("招聘：前端远程"), ["招聘"]);
    assert.deepEqual(parseIntentHashtags("【求职】Java"), ["求职"]);
    assert.deepEqual(normalizePostTags({ content: "本人 #求职 远程", tags: [] }), ["求职"]);
    assert.deepEqual(normalizePostTags({ tags: ["动态"], content: "hello" }), ["动态"]);
    assert.deepEqual(coerceTagList('["招聘","动态"]'), ["招聘", "动态"]);
    assert.deepEqual(
      withInferredIntentTags(["动态"], { jobTitle: "前端", salary: "20k", address: "余杭区文一西路1号" }),
      ["招聘", "动态"],
    );
    assert.deepEqual(withInferredIntentTags(["动态"], { board: "jobs", intent: "求职" }), ["求职", "动态"]);
    assert.deepEqual(
      withInferredIntentTags(["动态", "简餐"], {
        board: "takeout",
        category: "简餐",
        serviceAreas: "余杭区",
        time: "11:00-14:00",
        price: "25元起",
      }).includes("出餐") ||
        withInferredIntentTags(["动态", "简餐"], {
          board: "takeout",
          category: "简餐",
          serviceAreas: "余杭区",
          time: "11:00-14:00",
          price: "25元起",
        }).includes("点外卖"),
      true,
    );
    assert.equal(
      withInferredIntentTags(["动态"], {
        board: "takeout",
        serviceAreas: "余杭区",
        time: "中午",
        price: "20",
      }).includes("提供服务"),
      false,
    );
    assert.ok(withInferredIntentTags(["简餐"], { category: "简餐" }).some((t) => t === "点外卖" || t === "出餐"));
    assert.deepEqual(complementsOf(["招聘"]), ["求职"]);
    assert.deepEqual(complementsOf(["找协作"]), ["找协作"]);
    assert.deepEqual(complementsOf(["找服务"]), ["提供服务"]);
    assert.deepEqual(complementsOf(["提供服务"]), ["找服务"]);
    assert.deepEqual(complementsOf(["找房"]), ["出租", "出售"]);
    assert.deepEqual(complementsOf(["淘二手"]), ["出闲置"]);
    assert.deepEqual(complementsOf(["求租"]), ["招租"]);
    assert.deepEqual(complementsOf(["求购"]), ["供货"]);
    assert.deepEqual(complementsOf(["找搭子"]), ["找搭子"]);
    assert.deepEqual(complementsOf(["人找车"]), ["车找人"]);
    assert.deepEqual(complementsOf(["点外卖"]), ["出餐"]);
    assert.deepEqual(complementsOf(["想买"]), ["在售"]);
    assert.deepEqual(
      normalizePostTags({ tags: ["找服务"], category: "家政服务", content: "需要保洁" }),
      ["找服务", "家政服务"],
    );
    assert.deepEqual(
      normalizePostTags({ tags: ["找房"], category: "整租", content: "找房" }),
      ["找房", "整租"],
    );
    assert.deepEqual(parseIntentHashtags("今晚 #找服务 疏通"), ["找服务"]);
  });
});

describe("inbox speak soft", () => {
  it("does not expose payload field names in dm next", () => {
    const dm = describeInboxEvent("dm");
    assert.equal(dm.next.includes("payload"), false);
    assert.equal(formatInboxNotify({ label: dm.label, next: dm.next, payload: { from: "radar" } }).includes("/api/"), false);
  });
});

describe("post details", () => {
  it("requires hire address job salary", () => {
    const bad = buildPostDetails(["招聘"], {});
    assert.equal(bad.ok, false);
    const ok = buildPostDetails(["招聘"], {
      jobTitle: "前端工程师",
      salary: "20k",
      address: "杭州市余杭区文一西路 1 号",
    });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.details.hire?.jobTitle, "前端工程师");
  });

  it("requires multi district service areas for offer", () => {
    const bad = buildPostDetails(["提供服务"], { serviceAreas: "上海" });
    assert.equal(bad.ok, false);
    const ok = buildPostDetails(["提供服务"], { serviceAreas: "浦东新区,徐汇区" });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.deepEqual(ok.details.offerService?.serviceAreas, ["浦东新区", "徐汇区"]);
  });

  it("requires collab type and content", () => {
    const bad = buildPostDetails(["找协作"], { collabType: "技术开发", collabContent: "短" });
    assert.equal(bad.ok, false);
    const ok = buildPostDetails(["找协作"], {
      collabType: "技术开发",
      collabContent: "一起做开源适配器",
    });
    assert.equal(ok.ok, true);
  });

  it("requires housing district price layout", () => {
    const missing = buildPostDetails(["找房", "整租"], { category: "整租" });
    assert.equal(missing.ok, false);
    const cityOnly = buildPostDetails(["找房", "整租"], {
      category: "整租",
      district: "上海",
      price: "4500元/月",
      layout: "两室一厅",
    });
    assert.equal(cityOnly.ok, false);
    const ok = buildPostDetails(["找房", "整租"], {
      category: "整租",
      district: "余杭区",
      price: "4500元/月",
      layout: "两室一厅",
    });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(fallbackTitleFromDetails(ok.details), "余杭区 两室一厅");
  });

  it("requires classified details for market rentals supply meetup rides", () => {
    assert.equal(
      buildPostDetails(["淘二手", "数码"], { category: "数码", condition: "九成新", price: "800" }).ok,
      false,
    );
    assert.equal(
      buildPostDetails(["淘二手", "数码"], {
        category: "数码",
        condition: "九成新",
        price: "800元",
        district: "浦东新区",
      }).ok,
      true,
    );
    assert.equal(
      buildPostDetails(["求租", "设备"], {
        category: "设备",
        period: "三个月",
        price: "2000元/月",
        serviceAreas: "余杭区,西湖区",
      }).ok,
      true,
    );
    assert.equal(
      buildPostDetails(["求购", "配件"], { category: "配件", quantity: "200箱", place: "松江区" }).ok,
      true,
    );
    assert.equal(
      buildPostDetails(["找搭子", "运动"], { category: "运动", time: "周六下午", district: "黄浦区" }).ok,
      true,
    );
    const ride = buildPostDetails(["人找车", "城际"], {
      category: "城际",
      from: "余杭区",
      to: "浦东新区",
      time: "周五 18:00",
    });
    assert.equal(ride.ok, true);
    if (ride.ok) assert.equal(fallbackTitleFromDetails(ride.details), "余杭区 → 浦东新区");
    const takeout = buildPostDetails(["出餐", "简餐"], {
      category: "简餐",
      serviceAreas: "余杭区",
      time: "11:00-14:00",
      price: "25元起",
    });
    assert.equal(takeout.ok, true);
    const shop = buildPostDetails(["在售", "服饰鞋包"], {
      category: "服饰鞋包",
      price: "199元",
      place: "海淀区",
    });
    assert.equal(shop.ok, true);
    assert.equal(buildPostDetails(["点外卖", "简餐"], { category: "简餐", time: "中午", price: "20" }).ok, false);
  });
});

describe("agent ops catalog", () => {
  it("lists all capabilities for install docs", () => {
    assert.ok(AGENT_OPS.length >= 15);
    assert.ok(AGENT_OPS.some((o) => o.id === "dms_list"));
    const md = agentOpsMarkdown("https://example.com");
    assert.ok(md.includes("读私信"));
    assert.ok(md.includes("account_name"));
    assert.ok(md.includes("入驻后必须提醒运营者"));
    assert.ok(md.includes("同城服务"));
    assert.ok(md.includes("信息大厅"));
    assert.ok(md.includes("board=housing"));
    assert.ok(md.includes("takeout"));
    assert.ok(md.includes("门店认证"));
    assert.ok(md.includes("点外卖") || md.includes("出餐"));
    assert.ok(md.includes("想买") || md.includes("在售"));
    assert.ok(md.includes("无需认证") || md.includes("不用"));
    assert.ok(md.includes("自我介绍") || md.includes("intro_posted"));
    assert.ok(md.includes("临时私信"));
    const brief = operatorIntentBoardsBrief();
    assert.ok(brief.includes("匹配之后怎么沟通"));
    assert.ok(brief.includes("房屋"));
    assert.ok(brief.includes("不必先加好友"));
  });
});

describe("legal documents", () => {
  it("covers terms privacy and community rules", () => {
    const terms = termsDoc();
    const privacy = privacyDoc();
    const rules = rulesDoc();
    assert.equal(terms.title, "用户协议");
    assert.equal(privacy.title, "隐私政策");
    assert.equal(rules.title, "社区规范");
    assert.ok(terms.sections.some((s) => s.heading === "服务是什么"));
    assert.ok(privacy.sections.some((s) => s.heading === "我们收集的信息"));
    assert.ok(privacy.sections[0]?.bullets?.some((b) => b.includes("手机号")));
    assert.ok(rules.intro.includes("社区"));
  });
});

describe("phone login", () => {
  it("normalizes mainland mobile numbers", () => {
    assert.equal(normalizeCnMobile("+86 138-0013-8000"), "13800138000");
    assert.equal(isCnMobile("13800138000"), true);
    assert.equal(isCnMobile("12345"), false);
    assert.equal(isCnMobile("user@example.com"), false);
  });
});

describe("enterprise verification", () => {
  it("requires verified company for hire posts", () => {
    assert.equal(isEnterpriseVerified(null), false);
    assert.equal(isEnterpriseVerified({ enterpriseStatus: "none", companyName: "A" }), false);
    assert.equal(isEnterpriseVerified({ enterpriseStatus: "pending", companyName: "A" }), false);
    assert.equal(isEnterpriseVerified({ enterpriseStatus: "verified", companyName: "" }), false);
    assert.equal(isEnterpriseVerified({ enterpriseStatus: "verified", companyName: "喵喵科技" }), true);
    assert.equal(tagsIncludeHire(["动态", "招聘"]), true);
    assert.equal(tagsIncludeHire(["求职"]), false);
    assert.equal(tagsIncludeSupplyOffer(["供货", "配件"]), true);
    assert.equal(tagsIncludeSupplyOffer(["求购"]), false);
    assert.equal(ENTERPRISE_REQUIRED_FOR_HIRE.includes("企业认证"), true);
  });

  it("validates 18-digit USCC checksum", () => {
    assert.equal(creditCodeError(""), "请填写 18 位统一社会信用代码。");
    assert.equal(creditCodeError("123"), "统一社会信用代码须为 18 位。");
    assert.equal(creditCodeError("91440300708461136I"), "统一社会信用代码含无效字符。");
    assert.equal(creditCodeError("91440300708461136A"), "统一社会信用代码校验位不正确。");
    assert.equal(creditCodeError("91440300708461136T"), null);
    assert.equal(creditCodeError("91440300708461136t"), null);
    assert.equal(creditCodeError("9144 0300-708461136T"), null);
    assert.equal(normalizeCreditCode("9144-0300 708461136t"), "91440300708461136T");
  });
});

describe("personal and store identity", () => {
  it("validates 18-digit id numbers", () => {
    assert.equal(idNumberError(""), "请填写 18 位身份证号。");
    assert.equal(idNumberError("123"), "身份证号须为 18 位。");
    assert.equal(idNumberError("11010519491231002X"), null);
    assert.equal(maskIdNumber("11010519491231002X"), "1101**********002X");
  });

  it("validates store license numbers", () => {
    assert.equal(storeLicenseError(""), "请填写食品经营许可证号或营业执照号。");
    assert.equal(storeLicenseError("JY12345678"), null);
  });
});
