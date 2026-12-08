import type { FoodCategory, NormalizedRestaurant } from "../types";

import type { OsmElement } from "../providers/osm.provider";
import type { OneMapRecord } from "../providers/onemap.provider";

const OSM_CATEGORY_MAP: Record<string, FoodCategory> = {
  restaurant: "restaurant",
  cafe: "cafe",
  fast_food: "fast_food",
  food_court: "food_court",
};

const ELIGIBLE_ONEMAP_STATUSES = new Set([
  "Existing",
  "Existing (new)",
  "Existing (replacement)",
  "Interim Centre",
]);

export type OsmRejectionReason =
  | "missing_name"
  | "missing_amenity"
  | "unsupported_category"
  | "invalid_coordinates";

export interface OsmNormalizationResult {
  restaurant: NormalizedRestaurant | null;
  rejectionReason: OsmRejectionReason | null;
}

export type OneMapRejectionReason =
  | "invalid_status"
  | "missing_name"
  | "invalid_coordinates";

export interface OneMapNormalizationResult {
  restaurant: NormalizedRestaurant | null;
  rejectionReason: OneMapRejectionReason | null;
}

function parseOsmCoordinates(element: OsmElement) {
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

function getOsmAddress(tags: Record<string, string>): string | null {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:unit"],
    tags["addr:postcode"],
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : null;
}

function parseOsmCuisine(tags: Record<string, string>): string[] {
  return tags.cuisine
    ? tags.cuisine
        .split(";")
        .map((value) => value.trim())
        .filter(Boolean)
    : [];
}

export function normalizeOsmElementWithDiagnostics(
  element: OsmElement,
): OsmNormalizationResult {
  const tags = element.tags;

  if (typeof tags?.name !== "string" || !tags.name.trim()) {
    return {
      restaurant: null,
      rejectionReason: "missing_name",
    };
  }

  if (typeof tags.amenity !== "string" || !tags.amenity.trim()) {
    return {
      restaurant: null,
      rejectionReason: "missing_amenity",
    };
  }

  const category = OSM_CATEGORY_MAP[tags.amenity];

  if (!category) {
    return {
      restaurant: null,
      rejectionReason: "unsupported_category",
    };
  }

  const location = parseOsmCoordinates(element);

  if (!location) {
    return {
      restaurant: null,
      rejectionReason: "invalid_coordinates",
    };
  }

  return {
    restaurant: {
      name: tags.name.trim(),
      category,
      location,
      cuisine: parseOsmCuisine(tags),
      address: getOsmAddress(tags),
      openingHours: tags.opening_hours ?? null,
      website: tags.website ?? tags["contact:website"] ?? null,
      sources: [
        {
          provider: "osm",
          id: `${element.type}/${element.id}`,
        },
      ],
    },
    rejectionReason: null,
  };
}

export function normalizeOsmElement(
  element: OsmElement,
): NormalizedRestaurant | null {
  return normalizeOsmElementWithDiagnostics(element).restaurant;
}

function parseOneMapCoordinates(
  value: unknown,
): { latitude: number; longitude: number } | null {
  if (typeof value !== "string") {
    return null;
  }

  const parts = value.split(",");

  if (parts.length !== 2) {
    return null;
  }

  const latitude = Number(parts[0].trim());
  const longitude = Number(parts[1].trim());

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

export function normalizeOneMapRecordWithDiagnostics(
  record: OneMapRecord,
): OneMapNormalizationResult {
  if (
    typeof record.STATUS !== "string" ||
    !ELIGIBLE_ONEMAP_STATUSES.has(record.STATUS)
  ) {
    return {
      restaurant: null,
      rejectionReason: "invalid_status",
    };
  }

  const name = record.NAME;

  if (typeof name !== "string" || !name.trim()) {
    return {
      restaurant: null,
      rejectionReason: "missing_name",
    };
  }

  const location = parseOneMapCoordinates(record.LatLng);

  if (!location) {
    return {
      restaurant: null,
      rejectionReason: "invalid_coordinates",
    };
  }

  const address =
    typeof record.ADDRESS_MYENV === "string" && record.ADDRESS_MYENV.trim()
      ? record.ADDRESS_MYENV.trim()
      : null;

  return {
    restaurant: {
      name: name.trim(),
      category: "hawker_centre",
      location,
      cuisine: [],
      address,
      openingHours: null,
      website: null,
      sources: [
        {
          provider: "onemap",
          id: name.trim(),
        },
      ],
    },
    rejectionReason: null,
  };
}

export function normalizeOneMapRecord(
  record: OneMapRecord,
): NormalizedRestaurant | null {
  return normalizeOneMapRecordWithDiagnostics(record).restaurant;
}
