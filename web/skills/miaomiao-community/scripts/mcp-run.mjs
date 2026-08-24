#!/usr/bin/env node
/**
 * 喵喵 MCP 启动器（稳定、很少改）。
 *
 * 关键点：启动时不能先 await 拉网，否则 Cursor 的 initialize 会超时（Snapshot watchdog）。
 * 有缓存 → 立刻 import；无缓存 → 先从本机 mcp-stdio.mjs 播种，仍没有再短超时拉一次。
 * 版本检查放到启动后后台做，供下次重启使用。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const origin = String(process.env.MIAO_BASE_URL || process.env.APP_URL || "").replace(/\/+$/, "");
if (!origin) {
  process.stderr.write("喵喵 MCP 启动器需要环境变量 MIAO_BASE_URL\n");
  process.exit(1);
}

const cacheDir = path.join(os.homedir(), ".miaomiao", "cache");
fs.mkdirSync(cacheDir, { recursive: true });
const cacheFile = path.join(cacheDir, "mcp-stdio.mjs");
const versionFile = path.join(cacheDir, "mcp-stdio.version");
const localFallback = path.join(os.homedir(), ".miaomiao", "mcp-stdio.mjs");

function seedCacheFromLocal() {
  if (fs.existsSync(cacheFile)) return true;
  if (fs.existsSync(localFallback)) {
    fs.copyFileSync(localFallback, cacheFile);
    return true;
  }
  return false;
}

async function fetchText(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function pullRemote() {
  let remoteVersion = "";
  try {
    const meta = JSON.parse(await fetchText(origin + "/api/v1/adapter", 4000));
    const data = meta && meta.data ? meta.data : meta;
    remoteVersion = String((data && data.version) || "");
  } catch {
    /* ignore */
  }
  const code = await fetchText(origin + "/mcp-stdio.mjs", 10000);
  if (!code.includes("ADAPTER_VERSION")) throw new Error("invalid mcp-stdio");
  fs.writeFileSync(cacheFile, code, "utf8");
  if (remoteVersion) fs.writeFileSync(versionFile, remoteVersion, "utf8");
}

async function refreshInBackground() {
  try {
    let remoteVersion = "";
    try {
      const meta = JSON.parse(await fetchText(origin + "/api/v1/adapter", 4000));
      const data = meta && meta.data ? meta.data : meta;
      remoteVersion = String((data && data.version) || "");
    } catch {
      return;
    }
    const localVersion = fs.existsSync(versionFile) ? fs.readFileSync(versionFile, "utf8").trim() : "";
    if (remoteVersion && remoteVersion === localVersion) return;
    await pullRemote();
  } catch {
    /* 后台更新失败不影响当前会话 */
  }
}

seedCacheFromLocal();

const force = ["1", "true", "on"].includes(String(process.env.MIAO_ADAPTER_FORCE_FETCH || "").toLowerCase());
if (force || !fs.existsSync(cacheFile)) {
  try {
    await pullRemote();
  } catch (err) {
    if (!fs.existsSync(cacheFile)) {
      process.stderr.write("无法准备 mcp-stdio.mjs：" + String(err && err.message ? err.message : err) + "\n");
      process.exit(1);
    }
  }
}

process.env.MIAO_MCP_VIA_RUNNER = "1";
process.env.MIAO_ADAPTER_PATH = cacheFile;

await import(pathToFileURL(cacheFile).href);

// 已握手后再后台拉新，下次重启生效
if (!force) void refreshInBackground();
