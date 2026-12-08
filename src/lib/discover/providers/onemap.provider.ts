import type {
  ProviderSearchInput,
  RestaurantProvider,
} from "./provider.interface";
import { oneMapGet } from "./onemap-auth";

export type OneMapRecord = Record<string, unknown>;

interface OneMapThemeResponse {
  SrchResults: unknown[];
}

interface CachedDataset {
  records: OneMapRecord[];
  expiresAt: number;
}

const ONEMAP_THEME_URL =
  "https://www.onemap.gov.sg/api/public/themesvc/retrieveTheme";

const HAWKER_CENTRE_QUERY = "ssot_hawkercentres";
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000;

let cachedDataset: CachedDataset | null = null;
let pendingRequest: Promise<OneMapRecord[]> | null = null;

/**
 * Checks whether a value is a valid OneMap feature record.
 */
function isOneMapRecord(value: unknown): value is OneMapRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Removes the metadata header from SrchResults.
 *
 * OneMap returns metadata such as FeatCount and Theme_Name
 * before the actual feature records.
 */
function extractRecords(response: OneMapThemeResponse): OneMapRecord[] {
  if (!Array.isArray(response.SrchResults)) {
    throw new Error("OneMap returned an invalid SrchResults structure.");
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
    throw new Error("OneMap returned invalid hawker centre records.");
  }

  return results;
}

/**
 * Retrieves the complete hawker centre dataset from OneMap.
 */
async function fetchHawkerCentres(): Promise<OneMapRecord[]> {
  const url = new URL(ONEMAP_THEME_URL);

  url.searchParams.set("queryName", HAWKER_CENTRE_QUERY);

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
    throw new Error("OneMap provider returned an invalid response structure.");
  }

  const themeResponse: OneMapThemeResponse = {
    SrchResults: data.SrchResults,
  };

  return extractRecords(themeResponse);
}

/**
 * Returns cached hawker centre records when available.
 * Otherwise retrieves and caches the dataset.
 */
async function getHawkerCentres(): Promise<OneMapRecord[]> {
  const now = Date.now();

  if (cachedDataset && cachedDataset.expiresAt > now) {
    return cachedDataset.records;
  }

  // Share an existing request if another search is fetching the dataset.
  if (pendingRequest) {
    return pendingRequest;
  }

  pendingRequest = fetchHawkerCentres();

  try {
    const records = await pendingRequest;

    cachedDataset = {
      records,
      expiresAt: Date.now() + CACHE_DURATION_MS,
    };

    return records;
  } finally {
    pendingRequest = null;
  }
}

export class OneMapProvider implements RestaurantProvider<OneMapRecord> {
  readonly name = "onemap" as const;

  async searchNearby(_input: ProviderSearchInput): Promise<OneMapRecord[]> {
    return getHawkerCentres();
  }
}
