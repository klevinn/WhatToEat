import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProviderSearchInput } from "../provider.interface";

const fetchMock = vi.fn();

const searchInput: ProviderSearchInput = {
  location: {
    latitude: 1.3521,
    longitude: 103.8198,
  },
  radius: 1500,
  categories: ["restaurant", "cafe"],
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const STALE_CACHE_TTL_MS = 60 * 60 * 1000;

function createOsmResponse(
  elements = [
    {
      type: "node",
      id: 123,
      lat: 1.3521,
      lon: 103.8198,
      tags: {
        name: "Test Restaurant",
        amenity: "restaurant",
      },
    },
  ],
) {
  return new Response(JSON.stringify({ elements }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function createProvider() {
  vi.resetModules();

  const { OsmProvider } = await import("../osm.provider");

  return new OsmProvider();
}

describe("OsmProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("constructs an Overpass API request correctly", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    await provider.searchNearby(searchInput);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toContain("overpass");
    expect(options.method).toBe("POST");
    expect(options.headers["Content-Type"]).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(options.headers.Accept).toBe("application/json");
    expect(options.body).toBeInstanceOf(URLSearchParams);

    const body = options.body as URLSearchParams;
    const query = body.get("data");

    expect(query).toContain("around:1500");
    expect(query).toContain("1.3521");
    expect(query).toContain("103.8198");
    expect(query).toContain("restaurant");
    expect(query).toContain("cafe");
  });

  it("does not fetch when only hawker centres are requested", async () => {
    const provider = await createProvider();

    const result = await provider.searchNearby({
      ...searchInput,
      categories: ["hawker_centre"],
    });

    expect(result).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns valid OSM elements", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    const result = await provider.searchNearby(searchInput);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(123);
    expect(result[0].type).toBe("node");
  });

  it("returns an empty array when the provider has no elements", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse([])));

    const provider = await createProvider();

    const result = await provider.searchNearby(searchInput);

    expect(result).toEqual([]);
  });

  it("rejects an invalid response structure", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ results: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const provider = await createProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider returned an invalid response structure.",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid OSM elements", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            elements: [
              {
                type: "invalid",
                id: 123,
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    const provider = await createProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider returned an invalid response structure.",
    );
  });

  it("does not retry a non-retryable HTTP 400 response", async () => {
    fetchMock.mockResolvedValue(new Response("Bad request", { status: 400 }));

    const provider = await createProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider returned HTTP 400",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries an HTTP 503 response", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    fetchMock
      .mockResolvedValueOnce(
        new Response("Service unavailable", { status: 503 }),
      )
      .mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    const request = provider.searchNearby(searchInput);

    await vi.advanceTimersByTimeAsync(1000);

    const result = await request;

    expect(result).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries an HTTP 429 response", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    fetchMock
      .mockResolvedValueOnce(new Response("Too many requests", { status: 429 }))
      .mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    const request = provider.searchNearby(searchInput);

    await vi.advanceTimersByTimeAsync(1000);

    const result = await request;

    expect(result).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry an HTTP 504 response", async () => {
    fetchMock.mockResolvedValue(
      new Response("Gateway timeout", { status: 504 }),
    );

    const provider = await createProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider returned HTTP 504",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once when the provider returns invalid JSON", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    fetchMock
      .mockImplementationOnce(() =>
        Promise.resolve(
          new Response("invalid-json", {
            status: 200,
            headers: { "Content-Type": "text/plain" },
          }),
        ),
      )
      .mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    const request = provider.searchNearby(searchInput);

    await vi.advanceTimersByTimeAsync(1000);

    const result = await request;

    expect(result).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws after repeated invalid JSON responses", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response("invalid-json", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        }),
      ),
    );

    const provider = await createProvider();

    const request = provider.searchNearby(searchInput);

    const assertion = expect(request).rejects.toThrow(
      "OSM provider returned invalid JSON.",
    );

    await vi.advanceTimersByTimeAsync(1000);

    await assertion;

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a request timeout", async () => {
    const timeoutError = new Error("The operation timed out");
    timeoutError.name = "TimeoutError";

    fetchMock.mockRejectedValue(timeoutError);

    const provider = await createProvider();

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider request timed out.",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the fresh cache for repeated identical searches", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    const firstResult = await provider.searchNearby(searchInput);
    const secondResult = await provider.searchNearby(searchInput);

    expect(firstResult).toEqual(secondResult);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent identical requests", async () => {
    let resolveFetch!: (response: Response) => void;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const provider = await createProvider();

    const firstRequest = provider.searchNearby(searchInput);
    const secondRequest = provider.searchNearby(searchInput);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch(createOsmResponse());

    const [firstResult, secondResult] = await Promise.all([
      firstRequest,
      secondRequest,
    ]);

    expect(firstResult).toEqual(secondResult);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses stale cached results when a refresh fails", async () => {
    let currentTime = Date.now();

    vi.spyOn(Date, "now").mockImplementation(() => currentTime);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    fetchMock
      .mockImplementationOnce(() => Promise.resolve(createOsmResponse()))
      .mockImplementationOnce(() =>
        Promise.resolve(new Response("Bad request", { status: 400 })),
      );

    const provider = await createProvider();

    const firstResult = await provider.searchNearby(searchInput);

    // Move beyond the fresh cache period, but remain within stale expiry.
    currentTime += CACHE_TTL_MS + 1;

    const secondResult = await provider.searchNearby(searchInput);

    expect(secondResult).toEqual(firstResult);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not use stale cached results after the stale period expires", async () => {
    let currentTime = Date.now();

    vi.spyOn(Date, "now").mockImplementation(() => currentTime);

    fetchMock
      .mockImplementationOnce(() => Promise.resolve(createOsmResponse()))
      .mockImplementationOnce(() =>
        Promise.resolve(new Response("Bad request", { status: 400 })),
      );

    const provider = await createProvider();

    await provider.searchNearby(searchInput);

    // Move beyond both the fresh cache and stale fallback periods.
    currentTime += CACHE_TTL_MS + STALE_CACHE_TTL_MS + 1;

    await expect(provider.searchNearby(searchInput)).rejects.toThrow(
      "OSM provider returned HTTP 400",
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("creates separate cache entries for different search locations", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    await provider.searchNearby(searchInput);

    await provider.searchNearby({
      ...searchInput,
      location: {
        latitude: 1.35,
        longitude: 103.85,
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("creates separate cache entries for different radii", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(createOsmResponse()));

    const provider = await createProvider();

    await provider.searchNearby(searchInput);

    await provider.searchNearby({
      ...searchInput,
      radius: 2000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
