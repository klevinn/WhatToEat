
import { createHash, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";

export interface RateLimitConfig {
    name: string;
    limit: number;
    windowMs: number;
}

export interface RateLimitResult {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
}

export class RateLimitUnavailableError extends Error {
    constructor() {
        super("Rate-limiting storage is unavailable.");
        this.name = "RateLimitUnavailableError";
    }
}

const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

local windowStart = now - window

redis.call("ZREMRANGEBYSCORE", key, "-inf", windowStart)

local count = redis.call("ZCARD", key)

if count >= limit then
  local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
  local resetAt = tonumber(oldest[2]) + window
  return {0, 0, resetAt}
end

redis.call("ZADD", key, now, member)
redis.call("PEXPIRE", key, window)

local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
local resetAt = tonumber(oldest[2]) + window

return {1, limit - count - 1, resetAt}
`;

let redis: Redis | null = null;

function getRedis(): Redis {
    if (redis) {
        return redis;
    }

    const url =
        process.env.KV_REST_API_URL ??
        process.env.UPSTASH_REDIS_REST_URL;

    const token =
        process.env.KV_REST_API_TOKEN ??
        process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!url || !token) {
        throw new RateLimitUnavailableError();
    }

    redis = new Redis({ url, token });

    return redis;
}

function getClientIp(headers: Headers): string | null {
    const vercelIp = headers.get("x-vercel-forwarded-for");

    if (vercelIp?.trim()) {
        return vercelIp.split(",")[0].trim() || null;
    }

    if (process.env.NODE_ENV !== "production") {
        const forwardedIp = headers.get("x-forwarded-for");

        if (forwardedIp?.trim()) {
            return forwardedIp.split(",")[0].trim() || null;
        }

        return "127.0.0.1";
    }

    return null;
}

function hashClientIp(ip: string): string {
    return createHash("sha256").update(ip).digest("hex");
}

function validateConfig(config: RateLimitConfig): void {
    if (
        !Number.isInteger(config.limit) ||
        config.limit < 1 ||
        !Number.isFinite(config.windowMs) ||
        config.windowMs < 1 ||
        !config.name.trim()
    ) {
        throw new Error("Invalid rate-limit configuration.");
    }
}

export async function checkRateLimit(
    headers: Headers,
    config: RateLimitConfig,
): Promise<RateLimitResult> {
    validateConfig(config);

    const hasRedisUrl = Boolean(
        process.env.KV_REST_API_URL ??
        process.env.UPSTASH_REDIS_REST_URL,
    );

    const hasRedisToken = Boolean(
        process.env.KV_REST_API_TOKEN ??
        process.env.UPSTASH_REDIS_REST_TOKEN,
    );

    if (
        (!hasRedisUrl || !hasRedisToken) &&
        process.env.NODE_ENV !== "production"
    ) {
        return {
            allowed: true,
            limit: config.limit,
            remaining: config.limit,
            resetAt: Date.now() + config.windowMs,
            retryAfterSeconds: 0,
        };
    }

    const ip = getClientIp(headers);

    if (!ip) {
        throw new RateLimitUnavailableError();
    }

    const key = `rate-limit:${config.name}:${hashClientIp(ip)}`;
    const now = Date.now();

    try {
        const result = await getRedis().eval<
            [number, number, number, string],
            number[]
        >(
            SLIDING_WINDOW_SCRIPT,
            [key],
            [now, config.windowMs, config.limit, randomUUID()],
        );

        if (
            !Array.isArray(result) ||
            result.length !== 3 ||
            result.some((value) => !Number.isFinite(Number(value)))
        ) {
            throw new Error("Invalid Redis rate-limit response.");
        }

        const allowed = Number(result[0]) === 1;
        const remaining = Number(result[1]);
        const resetAt = Number(result[2]);

        return {
            allowed,
            limit: config.limit,
            remaining,
            resetAt,
            retryAfterSeconds: allowed
                ? 0
                : Math.max(1, Math.ceil((resetAt - now) / 1000)),
        };
    } catch {
        throw new RateLimitUnavailableError();
    }
}
