import { beforeEach, describe, expect, it, vi } from "vitest";

const { oneMapGetMock } = vi.hoisted(() => ({
  oneMapGetMock: vi.fn(),
}));

vi.mock("../onemap-auth", () => ({
  oneMapGet: oneMapGetMock,
}));

import type { ProviderSearchInput } from "../provider.interface";

const searchInput: ProviderSearchInput = {
  location: {
    latitude: 1.3,
    longitude: 103.8,
  },
  radius: 1000,
  categories: ["hawker_centre"],
};

function createResponse(records: unknown[]): Response {
  return new Response(
    JSON.stringify({
      SrchResults: [
        {
          FeatCount: records.length,
          Theme_Name: "Hawker Centres",
        },
        ...records,
      ],
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
}

describe("OneMapProvider", () => {
  beforeEach(() => {
    vi.resetModules();
    oneMapGetMock.mockReset();
  });

  it("requests hawker centres using geographic extents", async () => {
    oneMapGetMock.mockResolvedValue(
      createResponse([
        {
          NAME: "Test Hawker Centre",
        },
      ]),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    const results = await provider.searchNearby(searchInput);

    expect(results).toEqual([
      {
        NAME: "Test Hawker Centre",
      },
    ]);

    expect(oneMapGetMock).toHaveBeenCalledTimes(1);

    const requestedUrl = new URL(oneMapGetMock.mock.calls[0][0]);

    expect(requestedUrl.origin).toBe("https://www.onemap.gov.sg");

    expect(requestedUrl.pathname).toBe("/api/public/themesvc/retrieveTheme");

    expect(requestedUrl.searchParams.get("queryName")).toBe(
      "ssot_hawkercentres",
    );

    expect(requestedUrl.searchParams.get("extents")).toBeTruthy();
  });

  it("reuses cached results for the same geographic extents", async () => {
    oneMapGetMock.mockResolvedValue(
      createResponse([
        {
          NAME: "Cached Hawker Centre",
        },
      ]),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    const firstResults = await provider.searchNearby(searchInput);
    const secondResults = await provider.searchNearby(searchInput);

    expect(firstResults).toEqual(secondResults);
    expect(oneMapGetMock).toHaveBeenCalledTimes(1);
  });

  it("returns stale cached records when refresh fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    oneMapGetMock
      .mockResolvedValueOnce(
        createResponse([{ NAME: "Stale Hawker Centre" }]),
      )
      .mockRejectedValueOnce(new Error("OneMap unavailable"));

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    const firstResults = await provider.searchNearby(searchInput);

    vi.setSystemTime(new Date("2026-01-02T00:00:01Z"));

    await expect(provider.searchNearby(searchInput)).resolves.toEqual(
      firstResults,
    );

    vi.useRealTimers();
  });

  it("deduplicates simultaneous requests for the same extents", async () => {
    let resolveRequest!: (response: Response) => void;

    oneMapGetMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    const firstRequest = provider.searchNearby(searchInput);
    const secondRequest = provider.searchNearby(searchInput);

    expect(oneMapGetMock).toHaveBeenCalledTimes(1);

    resolveRequest(
      createResponse([
        {
          NAME: "Shared Hawker Centre",
        },
      ]),
    );

    const [firstResults, secondResults] = await Promise.all([
      firstRequest,
      secondRequest,
    ]);

    expect(firstResults).toEqual(secondResults);
    expect(firstResults).toHaveLength(1);
  });

  it("throws when OneMap returns an HTTP error", async () => {
    oneMapGetMock.mockResolvedValue(
      new Response("Service unavailable", {
        status: 503,
        statusText: "Service Unavailable",
      }),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OneMap provider returned HTTP 503",
    );
  });

  it("throws when OneMap returns invalid JSON", async () => {
    oneMapGetMock.mockResolvedValue(
      new Response("not-json", {
        status: 200,
      }),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OneMap provider returned invalid JSON",
    );
  });

  it("throws when OneMap returns an invalid response structure", async () => {
    oneMapGetMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          unexpected: [],
        }),
        {
          status: 200,
        },
      ),
    );

    const { OneMapProvider } = await import("../onemap.provider");
    const provider = new OneMapProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OneMap provider returned an invalid response structure",
    );
  });
});
