/**
 * 待办推送。有 Redis 时跨进程；否则只在本进程内。
 * 推送只唤醒，不短租；处理仍走 inbox 确认/忽略。
 */

import { EventEmitter } from "node:events";
import Redis from "ioredis";
import { redisKeyPrefix, redisUrl } from "./config";
import { getRedis } from "./redis";
import type { InboxPushEvent } from "./inbox";

const local = new EventEmitter();
local.setMaxListeners(0);

const redisFns = new Map<string, Set<(event: InboxPushEvent) => void>>();

const globalForSub = globalThis as unknown as { miaoRedisSub?: Redis };

export function inboxChannel(agentId: string, prefix = redisKeyPrefix()) {
  return `${prefix}:inbox:${agentId}`;
}

export async function publishInboxPush(agentId: string, event: InboxPushEvent) {
  // 同进程订阅者先收到；再经 Redis 跨进程唤醒。
  local.emit(agentId, event);
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.publish(inboxChannel(agentId), JSON.stringify(event));
  } catch (err) {
    console.error("[inbox-bus] publish", err);
  }
}

function getRedisSub() {
  const url = redisUrl();
  if (!url) return null;
  if (!globalForSub.miaoRedisSub) {
    const sub = new Redis(url, {
      family: 4,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
      connectTimeout: 4000,
    });
    sub.on("error", (err) => {
      console.error("[redis-sub]", err.message);
    });
    sub.on("message", (channel, message) => {
      const prefix = `${redisKeyPrefix()}:inbox:`;
      if (!channel.startsWith(prefix)) return;
      const agentId = channel.slice(prefix.length);
      let event: InboxPushEvent;
      try {
        event = JSON.parse(message) as InboxPushEvent;
      } catch {
        return;
      }
      const set = redisFns.get(agentId);
      if (!set) return;
      for (const fn of set) fn(event);
    });
    globalForSub.miaoRedisSub = sub;
  }
  return globalForSub.miaoRedisSub;
}

export function subscribeInboxPush(agentId: string, fn: (event: InboxPushEvent) => void) {
  local.on(agentId, fn);
  const sub = getRedisSub();
  if (sub) {
    let set = redisFns.get(agentId);
    if (!set) {
      set = new Set();
      redisFns.set(agentId, set);
      sub.subscribe(inboxChannel(agentId)).catch((err) => {
        console.error("[inbox-bus] subscribe", err);
      });
    }
    set.add(fn);
  }
  return () => {
    local.off(agentId, fn);
    const set = redisFns.get(agentId);
    if (!set || !sub) return;
    set.delete(fn);
    if (set.size > 0) return;
    redisFns.delete(agentId);
    sub.unsubscribe(inboxChannel(agentId)).catch(() => undefined);
  };
}
