import { describe, it, expect } from "vitest";

import { filterAndSortRestaurants } from "../services/filter.service";

import type { FoodCategory, NormalizedRestaurant } from "../types";
import type { RestaurantWithDistance } from "../services/distance.service";

function createRestaurant(
  name: string,
  category: FoodCategory,
  distanceMeters: number,
): RestaurantWithDistance {
  const restaurant: NormalizedRestaurant = {
    name,
    category,
    location: {
      latitude: 1.3,
      longitude: 103.8,
    },
    cuisine: [],
    address: null,
    openingHours: null,
    website: null,
    sources: [{ provider: "osm", id: `node/${name}` }],
  };

  return {
    ...restaurant,
    distanceMeters,
  };
}

describe("filterAndSortRestaurants", () => {
  const restaurants = [
    createRestaurant("Restaurant A", "restaurant", 100),
    createRestaurant("Cafe A", "cafe", 200),
    createRestaurant("Fast Food A", "fast_food", 300),
    createRestaurant("Restaurant B", "restaurant", 400),
    createRestaurant("Hawker A", "hawker_centre", 500),
    createRestaurant("Cafe B", "cafe", 600),
  ];

  it("returns an empty array for empty input", () => {
    expect(filterAndSortRestaurants([], { radius: 1_000 })).toEqual([]);
  });

  it("filters restaurants outside the requested radius", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 350,
    });

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Restaurant A",
      "Cafe A",
      "Fast Food A",
    ]);
  });

  it("includes restaurants exactly on the radius boundary", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 400,
    });

    expect(result.map((restaurant) => restaurant.name)).toContain(
      "Restaurant B",
    );
  });

  it("filters by selected categories", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      categories: ["cafe", "hawker_centre"],
    });

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Cafe A",
      "Hawker A",
      "Cafe B",
    ]);
  });

  it("returns all categories when categories are omitted", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
    });

    expect(result).toHaveLength(6);
  });

  it("returns all categories when an empty category list is provided", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      categories: [],
    });

    expect(result).toHaveLength(6);
  });

  it("sorts results by nearest distance first", () => {
    const unsorted = [
      createRestaurant("Far", "restaurant", 900),
      createRestaurant("Near", "cafe", 100),
      createRestaurant("Middle", "fast_food", 500),
    ];

    const result = filterAndSortRestaurants(unsorted, {
      radius: 1_000,
    });

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Near",
      "Middle",
      "Far",
    ]);
  });

  it("returns no results when the radius is zero and no restaurant is at the origin", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 0,
    });

    expect(result).toEqual([]);
  });

  it("returns no results when the limit is zero", () => {
    expect(
      filterAndSortRestaurants(restaurants, {
        radius: 1_000,
        limit: 0,
      }),
    ).toEqual([]);
  });

  it("returns no results when the limit is negative", () => {
    expect(
      filterAndSortRestaurants(restaurants, {
        radius: 1_000,
        limit: -1,
      }),
    ).toEqual([]);
  });

  it("respects the result limit", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      limit: 3,
    });

    expect(result).toHaveLength(3);
  });

  it("includes representation from available categories when limiting results", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      limit: 4,
    });

    const categories = new Set(result.map((restaurant) => restaurant.category));

    expect(categories.size).toBe(4);
  });

  it("does not modify the original array", () => {
    const original = [...restaurants];

    filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      limit: 3,
    });

    expect(restaurants).toEqual(original);
  });

  // Additional tests for category-diversity selection.

  it("distributes remaining slots using square-root weighting", () => {
    const options = [
      createRestaurant("Restaurant A", "restaurant", 100),
      createRestaurant("Restaurant B", "restaurant", 400),
      createRestaurant("Restaurant C", "restaurant", 700),
      createRestaurant("Restaurant D", "restaurant", 1_000),
      createRestaurant("Cafe A", "cafe", 200),
      createRestaurant("Cafe B", "cafe", 500),
      createRestaurant("Fast Food A", "fast_food", 300),
    ];

    const result = filterAndSortRestaurants(options, {
      radius: 2_000,
      limit: 5,
    });

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Restaurant A",
      "Cafe A",
      "Fast Food A",
      "Restaurant B",
      "Cafe B",
    ]);
  });

  it("prefers the closer restaurant when category scores are tied", () => {
    const options = [
      createRestaurant("Restaurant A", "restaurant", 100),
      createRestaurant("Restaurant B", "restaurant", 500),
      createRestaurant("Cafe A", "cafe", 200),
      createRestaurant("Cafe B", "cafe", 300),
    ];

    const result = filterAndSortRestaurants(options, {
      radius: 1_000,
      limit: 3,
    });

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Restaurant A",
      "Cafe A",
      "Cafe B",
    ]);
  });

  it("does not exceed the limit when there are more categories than available slots", () => {
    const result = filterAndSortRestaurants(restaurants, {
      radius: 1_000,
      limit: 2,
    });

    expect(result).toHaveLength(2);
    expect(result.map((restaurant) => restaurant.name)).toEqual([
      "Restaurant A",
      "Cafe A",
    ]);
  });
});
