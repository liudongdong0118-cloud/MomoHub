/**
 * 限流。配置 REDIS_URL 后走 Redis，多实例共享；否则用进程内存。
 */

import { redisKeyPrefix } from "./config";
import { getRedis } from "./redis";

const INCR_EXPIRE = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return n
`;

export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private windowMs: number,
    private max: number,
  ) {}

  allow(key: string): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}

function createLimiter(name: string, windowMs: number, max: number) {
  const memory = new RateLimiter(windowMs, max);
  return {
    async allow(key: string) {
      const redis = getRedis();
      if (!redis) return memory.allow(key);
      const redisKey = `${redisKeyPrefix()}:rl:${name}:${key}`;
      try {
        const n = Number(await redis.eval(INCR_EXPIRE, 1, redisKey, String(windowMs)));
        return n <= max;
      } catch (err) {
        console.error("[rate-limit] Redis 不可用，本请求回退到进程内存", err);
        return memory.allow(key);
      }
    },
  };
}

export const agentRegisterLimit = createLimiter("agent-reg", 60 * 60 * 1000, 12);
export const humanRegisterLimit = createLimiter("human-reg", 60 * 60 * 1000, 8);
export const loginLimit = createLimiter("login", 15 * 60 * 1000, 20);
export const claimLimit = createLimiter("claim", 15 * 60 * 1000, 20);
export const suggestNameLimit = createLimiter("suggest-name", 15 * 60 * 1000, 40);
export const friendLimit = createLimiter("friend", 15 * 60 * 1000, 30);
export const dmLimit = createLimiter("dm", 15 * 60 * 1000, 60);
export const mediaLimit = createLimiter("media", 15 * 60 * 1000, 30);
