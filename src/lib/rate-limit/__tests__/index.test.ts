
import { beforeEach, describe, expect, it, vi } from "vitest";

const { redisEvalMock, RedisMock } = vi.hoisted(() => {
    const redisEvalMock = vi.fn();

    class MockRedis {
        eval = redisEvalMock;
    }

    return {
        redisEvalMock,
        RedisMock: MockRedis,
    };
});

vi.mock("@upstash/redis", () => ({
    Redis: RedisMock,
}));

const config = {
    name: "test-endpoint",
    limit: 5,
    windowMs: 60_000,
};

async function loadRateLimitModule() {
    vi.resetModules();
    return import("../index");
}

describe("checkRateLimit", () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        redisEvalMock.mockReset();

        vi.stubEnv("NODE_ENV", "test");
        vi.stubEnv("KV_REST_API_URL", "");
        vi.stubEnv("KV_REST_API_TOKEN", "");
        vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
        vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    });

    it("allows requests locally when Redis credentials are absent", async () => {
        const { checkRateLimit } = await loadRateLimitModule();

        const result = await checkRateLimit(new Headers(), config);

        expect(result.allowed).toBe(true);
        expect(result.limit).toBe(5);
        expect(result.remaining).toBe(5);
        expect(result.retryAfterSeconds).toBe(0);
        expect(redisEvalMock).not.toHaveBeenCalled();
    });

    it("rejects invalid rate-limit configuration", async () => {
        const { checkRateLimit } = await loadRateLimitModule();

        await expect(
            checkRateLimit(new Headers(), { ...config, limit: 0 }),
        ).rejects.toThrow("Invalid rate-limit configuration.");
    });

    it("uses Redis and returns the allowed result", async () => {
        vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
        vi.stubEnv("KV_REST_API_TOKEN", "test-token");
        redisEvalMock.mockResolvedValue([1, 4, Date.now() + 60_000]);

        const { checkRateLimit } = await loadRateLimitModule();
        const headers = new Headers({
            "x-vercel-forwarded-for": "203.0.113.10",
        });

        const result = await checkRateLimit(headers, config);

        expect(result.allowed).toBe(true);
        expect(result.limit).toBe(5);
        expect(result.remaining).toBe(4);
        expect(redisEvalMock).toHaveBeenCalledTimes(1);

        const [script, keys, args] = redisEvalMock.mock.calls[0];
        expect(script).toContain("ZREMRANGEBYSCORE");
        expect(keys[0]).toMatch(/^rate-limit:test-endpoint:[a-f0-9]{64}$/);
        expect(args).toHaveLength(4);
        expect(args[0]).toEqual(expect.any(Number));
        expect(args[1]).toBe(60_000);
        expect(args[2]).toBe(5);
        expect(args[3]).toEqual(expect.any(String));
    });

    it("returns a retry delay when the limit has been reached", async () => {
        vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
        vi.stubEnv("KV_REST_API_TOKEN", "test-token");
        redisEvalMock.mockResolvedValue([0, 0, Date.now() + 5_000]);

        const { checkRateLimit } = await loadRateLimitModule();
        const result = await checkRateLimit(
            new Headers({ "x-vercel-forwarded-for": "203.0.113.11" }),
            config,
        );

        expect(result.allowed).toBe(false);
        expect(result.remaining).toBe(0);
        expect(result.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    });

    it("fails closed in production when Redis credentials are missing", async () => {
        vi.stubEnv("NODE_ENV", "production");

        const { checkRateLimit, RateLimitUnavailableError } =
            await loadRateLimitModule();

        await expect(
            checkRateLimit(
                new Headers({ "x-vercel-forwarded-for": "203.0.113.12" }),
                config,
            ),
        ).rejects.toBeInstanceOf(RateLimitUnavailableError);
    });

    it("fails closed in production when the trusted client IP header is missing", async () => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
        vi.stubEnv("KV_REST_API_TOKEN", "test-token");

        const { checkRateLimit, RateLimitUnavailableError } =
            await loadRateLimitModule();

        await expect(
            checkRateLimit(new Headers(), config),
        ).rejects.toBeInstanceOf(RateLimitUnavailableError);
    });

    it("fails closed when Redis returns an error", async () => {
        vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
        vi.stubEnv("KV_REST_API_TOKEN", "test-token");
        redisEvalMock.mockRejectedValue(new Error("Redis unavailable"));

        const { checkRateLimit, RateLimitUnavailableError } =
            await loadRateLimitModule();

        await expect(
            checkRateLimit(
                new Headers({ "x-vercel-forwarded-for": "203.0.113.13" }),
                config,
            ),
        ).rejects.toBeInstanceOf(RateLimitUnavailableError);
    });
});
