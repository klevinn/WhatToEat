
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  discoverNearbyMock,
  DiscoverProviderErrorMock,
  checkRateLimitMock,
  RateLimitUnavailableErrorMock,
} = vi.hoisted(() => {
  class MockDiscoverProviderError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "DiscoverProviderError";
    }
  }

  class MockRateLimitUnavailableError extends Error {
    constructor() {
      super("Rate-limiting storage is unavailable.");
      this.name = "RateLimitUnavailableError";
    }
  }

  return {
    discoverNearbyMock: vi.fn(),
    DiscoverProviderErrorMock: MockDiscoverProviderError,
    checkRateLimitMock: vi.fn(),
    RateLimitUnavailableErrorMock: MockRateLimitUnavailableError,
  };
});

vi.mock("@/lib/discover/services/discover.service", () => ({
  discoverNearby: discoverNearbyMock,
  DiscoverProviderError: DiscoverProviderErrorMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: checkRateLimitMock,
  RateLimitUnavailableError: RateLimitUnavailableErrorMock,
}));

import { POST } from "../route";

const validBody = {
  location: {
    latitude: 1.3,
    longitude: 103.8,
  },
  radius: 1000,
};

const successfulResult = {
  search: {
    location: validBody.location,
    radius: 1000,
    resultCount: 1,
  },
  restaurants: [
    {
      id: "restaurant:test:1.301000:103.801000",
      name: "Test Restaurant",
      category: "restaurant",
      location: {
        latitude: 1.301,
        longitude: 103.801,
      },
      distanceMeters: 150,
      cuisine: ["local"],
      address: "Test Address",
      openingHours: null,
      website: null,
      sources: [{ provider: "osm", id: "node:1" }],
    },
  ],
  providers: {
    osm: "success",
    onemap: "success",
  },
};

function createRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/discover", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/discover", () => {
  beforeEach(() => {
    discoverNearbyMock.mockReset();
    discoverNearbyMock.mockResolvedValue(successfulResult);

    checkRateLimitMock.mockReset();
    checkRateLimitMock.mockResolvedValue({
      allowed: true,
      limit: 20,
      remaining: 19,
      resetAt: Date.now() + 60_000,
      retryAfterSeconds: 0,
    });
  });

  it("returns 503 when rate-limit storage is unavailable", async () => {
    checkRateLimitMock.mockRejectedValue(
      new RateLimitUnavailableErrorMock(),
    );

    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("RATE_LIMIT_UNAVAILABLE");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 429 when the request limit has been reached", async () => {
    checkRateLimitMock.mockResolvedValue({
      allowed: false,
      limit: 20,
      remaining: 0,
      resetAt: Date.now() + 30_000,
      retryAfterSeconds: 30,
    });

    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(response.headers.get("X-RateLimit-Limit")).toBe("20");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON", async () => {
    const request = new NextRequest("http://localhost/api/discover", {
      method: "POST",
      body: "{invalid-json",
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(response.headers.get("X-RateLimit-Limit")).toBe("20");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 413 for an oversized request", async () => {
    const request = new NextRequest("http://localhost/api/discover", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(16 * 1024 + 1),
      },
      body: JSON.stringify(validBody),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(413);
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid location", async () => {
    const response = await POST(
      createRequest({
        ...validBody,
        location: { latitude: 100, longitude: 103.8 },
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_LOCATION");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid radius", async () => {
    const response = await POST(
      createRequest({ ...validBody, radius: 50 }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_RADIUS");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid food categories", async () => {
    const response = await POST(
      createRequest({
        ...validBody,
        filters: { categories: ["invalid_category"] },
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns successful discovery results and rate-limit headers", async () => {
    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toEqual(successfulResult);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("20");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("19");
    expect(discoverNearbyMock).toHaveBeenCalledTimes(1);
  });

  it("returns 502 when discovery providers are unavailable", async () => {
    discoverNearbyMock.mockRejectedValue(
      new DiscoverProviderErrorMock("Providers unavailable"),
    );

    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("PROVIDER_ERROR");
  });

  it("returns 500 for unexpected errors", async () => {
    discoverNearbyMock.mockRejectedValue(
      new Error("Unexpected internal failure"),
    );

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => { });

    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(consoleError).toHaveBeenCalledWith(
      "Unexpected Discover API error:",
      "Unexpected internal failure",
    );

    consoleError.mockRestore();
  });
});
