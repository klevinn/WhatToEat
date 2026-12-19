import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { discoverNearbyMock, DiscoverProviderErrorMock } = vi.hoisted(() => {
  class MockDiscoverProviderError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "DiscoverProviderError";
    }
  }

  return {
    discoverNearbyMock: vi.fn(),
    DiscoverProviderErrorMock: MockDiscoverProviderError,
  };
});

vi.mock("@/lib/discover/services/discover.service", () => ({
  discoverNearby: discoverNearbyMock,
  DiscoverProviderError: DiscoverProviderErrorMock,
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
      cuisine: "local",
      address: "Test Address",
      openingHours: null,
      website: null,
      sources: ["osm"],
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
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/discover", () => {
  beforeEach(() => {
    discoverNearbyMock.mockReset();
    discoverNearbyMock.mockResolvedValue(successfulResult);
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
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid location", async () => {
    const response = await POST(
      createRequest({
        ...validBody,
        location: {
          latitude: 100,
          longitude: 103.8,
        },
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_LOCATION");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid radius", async () => {
    const response = await POST(
      createRequest({
        ...validBody,
        radius: 50,
      }),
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
        filters: {
          categories: ["invalid_category"],
        },
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(discoverNearbyMock).not.toHaveBeenCalled();
  });

  it("returns successful discovery results", async () => {
    const response = await POST(createRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toEqual(successfulResult);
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
      .mockImplementation(() => {});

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
