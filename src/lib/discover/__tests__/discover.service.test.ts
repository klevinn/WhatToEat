import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DiscoverRequest } from "../schemas/discover.schema";
import type { OsmElement } from "../providers/osm.provider";
import type { OneMapRecord } from "../providers/onemap.provider";

const { osmSearchNearby, oneMapSearchNearby } = vi.hoisted(() => ({
  osmSearchNearby: vi.fn(),
  oneMapSearchNearby: vi.fn(),
}));

vi.mock("../providers/osm.provider", () => ({
  OsmProvider: class {
    searchNearby = osmSearchNearby;
  },
}));

vi.mock("../providers/onemap.provider", () => ({
  OneMapProvider: class {
    searchNearby = oneMapSearchNearby;
  },
}));

import {
  discoverNearby,
  DiscoverProviderError,
} from "../services/discover.service";

const origin = {
  latitude: 1.3,
  longitude: 103.8,
};

const baseRequest: DiscoverRequest = {
  location: origin,
  radius: 1000,
};

function createOsmElement(overrides: Partial<OsmElement> = {}): OsmElement {
  return {
    type: "node",
    id: 100,
    lat: 1.301,
    lon: 103.801,
    tags: {
      name: "Orchard Cafe",
      amenity: "restaurant",
      cuisine: "local",
    },
    ...overrides,
  };
}

function createOneMapRecord(
  overrides: Record<string, unknown> = {},
): OneMapRecord {
  return {
    STATUS: "Existing",
    NAME: "Maxwell Food Centre",
    LatLng: "1.302,103.802",
    ADDRESS_MYENV: "1 Kadayanallur Street",
    ...overrides,
  };
}

describe("discoverNearby", () => {
  beforeEach(() => {
    osmSearchNearby.mockReset().mockResolvedValue([]);
    oneMapSearchNearby.mockReset().mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("queries both providers when no category filter is supplied", async () => {
    await discoverNearby(baseRequest);

    expect(osmSearchNearby).toHaveBeenCalledTimes(1);
    expect(oneMapSearchNearby).toHaveBeenCalledTimes(1);

    const expectedInput = {
      location: origin,
      radius: 1000,
      categories: [
        "restaurant",
        "cafe",
        "fast_food",
        "food_court",
        "hawker_centre",
      ],
    };

    expect(osmSearchNearby).toHaveBeenCalledWith(expectedInput);
    expect(oneMapSearchNearby).toHaveBeenCalledWith(expectedInput);
  });

  it("returns results from both providers in one response", async () => {
    osmSearchNearby.mockResolvedValue([createOsmElement()]);

    oneMapSearchNearby.mockResolvedValue([createOneMapRecord()]);

    const result = await discoverNearby(baseRequest);

    expect(result.restaurants).toHaveLength(2);

    expect(result.restaurants.map((restaurant) => restaurant.name)).toEqual([
      "Orchard Cafe",
      "Maxwell Food Centre",
    ]);

    expect(result.providers).toEqual({
      osm: "success",
      onemap: "success",
    });

    expect(result.search).toEqual({
      location: origin,
      radius: 1000,
      resultCount: 2,
    });
  });

  it("returns restaurants sorted by distance", async () => {
    osmSearchNearby.mockResolvedValue([
      createOsmElement({
        id: 101,
        lat: 1.305,
        lon: 103.805,
        tags: {
          name: "Farther Restaurant",
          amenity: "restaurant",
        },
      }),
      createOsmElement({
        id: 102,
        lat: 1.301,
        lon: 103.801,
        tags: {
          name: "Nearby Restaurant",
          amenity: "restaurant",
        },
      }),
    ]);

    const result = await discoverNearby({
      ...baseRequest,
      filters: {
        categories: ["restaurant"],
      },
    });

    expect(result.restaurants.map((restaurant) => restaurant.name)).toEqual([
      "Nearby Restaurant",
      "Farther Restaurant",
    ]);
  });

  it("filters restaurants outside the requested radius", async () => {
    osmSearchNearby.mockResolvedValue([
      createOsmElement({
        id: 101,
        lat: 1.301,
        lon: 103.801,
        tags: {
          name: "Nearby Restaurant",
          amenity: "restaurant",
        },
      }),
      createOsmElement({
        id: 102,
        lat: 1.4,
        lon: 103.9,
        tags: {
          name: "Faraway Restaurant",
          amenity: "restaurant",
        },
      }),
    ]);

    const result = await discoverNearby({
      ...baseRequest,
      radius: 500,
      filters: {
        categories: ["restaurant"],
      },
    });

    expect(result.restaurants).toHaveLength(1);
    expect(result.restaurants[0].name).toBe("Nearby Restaurant");
  });

  it("skips OneMap when only non-hawker categories are requested", async () => {
    const result = await discoverNearby({
      ...baseRequest,
      filters: {
        categories: ["restaurant", "cafe"],
      },
    });

    expect(osmSearchNearby).toHaveBeenCalledTimes(1);
    expect(oneMapSearchNearby).not.toHaveBeenCalled();

    expect(result.providers).toEqual({
      osm: "success",
      onemap: "skipped",
    });
  });

  it("skips OSM when only hawker centres are requested", async () => {
    const result = await discoverNearby({
      ...baseRequest,
      filters: {
        categories: ["hawker_centre"],
      },
    });

    expect(osmSearchNearby).not.toHaveBeenCalled();
    expect(oneMapSearchNearby).toHaveBeenCalledTimes(1);

    expect(result.providers).toEqual({
      osm: "skipped",
      onemap: "success",
    });
  });

  it("keeps OneMap results when OSM fails", async () => {
    osmSearchNearby.mockRejectedValue(new Error("OSM unavailable"));

    oneMapSearchNearby.mockResolvedValue([createOneMapRecord()]);

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const result = await discoverNearby(baseRequest);

    expect(result.restaurants).toHaveLength(1);
    expect(result.restaurants[0].name).toBe("Maxwell Food Centre");

    expect(result.providers).toEqual({
      osm: "unavailable",
      onemap: "success",
    });

    expect(consoleError).toHaveBeenCalled();
  });

  it("keeps OSM results when OneMap fails", async () => {
    osmSearchNearby.mockResolvedValue([createOsmElement()]);

    oneMapSearchNearby.mockRejectedValue(new Error("OneMap unavailable"));

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const result = await discoverNearby(baseRequest);

    expect(result.restaurants).toHaveLength(1);
    expect(result.restaurants[0].name).toBe("Orchard Cafe");

    expect(result.providers).toEqual({
      osm: "success",
      onemap: "unavailable",
    });

    expect(consoleError).toHaveBeenCalled();
  });

  it("throws DiscoverProviderError when both providers fail", async () => {
    osmSearchNearby.mockRejectedValue(new Error("OSM unavailable"));
    oneMapSearchNearby.mockRejectedValue(new Error("OneMap unavailable"));

    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(discoverNearby(baseRequest)).rejects.toBeInstanceOf(
      DiscoverProviderError,
    );
  });

  it("returns an empty result when both providers succeed with no records", async () => {
    const result = await discoverNearby(baseRequest);

    expect(result.restaurants).toEqual([]);

    expect(result.search.resultCount).toBe(0);

    expect(result.providers).toEqual({
      osm: "success",
      onemap: "success",
    });
  });

  it("ignores invalid records returned by providers", async () => {
    osmSearchNearby.mockResolvedValue([
      createOsmElement(),
      createOsmElement({
        id: 200,
        tags: {
          name: "Invalid Restaurant",
          amenity: "unknown",
        },
      }),
    ]);

    oneMapSearchNearby.mockResolvedValue([
      createOneMapRecord(),
      createOneMapRecord({
        STATUS: "Closed",
        NAME: "Closed Hawker Centre",
      }),
    ]);

    const result = await discoverNearby(baseRequest);

    expect(result.restaurants).toHaveLength(2);

    expect(result.restaurants.map((restaurant) => restaurant.name)).toEqual([
      "Orchard Cafe",
      "Maxwell Food Centre",
    ]);
  });

  it("generates deterministic restaurant IDs", async () => {
    osmSearchNearby.mockResolvedValue([createOsmElement()]);

    const firstResult = await discoverNearby({
      ...baseRequest,
      filters: {
        categories: ["restaurant"],
      },
    });

    const secondResult = await discoverNearby({
      ...baseRequest,
      filters: {
        categories: ["restaurant"],
      },
    });

    expect(firstResult.restaurants[0].id).toBe(secondResult.restaurants[0].id);

    expect(firstResult.restaurants[0].id).toBe(
      "restaurant:orchard-cafe:1.301000:103.801000",
    );
  });

  it("handles OSM rejection with a non-Error value", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    osmSearchNearby.mockRejectedValue("Unexpected OSM failure");
    oneMapSearchNearby.mockResolvedValue([]);

    await discoverNearby(baseRequest);

    expect(consoleError).toHaveBeenCalledWith(
      "OSM provider failed:",
      "Unknown OSM error",
    );
  });

  it("handles OneMap rejection with a non-Error value", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    osmSearchNearby.mockResolvedValue([]);
    oneMapSearchNearby.mockRejectedValue("Unexpected OneMap failure");

    await discoverNearby(baseRequest);

    expect(consoleError).toHaveBeenCalledWith(
      "OneMap provider failed:",
      "Unknown OneMap error",
    );
  });
});
