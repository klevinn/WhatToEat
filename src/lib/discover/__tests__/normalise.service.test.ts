import { describe, it, expect } from "vitest";

import {
  normalizeOsmElement,
  normalizeOsmElementWithDiagnostics,
  normalizeOneMapRecord,
  normalizeOneMapRecordWithDiagnostics,
} from "../services/normalise.service";

import type { OsmElement } from "../providers/osm.provider";
import type { OneMapRecord } from "../providers/onemap.provider";

describe("normalizeOsmElement", () => {
  const validElement: OsmElement = {
    type: "node",
    id: 123,
    lat: 1.3001,
    lon: 103.8001,
    tags: {
      name: "Test Restaurant",
      amenity: "restaurant",
      cuisine: "chinese;noodles",
      "addr:housenumber": "10",
      "addr:street": "Test Street",
      "addr:unit": "#01-01",
      "addr:postcode": "123456",
      opening_hours: "Mo-Su 09:00-22:00",
      website: "https://example.com",
    },
  };

  it("normalizes a valid restaurant", () => {
    expect(normalizeOsmElement(validElement)).toEqual({
      name: "Test Restaurant",
      category: "restaurant",
      location: {
        latitude: 1.3001,
        longitude: 103.8001,
      },
      cuisine: ["chinese", "noodles"],
      address: "10, Test Street, #01-01, 123456",
      openingHours: "Mo-Su 09:00-22:00",
      website: "https://example.com",
      sources: [
        {
          provider: "osm",
          id: "node/123",
        },
      ],
    });
  });

  it("trims restaurant names", () => {
    const element = {
      ...validElement,
      tags: {
        ...validElement.tags!,
        name: "  Test Restaurant  ",
      },
    };

    expect(normalizeOsmElement(element)?.name).toBe("Test Restaurant");
  });

  it("supports all eligible OSM food categories", () => {
    const categories = [
      "restaurant",
      "cafe",
      "fast_food",
      "food_court",
    ] as const;

    for (const category of categories) {
      const element = {
        ...validElement,
        tags: {
          ...validElement.tags!,
          amenity: category,
        },
      };

      expect(normalizeOsmElement(element)?.category).toBe(category);
    }
  });

  it("supports way elements using centre coordinates", () => {
    const element: OsmElement = {
      type: "way",
      id: 456,
      center: {
        lat: 1.31,
        lon: 103.81,
      },
      tags: {
        name: "Test Cafe",
        amenity: "cafe",
      },
    };

    expect(normalizeOsmElement(element)?.location).toEqual({
      latitude: 1.31,
      longitude: 103.81,
    });
  });

  it("uses contact:website when website is unavailable", () => {
    const tags = { ...validElement.tags! };

    delete tags.website;

    tags["contact:website"] = "https://contact.example.com";

    const element: OsmElement = {
      ...validElement,
      tags,
    };

    expect(normalizeOsmElement(element)?.website).toBe(
      "https://contact.example.com",
    );
  });

  it("returns null when the name is missing", () => {
    const element = {
      ...validElement,
      tags: {
        ...validElement.tags!,
        name: "",
      },
    };

    expect(normalizeOsmElement(element)).toBeNull();
  });

  it("returns null when the amenity is missing", () => {
    const element = {
      ...validElement,
      tags: {
        name: "Test Restaurant",
      },
    };

    expect(normalizeOsmElement(element)).toBeNull();
  });

  it("returns null for unsupported categories", () => {
    const element = {
      ...validElement,
      tags: {
        ...validElement.tags!,
        amenity: "bar",
      },
    };

    expect(normalizeOsmElement(element)).toBeNull();
  });

  it("returns null for invalid coordinates", () => {
    const element: OsmElement = {
      ...validElement,
      lat: 95,
    };

    expect(normalizeOsmElement(element)).toBeNull();
  });

  it("returns null when coordinates are missing", () => {
    const element: OsmElement = {
      type: "node",
      id: 789,
      tags: {
        name: "Test Restaurant",
        amenity: "restaurant",
      },
    };

    expect(normalizeOsmElement(element)).toBeNull();
  });
});

describe("normalizeOsmElementWithDiagnostics", () => {
  const baseElement: OsmElement = {
    type: "node",
    id: 100,
    lat: 1.3,
    lon: 103.8,
    tags: {
      name: "Test Restaurant",
      amenity: "restaurant",
    },
  };

  it("identifies a missing name", () => {
    const element = {
      ...baseElement,
      tags: {
        ...baseElement.tags!,
        name: " ",
      },
    };

    expect(normalizeOsmElementWithDiagnostics(element).rejectionReason).toBe(
      "missing_name",
    );
  });

  it("identifies a missing amenity", () => {
    const element = {
      ...baseElement,
      tags: {
        name: "Test Restaurant",
      },
    };

    expect(normalizeOsmElementWithDiagnostics(element).rejectionReason).toBe(
      "missing_amenity",
    );
  });

  it("identifies an unsupported category", () => {
    const element = {
      ...baseElement,
      tags: {
        ...baseElement.tags!,
        amenity: "bar",
      },
    };

    expect(normalizeOsmElementWithDiagnostics(element).rejectionReason).toBe(
      "unsupported_category",
    );
  });

  it("identifies invalid coordinates", () => {
    const element: OsmElement = {
      ...baseElement,
      lon: 200,
    };

    expect(normalizeOsmElementWithDiagnostics(element).rejectionReason).toBe(
      "invalid_coordinates",
    );
  });

  it("returns no rejection reason for valid records", () => {
    const result = normalizeOsmElementWithDiagnostics(baseElement);

    expect(result.rejectionReason).toBeNull();
    expect(result.restaurant).not.toBeNull();
  });
});

describe("normalizeOneMapRecord", () => {
  const validRecord: OneMapRecord = {
    STATUS: "Existing",
    NAME: "Test Hawker Centre",
    LatLng: "1.3001, 103.8001",
    ADDRESS_MYENV: "10 Test Street",
  };

  it("normalizes a valid hawker centre", () => {
    expect(normalizeOneMapRecord(validRecord)).toEqual({
      name: "Test Hawker Centre",
      category: "hawker_centre",
      location: {
        latitude: 1.3001,
        longitude: 103.8001,
      },
      cuisine: [],
      address: "10 Test Street",
      openingHours: null,
      website: null,
      sources: [
        {
          provider: "onemap",
          id: "Test Hawker Centre",
        },
      ],
    });
  });

  it.each([
    "Existing",
    "Existing (new)",
    "Existing (replacement)",
    "Interim Centre",
  ])("accepts eligible status: %s", (status) => {
    const record = {
      ...validRecord,
      STATUS: status,
    };

    expect(normalizeOneMapRecord(record)).not.toBeNull();
  });

  it("trims the name and address", () => {
    const record = {
      ...validRecord,
      NAME: "  Test Hawker Centre  ",
      ADDRESS_MYENV: "  10 Test Street  ",
    };

    const result = normalizeOneMapRecord(record);

    expect(result?.name).toBe("Test Hawker Centre");
    expect(result?.address).toBe("10 Test Street");
  });

  it("uses null when the address is missing", () => {
    const record = {
      ...validRecord,
      ADDRESS_MYENV: "",
    };

    expect(normalizeOneMapRecord(record)?.address).toBeNull();
  });

  it("returns null for invalid status", () => {
    const record = {
      ...validRecord,
      STATUS: "Closed",
    };

    expect(normalizeOneMapRecord(record)).toBeNull();
  });

  it("returns null when the name is missing", () => {
    const record = {
      ...validRecord,
      NAME: "",
    };

    expect(normalizeOneMapRecord(record)).toBeNull();
  });

  it("returns null for invalid coordinates", () => {
    const record = {
      ...validRecord,
      LatLng: "95, 103.8",
    };

    expect(normalizeOneMapRecord(record)).toBeNull();
  });

  it("returns null when coordinates are malformed", () => {
    const record = {
      ...validRecord,
      LatLng: "1.3",
    };

    expect(normalizeOneMapRecord(record)).toBeNull();
  });

  it("returns null when coordinates are not strings", () => {
    const record = {
      ...validRecord,
      LatLng: 1.3,
    };

    expect(normalizeOneMapRecord(record)).toBeNull();
  });
});

describe("normalizeOneMapRecordWithDiagnostics", () => {
  const baseRecord: OneMapRecord = {
    STATUS: "Existing",
    NAME: "Test Hawker Centre",
    LatLng: "1.3, 103.8",
  };

  it("identifies an invalid status", () => {
    const record = {
      ...baseRecord,
      STATUS: "Closed",
    };

    expect(normalizeOneMapRecordWithDiagnostics(record).rejectionReason).toBe(
      "invalid_status",
    );
  });

  it("identifies a missing name", () => {
    const record = {
      ...baseRecord,
      NAME: " ",
    };

    expect(normalizeOneMapRecordWithDiagnostics(record).rejectionReason).toBe(
      "missing_name",
    );
  });

  it("identifies invalid coordinates", () => {
    const record = {
      ...baseRecord,
      LatLng: "invalid",
    };

    expect(normalizeOneMapRecordWithDiagnostics(record).rejectionReason).toBe(
      "invalid_coordinates",
    );
  });

  it("returns no rejection reason for valid records", () => {
    const result = normalizeOneMapRecordWithDiagnostics(baseRecord);

    expect(result.rejectionReason).toBeNull();
    expect(result.restaurant).not.toBeNull();
  });
});
