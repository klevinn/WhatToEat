
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  oneMapGetMock,
  checkRateLimitMock,
  RateLimitUnavailableErrorMock,
} = vi.hoisted(() => {
  class MockRateLimitUnavailableError extends Error {
    constructor() {
      super("Rate-limiting storage is unavailable.");
      this.name = "RateLimitUnavailableError";
    }
  }

  return {
    oneMapGetMock: vi.fn(),
    checkRateLimitMock: vi.fn(),
    RateLimitUnavailableErrorMock: MockRateLimitUnavailableError,
  };
});

vi.mock("@/lib/discover/providers/onemap-auth", () => ({
  oneMapGet: oneMapGetMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: checkRateLimitMock,
  RateLimitUnavailableError: RateLimitUnavailableErrorMock,
}));

import { GET } from "../route";

function createRequest(query: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/location-search?q=${encodeURIComponent(query)}`,
  );
}

function createOneMapResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/location-search", () => {
  beforeEach(() => {
    oneMapGetMock.mockReset();

    checkRateLimitMock.mockReset();
    checkRateLimitMock.mockResolvedValue({
      allowed: true,
      limit: 60,
      remaining: 59,
      resetAt: Date.now() + 60_000,
      retryAfterSeconds: 0,
    });
  });

  it("returns 503 when rate-limit storage is unavailable", async () => {
    checkRateLimitMock.mockRejectedValue(
      new RateLimitUnavailableErrorMock(),
    );

    const response = await GET(createRequest("Jurong East"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      success: false,
      error: "Location search is temporarily unavailable.",
    });
    expect(oneMapGetMock).not.toHaveBeenCalled();
  });

  it("returns 429 when the request limit has been reached", async () => {
    checkRateLimitMock.mockResolvedValue({
      allowed: false,
      limit: 60,
      remaining: 0,
      resetAt: Date.now() + 25_000,
      retryAfterSeconds: 25,
    });

    const response = await GET(createRequest("Jurong East"));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.success).toBe(false);
    expect(response.headers.get("Retry-After")).toBe("25");
    expect(response.headers.get("X-RateLimit-Limit")).toBe("60");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(oneMapGetMock).not.toHaveBeenCalled();
  });

  it("returns an empty result for queries shorter than two characters", async () => {
    const response = await GET(createRequest("A"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, results: [] });
    expect(response.headers.get("X-RateLimit-Limit")).toBe("60");
    expect(oneMapGetMock).not.toHaveBeenCalled();
  });

  it("returns 400 for queries longer than 100 characters", async () => {
    const response = await GET(createRequest("A".repeat(101)));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(oneMapGetMock).not.toHaveBeenCalled();
  });

  it("returns formatted location suggestions", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        found: 1,
        results: [
          {
            SEARCHVAL: "Jurong East MRT Station",
            ADDRESS: "10 Jurong East Street 12",
            LATITUDE: "1.3331",
            LONGITUDE: "103.7422",
          },
        ],
      }),
    );

    const response = await GET(createRequest("Jurong East"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.results).toHaveLength(1);
    expect(body.results[0]).toEqual({
      id: "1.3331,103.7422",
      label: "Jurong East MRT Station",
      address: "10 Jurong East Street 12",
      latitude: 1.3331,
      longitude: 103.7422,
    });
    expect(oneMapGetMock).toHaveBeenCalledTimes(1);
  });

  it("filters out coordinates outside Singapore", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        results: [
          {
            SEARCHVAL: "Singapore Location",
            ADDRESS: "Singapore",
            LATITUDE: "1.3",
            LONGITUDE: "103.8",
          },
          {
            SEARCHVAL: "Outside Singapore",
            ADDRESS: "Somewhere else",
            LATITUDE: "3.1",
            LONGITUDE: "101.6",
          },
        ],
      }),
    );

    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results).toHaveLength(1);
    expect(body.results[0].label).toBe("Singapore Location");
  });

  it("filters out invalid coordinates", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        results: [
          {
            SEARCHVAL: "Invalid Location",
            LATITUDE: "invalid",
            LONGITUDE: "103.8",
          },
        ],
      }),
    );

    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results).toEqual([]);
  });

  it("rejects malformed OneMap result entries safely", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        results: [null],
      }),
    );

    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
  });

  it("limits suggestions to eight results", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        results: Array.from({ length: 12 }, (_, index) => ({
          SEARCHVAL: `Location ${index}`,
          ADDRESS: `Address ${index}`,
          LATITUDE: "1.3",
          LONGITUDE: String(103.8 + index * 0.001),
        })),
      }),
    );

    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results).toHaveLength(8);
  });

  it("returns 502 when OneMap responds with an HTTP error", async () => {
    oneMapGetMock.mockResolvedValue(createOneMapResponse({}, 503));

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
    consoleError.mockRestore();
  });

  it("returns 502 when OneMap returns an API-level authentication error", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({
        error: "Invalid token",
        found: 0,
        results: [],
      }),
    );

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
    expect(body.results).toBeUndefined();
    consoleError.mockRestore();
  });

  it("returns 502 for an invalid OneMap response structure", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({ unexpected: "response" }),
    );

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(createRequest("Location"));

    expect(response.status).toBe(502);
    consoleError.mockRestore();
  });

  it("returns 502 when OneMap returns a non-array results field", async () => {
    oneMapGetMock.mockResolvedValue(
      createOneMapResponse({ results: "not-an-array" }),
    );

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(createRequest("Location"));

    expect(response.status).toBe(502);
    consoleError.mockRestore();
  });

  it("returns 502 when the OneMap request throws", async () => {
    oneMapGetMock.mockRejectedValue(new Error("Network failure"));

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(createRequest("Location"));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
    consoleError.mockRestore();
  });
});
