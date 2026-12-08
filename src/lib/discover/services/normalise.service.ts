import type { FoodCategory, NormalizedRestaurant } from "../types";

import type { OsmElement } from "../providers/osm.provider";
import type { OneMapRecord } from "../providers/onemap.provider";

const OSM_CATEGORY_MAP: Record<string, FoodCategory> = {
  restaurant: "restaurant",
  cafe: "cafe",
  fast_food: "fast_food",
  food_court: "food_court",
};

function parseOsmCoordinates(element: OsmElement) {
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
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

export function normalizeOsmElement(
  element: OsmElement,
): NormalizedRestaurant | null {
  const tags = element.tags;

  if (!tags?.name || !tags.amenity) {
    return null;
  }

  const category = OSM_CATEGORY_MAP[tags.amenity];

  if (!category) {
    return null;
  }

  const location = parseOsmCoordinates(element);

  if (!location) {
    return null;
  }

  return {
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
  };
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

export function normalizeOneMapRecord(
  record: OneMapRecord,
): NormalizedRestaurant | null {
  // Only include currently existing hawker centres.
  if (record.STATUS !== "Existing") {
    return null;
  }

  const name = record.NAME;
  const location = parseOneMapCoordinates(record.LatLng);

  if (typeof name !== "string" || !name.trim() || !location) {
    return null;
  }

  const address =
    typeof record.ADDRESS_MYENV === "string" && record.ADDRESS_MYENV.trim()
      ? record.ADDRESS_MYENV.trim()
      : null;

  return {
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
  };
}
