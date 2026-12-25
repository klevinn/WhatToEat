
import type {
  RestaurantProvider,
  ProviderSearchInput,
} from "./provider.interface";

import { oneMapGet } from "./onemap-auth";

export type OneMapRecord = Record<string, unknown>;

interface OneMapThemeResponse {
  SrchResults: unknown[];
}

interface CachedDataset {
  records: OneMapRecord[];
  expiresAt: number;
  staleUntil: number;
}

const ONEMAP_THEME_URL =
  "https://www.onemap.gov.sg/api/public/themesvc/retrieveTheme";

const HAWKER_CENTRE_QUERY = "ssot_hawkercentres";
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000;
const STALE_CACHE_DURATION_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

// Cache and deduplicate requests by geographic bounding box.
const cachedDatasets = new Map<string, CachedDataset>();
const pendingRequests = new Map<
  string,
  Promise<OneMapRecord[]>
>();

/**
 * Checks whether a value is a valid OneMap feature record.
 */
function isOneMapRecord(value: unknown): value is OneMapRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

/**
 * Removes the metadata header from SrchResults.
 */
function extractRecords(
  response: OneMapThemeResponse,
): OneMapRecord[] {
  if (!Array.isArray(response.SrchResults)) {
    throw new Error(
      "OneMap returned an invalid SrchResults structure.",
    );
  }

  const results = [...response.SrchResults];

  if (results.length > 0) {
    const first = results[0];

    if (
      isOneMapRecord(first) &&
      ("FeatCount" in first || "Theme_Name" in first)
    ) {
      results.shift();
    }
  }

  if (!results.every(isOneMapRecord)) {
    throw new Error(
      "OneMap returned invalid hawker centre records.",
    );
  }

  return results;
}

/**
 * Creates a bounding box that fully covers the requested
 * search radius.
 *
 * Coordinates are rounded outward to 2 decimal places.
 * This allows nearby searches to share cache entries
 * without shrinking the requested search area.
 */
function createSearchExtents(
  input: ProviderSearchInput,
): string {
  const { latitude, longitude } = input.location;

  const latitudeDelta = input.radius / 111_320;

  const longitudeScale = Math.max(
    Math.abs(Math.cos((latitude * Math.PI) / 180)),
    0.01,
  );

  const longitudeDelta =
    input.radius / (111_320 * longitudeScale);

  const minLatitude =
    Math.floor((latitude - latitudeDelta) * 100) / 100;

  const minLongitude =
    Math.floor((longitude - longitudeDelta) * 100) / 100;

  const maxLatitude =
    Math.ceil((latitude + latitudeDelta) * 100) / 100;

  const maxLongitude =
    Math.ceil((longitude + longitudeDelta) * 100) / 100;

  return [
    minLatitude.toFixed(2),
    minLongitude.toFixed(2),
    maxLatitude.toFixed(2),
    maxLongitude.toFixed(2),
  ].join(",");
}

/**
 * Retrieves hawker centres within the supplied bounding box.
 */
async function fetchHawkerCentres(
  extents: string,
): Promise<OneMapRecord[]> {
  const url = new URL(ONEMAP_THEME_URL);

  url.searchParams.set("queryName", HAWKER_CENTRE_QUERY);
  url.searchParams.set("extents", extents);

  const response = await oneMapGet(url.toString());

  if (!response.ok) {
    const responseBody = await response.text();

    throw new Error(
      `OneMap provider returned HTTP ${response.status}: ${
        responseBody.slice(0, 500) || response.statusText
      }`,
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new Error("OneMap provider returned invalid JSON.");
  }

  if (!isOneMapRecord(data) || !Array.isArray(data.SrchResults)) {
    throw new Error(
      "OneMap provider returned an invalid response structure.",
    );
  }

  const themeResponse: OneMapThemeResponse = {
    SrchResults: data.SrchResults,
  };

  return extractRecords(themeResponse);
}

/**
 * Stores a dataset in the cache.
 *
 * Oldest entries are removed when the cache reaches
 * its maximum size.
 */
function cacheDataset(
  extents: string,
  records: OneMapRecord[],
): void {
  cachedDatasets.delete(extents);

  cachedDatasets.set(extents, {
    records,
    expiresAt: Date.now() + CACHE_DURATION_MS,
    staleUntil: Date.now() + CACHE_DURATION_MS + STALE_CACHE_DURATION_MS,
  });

  while (cachedDatasets.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cachedDatasets.keys().next().value;

    if (oldestKey === undefined) {
      break;
    }

    cachedDatasets.delete(oldestKey);
  }
}

/**
 * Retrieves cached records or fetches them from OneMap.
 */
async function getHawkerCentres(
  extents: string,
): Promise<OneMapRecord[]> {
  const now = Date.now();
  const cached = cachedDatasets.get(extents);

  if (cached && cached.expiresAt > now) {
    // Refresh insertion order so recently used entries
    // remain in the cache longer.
    cachedDatasets.delete(extents);
    cachedDatasets.set(extents, cached);

    return cached.records;
  }

  const pending = pendingRequests.get(extents);

  if (pending) {
    return pending;
  }

  const request = fetchHawkerCentres(extents).catch((error: unknown) => {
    if (cached && cached.staleUntil > Date.now()) {
      cachedDatasets.delete(extents);
      cachedDatasets.set(extents, cached);
      return cached.records;
    }

    throw error;
  });

  pendingRequests.set(extents, request);

  try {
    const records = await request;

    cacheDataset(extents, records);

    return records;
  } finally {
    pendingRequests.delete(extents);
  }
}

export class OneMapProvider
  implements RestaurantProvider<OneMapRecord>
{
  readonly name = "onemap" as const;

  async searchNearby(
    input: ProviderSearchInput,
  ): Promise<OneMapRecord[]> {
    const extents = createSearchExtents(input);

    return getHawkerCentres(extents);
  }
}
