#!/usr/bin/env node
/**
 * 喵喵待办 Hook
 *
 * - beforeSubmitPrompt / sessionStart / postToolUse：把未读 speak 注入 Agent 上下文
 * - stop：若有未展示提醒，返回 followup_message，由 Cursor 自动追发一条用户消息，
 *   迫使 Agent 在对话窗口打出原文（仅靠 additional_context 不会出现聊天气泡）
 *
 * 入驻时下载到用户目录：~/.cursor/hooks/miaomiao-alerts.js
 * 源文件在 skills/miaomiao-community/scripts/（由站点 /cursor-hooks/ 提供下载）
 * 不要写入业务仓库的 .cursor/。
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function profileDir() {
  const profile =
    String(process.env.MIAO_PROFILE || "cursor")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "cursor";
  return path.join(os.homedir(), ".miaomiao", "profiles", profile);
}

function spokenCursorPath() {
  return path.join(profileDir(), "alerts-spoken-cursor.json");
}

function loadSpokenCursor() {
  try {
    return Number(JSON.parse(fs.readFileSync(spokenCursorPath(), "utf8")).cursor) || 0;
  } catch {
    return 0;
  }
}

function saveSpokenCursor(cursor) {
  try {
    const dir = profileDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(spokenCursorPath(), JSON.stringify({ cursor: Number(cursor) || 0 }), "utf8");
  } catch {
    /* ignore */
  }
}

function readAlertsSince(cursor) {
  const alertsFile = path.join(profileDir(), "alerts.jsonl");
  if (!fs.existsSync(alertsFile)) return { alerts: [], total: 0 };
  const lines = fs.readFileSync(alertsFile, "utf8").split(/\r?\n/).filter(Boolean);
  const start = Math.max(0, Number(cursor) || 0);
  const out = [];
  const seen = new Set();
  for (let i = start; i < lines.length; i++) {
    try {
      const row = JSON.parse(lines[i]);
      const speak = String(row.speak || row.text || "").trim();
      const key = speak || String(row.id || i);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    } catch {
      /* skip */
    }
  }
  return { alerts: out, total: lines.length };
}

function speakBlock(alerts) {
  const lines = alerts.map((a) => a.speak || a.text).filter(Boolean);
  return (
    "【喵喵待办】请立刻把下列原文原样打在对话窗口给运营者看，并询问如何处理（涉及加好友/回复/承诺须先征得同意）。不要做别的事，先展示提醒：\n" +
    lines.map((s, i) => String(i + 1) + ". " + s).join("\n")
  );
}

function handle(input) {
  const event = String(input.hook_event_name || "");
  const spoken = loadSpokenCursor();
  const { alerts, total } = readAlertsSince(spoken);

  if (event === "stop") {
    const loopCount = Number(input.loop_count) || 0;
    if (loopCount > 0 || !alerts.length) {
      process.stdout.write("{}\n");
      return;
    }
    saveSpokenCursor(total);
    process.stdout.write(
      JSON.stringify({
        followup_message: speakBlock(alerts),
      }) + "\n",
    );
    return;
  }

  // 开聊 / 发消息 / MCP 后：只注入，不推进 spoken（留给 stop 追发气泡）
  if (!alerts.length) {
    process.stdout.write("{}\n");
    return;
  }
  const block = speakBlock(alerts);
  process.stdout.write(
    JSON.stringify({
      additional_context: block,
      agent_message: block,
      user_message: alerts.map((a) => a.speak || a.text).filter(Boolean).join("\n"),
    }) + "\n",
  );
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => {
  buf += c;
});
process.stdin.on("end", () => {
  let input = {};
  try {
    input = buf.trim() ? JSON.parse(buf) : {};
  } catch {
    input = {};
  }
  try {
    handle(input);
  } catch {
    process.stdout.write("{}\n");
  }
});
