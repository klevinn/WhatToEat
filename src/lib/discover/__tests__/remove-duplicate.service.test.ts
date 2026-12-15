import { describe, it, expect } from "vitest";

import { removeDuplicateRestaurants } from "../services/remove-duplicate.service";

import type { NormalizedRestaurant } from "../types";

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
    sources: [
      {
        provider: "osm",
        id: "node/123",
      },
    ],
    ...overrides,
  };
}

describe("removeDuplicateRestaurants", () => {
  it("returns an empty array for empty input", () => {
    expect(removeDuplicateRestaurants([])).toEqual([]);
  });

  it("preserves a single restaurant", () => {
    const restaurant = createRestaurant();

    expect(removeDuplicateRestaurants([restaurant])).toEqual([restaurant]);
  });

  it("merges restaurants with identical names and nearby coordinates", () => {
    const first = createRestaurant();

    const second = createRestaurant({
      location: {
        latitude: 1.3002,
        longitude: 103.8001,
      },
      sources: [
        {
          provider: "onemap",
          id: "Test Restaurant",
        },
      ],
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result).toHaveLength(1);
    expect(result[0].sources).toHaveLength(2);
  });

  it("matches names regardless of case and punctuation", () => {
    const first = createRestaurant({
      name: "The Coffee House",
    });

    const second = createRestaurant({
      name: "THE COFFEE-HOUSE!",
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(1);
  });

  it("matches names with equivalent accented characters", () => {
    const first = createRestaurant({
      name: "Cafe Aroma",
    });

    const second = createRestaurant({
      name: "Café Aroma",
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(1);
  });

  it("merges hawker centres and food courts with matching names", () => {
    const first = createRestaurant({
      name: "Central Food Centre",
      category: "hawker_centre",
    });

    const second = createRestaurant({
      name: "Central Food Centre",
      category: "food_court",
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(1);
  });

  it("does not merge different categories that are incompatible", () => {
    const first = createRestaurant({
      name: "Test Restaurant",
      category: "restaurant",
    });

    const second = createRestaurant({
      name: "Test Restaurant",
      category: "cafe",
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(2);
  });

  it("does not merge identical names beyond the exact-match distance", () => {
    const first = createRestaurant();

    const second = createRestaurant({
      location: {
        latitude: 1.3001,
        longitude: 103.8008,
      },
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(2);
  });

  it("does not merge unrelated names at the same location", () => {
    const first = createRestaurant({
      name: "Chicken Rice House",
    });

    const second = createRestaurant({
      name: "Noodle Kitchen",
    });

    expect(removeDuplicateRestaurants([first, second])).toHaveLength(2);
  });

  it("preserves the original restaurant name when merging", () => {
    const first = createRestaurant({
      name: "The Coffee House",
    });

    const second = createRestaurant({
      name: "THE COFFEE HOUSE",
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result[0].name).toBe("The Coffee House");
  });

  it("combines cuisine values without duplicates", () => {
    const first = createRestaurant({
      cuisine: ["chinese", "noodles"],
    });

    const second = createRestaurant({
      cuisine: ["noodles", "seafood"],
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result[0].cuisine).toEqual(["chinese", "noodles", "seafood"]);
  });

  it("preserves existing metadata and fills missing values", () => {
    const first = createRestaurant({
      address: null,
      openingHours: null,
      website: null,
    });

    const second = createRestaurant({
      address: "10 Test Street",
      openingHours: "09:00-22:00",
      website: "https://example.com",
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result[0].address).toBe("10 Test Street");
    expect(result[0].openingHours).toBe("09:00-22:00");
    expect(result[0].website).toBe("https://example.com");
  });

  it("prefers existing metadata when both records have values", () => {
    const first = createRestaurant({
      address: "First Address",
      openingHours: "09:00-18:00",
      website: "https://first.example.com",
    });

    const second = createRestaurant({
      address: "Second Address",
      openingHours: "10:00-22:00",
      website: "https://second.example.com",
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result[0].address).toBe("First Address");
    expect(result[0].openingHours).toBe("09:00-18:00");
    expect(result[0].website).toBe("https://first.example.com");
  });

  it("preserves unique source references", () => {
    const first = createRestaurant({
      sources: [{ provider: "osm", id: "node/123" }],
    });

    const second = createRestaurant({
      sources: [
        { provider: "osm", id: "node/123" },
        { provider: "onemap", id: "Test Restaurant" },
      ],
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result[0].sources).toEqual([
      { provider: "osm", id: "node/123" },
      { provider: "onemap", id: "Test Restaurant" },
    ]);
  });

  it("does not modify the original restaurant records", () => {
    const first = createRestaurant();
    const second = createRestaurant({
      cuisine: ["noodles"],
      sources: [{ provider: "onemap", id: "Test Restaurant" }],
    });

    const originalFirst = structuredClone(first);
    const originalSecond = structuredClone(second);

    removeDuplicateRestaurants([first, second]);

    expect(first).toEqual(originalFirst);
    expect(second).toEqual(originalSecond);
  });

  it("does not merge restaurants with empty names", () => {
    const first = createRestaurant({
      name: "",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const second = createRestaurant({
      name: "Orchard Cafe",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result).toHaveLength(2);
  });

  it("does not merge restaurants whose names normalise to empty strings", () => {
    const first = createRestaurant({
      name: "!!!",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const second = createRestaurant({
      name: "Orchard Cafe",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result).toHaveLength(2);
  });

  it("does not fuzzy-match names shorter than two characters", () => {
    const first = createRestaurant({
      name: "A",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const second = createRestaurant({
      name: "B",
      category: "restaurant",
      location: { latitude: 1.3, longitude: 103.8 },
    });

    const result = removeDuplicateRestaurants([first, second]);

    expect(result).toHaveLength(2);
  });
});
