import { describe, it, expect } from "vitest";

import {
  calculateDistanceMeters,
  addRestaurantDistances,
} from "../services/distance.service";

import type { Coordinates, NormalizedRestaurant } from "../types";

function createRestaurant(
  overrides: Partial<NormalizedRestaurant> = {},
): NormalizedRestaurant {
  return {
    name: "Test Restaurant",
    category: "restaurant",
    location: {
      latitude: 1.3001,
      longitude: 103.8001,
    },
    cuisine: ["chinese"],
    address: null,
    openingHours: null,
    website: null,
    sources: [{ provider: "osm", id: "node/123" }],
    ...overrides,
  };
}

describe("calculateDistanceMeters", () => {
  it("returns zero for identical coordinates", () => {
    const coordinates: Coordinates = {
      latitude: 1.3,
      longitude: 103.8,
    };

    expect(calculateDistanceMeters(coordinates, coordinates)).toBe(0);
  });

  it("calculates the distance between two nearby coordinates", () => {
    const origin: Coordinates = {
      latitude: 1.3,
      longitude: 103.8,
    };

    const destination: Coordinates = {
      latitude: 1.31,
      longitude: 103.8,
    };

    const distance = calculateDistanceMeters(origin, destination);

    // A 0.01 degree latitude difference is approximately 1.1 km.
    expect(distance).toBeGreaterThan(1_100);
    expect(distance).toBeLessThan(1_120);
  });

  it("returns the same distance regardless of direction", () => {
    const first: Coordinates = {
      latitude: 1.3,
      longitude: 103.8,
    };

    const second: Coordinates = {
      latitude: 1.31,
      longitude: 103.81,
    };

    expect(calculateDistanceMeters(first, second)).toBeCloseTo(
      calculateDistanceMeters(second, first),
      8,
    );
  });

  it("calculates distances across the equator", () => {
    const origin: Coordinates = {
      latitude: 0,
      longitude: 0,
    };

    const destination: Coordinates = {
      latitude: 1,
      longitude: 0,
    };

    const distance = calculateDistanceMeters(origin, destination);

    expect(distance).toBeGreaterThan(111_000);
    expect(distance).toBeLessThan(112_000);
  });

  it("handles coordinates close to the international date line", () => {
    const origin: Coordinates = {
      latitude: 0,
      longitude: 179.9,
    };

    const destination: Coordinates = {
      latitude: 0,
      longitude: -179.9,
    };

    const distance = calculateDistanceMeters(origin, destination);

    expect(distance).toBeGreaterThan(22_000);
    expect(distance).toBeLessThan(23_000);
  });
});

describe("addRestaurantDistances", () => {
  const origin: Coordinates = {
    latitude: 1.3,
    longitude: 103.8,
  };

  it("adds a calculated distance to each restaurant", () => {
    const restaurants = [
      createRestaurant({
        location: {
          latitude: 1.31,
          longitude: 103.8,
        },
      }),
    ];

    const result = addRestaurantDistances(restaurants, origin);

    expect(result).toHaveLength(1);
    expect(result[0].distanceMeters).toBeGreaterThan(1_100);
    expect(result[0].distanceMeters).toBeLessThan(1_120);
  });

  it("rounds distances to the nearest metre", () => {
    const restaurants = [
      createRestaurant({
        location: origin,
      }),
    ];

    const result = addRestaurantDistances(restaurants, origin);

    expect(result[0].distanceMeters).toBe(0);
    expect(Number.isInteger(result[0].distanceMeters)).toBe(true);
  });

  it("preserves all existing restaurant properties", () => {
    const restaurant = createRestaurant();

    const result = addRestaurantDistances([restaurant], origin);

    expect(result[0]).toMatchObject(restaurant);
    expect(result[0]).toHaveProperty("distanceMeters");
  });

  it("returns an empty array for empty input", () => {
    expect(addRestaurantDistances([], origin)).toEqual([]);
  });

  it("does not modify the original restaurant objects", () => {
    const restaurant = createRestaurant();
    const original = structuredClone(restaurant);

    addRestaurantDistances([restaurant], origin);

    expect(restaurant).toEqual(original);
  });
});
