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
  process.env.OVERPASS_URL?.trim() ||
  "https://maps.vk.com/osm/tools/overpass/api/interpreter";

const MAX_ATTEMPTS = 2;
const REQUEST_TIMEOUT_MS = 30_000;

const CACHE_TTL_MS = 15 * 60 * 1000;
const STALE_CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const OSM_AMENITY_TAGS: Partial<Record<FoodCategory, string>> = {
  restaurant: "restaurant",
  cafe: "cafe",
  fast_food: "fast_food",
  food_court: "food_court",
};

interface OsmCacheEntry {
  elements: OsmElement[];
  expiresAt: number;
  staleUntil: number;
}

// Module-level cache shared by OsmProvider instances in this process.
const responseCache = new Map<string, OsmCacheEntry>();

// Prevents simultaneous identical searches from creating multiple requests.
const pendingRequests = new Map<string, Promise<OsmElement[]>>();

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

function createCacheKey(input: ProviderSearchInput): string {
  const latitude = input.location.latitude.toFixed(5);
  const longitude = input.location.longitude.toFixed(5);

  const categories = [...new Set(input.categories)].sort().join(",");

  return [latitude, longitude, input.radius, categories].join(":");
}

function getCachedEntry(key: string): OsmCacheEntry | undefined {
  const entry = responseCache.get(key);

  if (!entry) {
    return undefined;
  }

  // Remove entries that have exceeded their stale fallback period.
  if (entry.staleUntil <= Date.now()) {
    responseCache.delete(key);
    return undefined;
  }

  return entry;
}

function refreshCacheEntry(key: string, entry: OsmCacheEntry): void {
  // Refresh insertion order so recently used entries are retained.
  responseCache.delete(key);
  responseCache.set(key, entry);
}

function setCacheEntry(key: string, elements: OsmElement[]): void {
  const now = Date.now();

  const entry: OsmCacheEntry = {
    elements,
    expiresAt: now + CACHE_TTL_MS,
    staleUntil: now + CACHE_TTL_MS + STALE_CACHE_TTL_MS,
  };

  // Replace an existing entry.
  responseCache.delete(key);
  responseCache.set(key, entry);

  // Remove expired entries.
  for (const [cacheKey, cachedEntry] of responseCache.entries()) {
    if (cachedEntry.staleUntil <= now) {
      responseCache.delete(cacheKey);
    }
  }

  // Enforce the maximum cache size using oldest-entry eviction.
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;

    if (oldestKey === undefined) {
      break;
    }

    responseCache.delete(oldestKey);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  // Do not retry 504: the upstream server has already timed out.
  return [429, 502, 503].includes(status);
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

    const cacheKey = createCacheKey(input);
    const cachedEntry = getCachedEntry(cacheKey);
    const now = Date.now();

    // Return fresh cached results without contacting Overpass.
    if (cachedEntry && cachedEntry.expiresAt > now) {
      refreshCacheEntry(cacheKey, cachedEntry);
      return cachedEntry.elements;
    }

    // Share an existing request for the same search.
    const pendingRequest = pendingRequests.get(cacheKey);

    if (pendingRequest) {
      return pendingRequest;
    }

    const request = this.fetchNearby(query)
      .then((elements) => {
        // Only successful responses are cached.
        setCacheEntry(cacheKey, elements);
        return elements;
      })
      .catch((error: unknown) => {
        // Use stale data if a refresh fails and the fallback is still valid.
        if (cachedEntry && cachedEntry.staleUntil > Date.now()) {
          refreshCacheEntry(cacheKey, cachedEntry);

          console.warn("OSM refresh failed. Using previously cached results.");

          return cachedEntry.elements;
        }

        throw error;
      })
      .finally(() => {
        pendingRequests.delete(cacheKey);
      });

    pendingRequests.set(cacheKey, request);

    return request;
  }

  private async fetchNearby(query: string): Promise<OsmElement[]> {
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
              `OSM request failed with HTTP ${response.status}. Retrying once...`,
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
            console.warn("OSM returned invalid JSON. Retrying once...");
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
          (error.message.startsWith("OSM provider returned an invalid") ||
            error.message.startsWith("OSM provider returned invalid JSON"))
        ) {
          throw error;
        }

        // A request timeout should not trigger another expensive query.
        if (error instanceof Error && error.name === "TimeoutError") {
          throw new Error("OSM provider request timed out.");
        }

        lastError = "Unable to reach the OSM provider.";

        if (attempt < MAX_ATTEMPTS) {
          console.warn("Unable to reach OSM provider. Retrying once...");
          await sleep(1000 + Math.random() * 500);
          continue;
        }

        throw new Error(lastError);
      }
    }

    throw new Error(lastError);
  }
}
