import type { FoodCategory, Coordinates } from "../types";

import type {
  ProviderSearchInput,
  RestaurantProvider,
} from "./provider.interface";

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
}

export interface OsmResponse {
  elements: OsmElement[];
}

const OVERPASS_URL =
  process.env.OVERPASS_URL?.trim() || "https://overpass-api.de/api/interpreter";

const MAX_ATTEMPTS = 2;
const REQUEST_TIMEOUT_MS = 30_000;

const OSM_AMENITY_TAGS: Partial<Record<FoodCategory, string>> = {
  restaurant: "restaurant",
  cafe: "cafe",
  fast_food: "fast_food",
  food_court: "food_court",
};

function buildOverpassQuery(
  location: Coordinates,
  radius: number,
  categories: FoodCategory[],
): string {
  const amenities = [
    ...new Set(
      categories
        .map((category) => OSM_AMENITY_TAGS[category])
        .filter((value): value is string => Boolean(value)),
    ),
  ];

  if (amenities.length === 0) {
    return "";
  }

  const amenityFilter = amenities.join("|");

  return `
    [out:json][timeout:25];
    (
      nwr(
        around:${radius},
        ${location.latitude},
        ${location.longitude}
      )["amenity"~"^(${amenityFilter})$"];
    );
    out center tags;
  `;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return [429, 502, 503, 504].includes(status);
}

function isValidOsmResponse(data: unknown): data is OsmResponse {
  if (
    typeof data !== "object" ||
    data === null ||
    !("elements" in data) ||
    !Array.isArray(data.elements)
  ) {
    return false;
  }

  return data.elements.every(
    (element: unknown) =>
      typeof element === "object" &&
      element !== null &&
      "id" in element &&
      typeof element.id === "number" &&
      "type" in element &&
      ["node", "way", "relation"].includes(String(element.type)),
  );
}

export class OsmProvider implements RestaurantProvider<OsmElement> {
  readonly name = "osm" as const;

  async searchNearby(input: ProviderSearchInput): Promise<OsmElement[]> {
    const query = buildOverpassQuery(
      input.location,
      input.radius,
      input.categories,
    );

    if (!query) {
      return [];
    }

    let lastError = "Unknown OSM provider error.";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const response = await fetch(OVERPASS_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            "User-Agent": "WhatToEat/0.1.0 (contact: altimate885v5@gmail.com)",
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!response.ok) {
          const responseBody = await response.text();

          lastError =
            `OSM provider returned HTTP ${response.status}: ` +
            responseBody.slice(0, 1000);

          if (!isRetryableStatus(response.status)) {
            throw new Error(lastError);
          }

          if (attempt < MAX_ATTEMPTS) {
            console.warn(
              `OSM request failed with HTTP ${response.status}. Retrying...`,
            );
            await sleep(1000 + Math.random() * 500);
            continue;
          }

          throw new Error(lastError);
        }

        const responseText = await response.text();

        let data: unknown;

        try {
          data = JSON.parse(responseText);
        } catch {
          lastError =
            `OSM provider returned invalid JSON. ` +
            `Content-Type: ${
              response.headers.get("content-type") ?? "unknown"
            }. Response: ${responseText.slice(0, 1000)}`;

          if (attempt < MAX_ATTEMPTS) {
            console.warn("OSM returned invalid JSON. Retrying...");
            await sleep(1000 + Math.random() * 500);
            continue;
          }

          throw new Error(lastError);
        }

        if (!isValidOsmResponse(data)) {
          throw new Error(
            "OSM provider returned an invalid response structure.",
          );
        }

        return data.elements;
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith("OSM provider returned HTTP")
        ) {
          throw error;
        }

        if (
          error instanceof Error &&
          error.message.startsWith("OSM provider returned an invalid")
        ) {
          throw error;
        }

        lastError =
          error instanceof Error && error.name === "TimeoutError"
            ? "OSM provider request timed out."
            : "Unable to reach the OSM provider.";

        if (attempt < MAX_ATTEMPTS) {
          console.warn(`${lastError} Retrying OSM request...`);
          await sleep(1000 + Math.random() * 500);
          continue;
        }

        throw new Error(lastError);
      }
    }

    throw new Error(lastError);
  }
}
