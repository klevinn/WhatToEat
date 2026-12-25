import { describe, expect, it } from "vitest";

import { discoverRequestSchema } from "../schemas/discover.schema";

describe("discoverRequestSchema", () => {
  it("accepts coordinates within Singapore", () => {
    const result = discoverRequestSchema.safeParse({
      location: { latitude: 1.3521, longitude: 103.8198 },
      radius: 1500,
      filters: { categories: ["restaurant", "hawker_centre"] },
    });

    expect(result.success).toBe(true);
  });

  it("rejects coordinates outside the supported Singapore area", () => {
    const result = discoverRequestSchema.safeParse({
      location: { latitude: 3.139, longitude: 101.6869 },
      radius: 1500,
    });

    expect(result.success).toBe(false);
  });

  it("rejects an empty category list", () => {
    const result = discoverRequestSchema.safeParse({
      location: { latitude: 1.3521, longitude: 103.8198 },
      radius: 1500,
      filters: { categories: [] },
    });

    expect(result.success).toBe(false);
  });

  it("rejects more categories than the application supports", () => {
    const result = discoverRequestSchema.safeParse({
      location: { latitude: 1.3521, longitude: 103.8198 },
      radius: 1500,
      filters: {
        categories: [
          "restaurant",
          "cafe",
          "fast_food",
          "food_court",
          "hawker_centre",
          "restaurant",
        ],
      },
    });

    expect(result.success).toBe(false);
  });
});
