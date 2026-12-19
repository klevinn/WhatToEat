
import {
  FOOD_CATEGORIES,
  type FoodCategory,
  type NormalizedRestaurant,
  type Restaurant,
  type ProviderStatus,
} from "../types";

import type { DiscoverRequest } from "../schemas/discover.schema";

import { OsmProvider } from "../providers/osm.provider";
import { OneMapProvider } from "../providers/onemap.provider";

import {
  normalizeOsmElement,
  normalizeOneMapRecord,
} from "./normalise.service";

import { removeDuplicateRestaurants } from "./remove-duplicate.service";
import { addRestaurantDistances } from "./distance.service";
import { filterAndSortRestaurants } from "./filter.service";

const osmProvider = new OsmProvider();
const oneMapProvider = new OneMapProvider();

const RESULT_LIMIT = 50;

export class DiscoverProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiscoverProviderError";
  }
}

function generateRestaurantId(
  restaurant: NormalizedRestaurant,
): string {
  const name = restaurant.name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return [
    restaurant.category,
    name,
    restaurant.location.latitude.toFixed(6),
    restaurant.location.longitude.toFixed(6),
  ].join(":");
}

function buildRestaurantResponse(
  restaurants: ReturnType<typeof addRestaurantDistances>,
): Restaurant[] {
  return restaurants.map((restaurant) => ({
    id: generateRestaurantId(restaurant),
    name: restaurant.name,
    category: restaurant.category,
    location: restaurant.location,
    distanceMeters: restaurant.distanceMeters,
    cuisine: restaurant.cuisine,
    address: restaurant.address,
    openingHours: restaurant.openingHours,
    website: restaurant.website,
    sources: restaurant.sources,
  }));
}

export async function discoverNearby(
  request: DiscoverRequest,
) {
  const categories: FoodCategory[] =
    request.filters?.categories ?? [...FOOD_CATEGORIES];

  const searchInput = {
    location: request.location,
    radius: request.radius,
    categories,
  };

  const shouldRunOsm = categories.some(
    (category) => category !== "hawker_centre",
  );

  const shouldRunOneMap =
    categories.includes("hawker_centre");

  const [osmResult, oneMapResult] = await Promise.allSettled([
    shouldRunOsm
      ? osmProvider.searchNearby(searchInput)
      : Promise.resolve(null),

    shouldRunOneMap
      ? oneMapProvider.searchNearby(searchInput)
      : Promise.resolve(null),
  ]);

  const providerStatuses: Record<
    "osm" | "onemap",
    ProviderStatus
  > = {
    osm: !shouldRunOsm
      ? "skipped"
      : osmResult.status === "fulfilled"
        ? "success"
        : "unavailable",

    onemap: !shouldRunOneMap
      ? "skipped"
      : oneMapResult.status === "fulfilled"
        ? "success"
        : "unavailable",
  };

  if (osmResult.status === "rejected") {
    const error =
      osmResult.reason instanceof Error
        ? osmResult.reason.message
        : "Unknown OSM error";

    console.error("OSM provider failed:", error);
  }

  if (oneMapResult.status === "rejected") {
    const error =
      oneMapResult.reason instanceof Error
        ? oneMapResult.reason.message
        : "Unknown OneMap error";

    console.error("OneMap provider failed:", error);
  }

  if (
    providerStatuses.osm === "unavailable" &&
    providerStatuses.onemap === "unavailable"
  ) {
    throw new DiscoverProviderError(
      "All food discovery providers are currently unavailable.",
    );
  }

  const osmRawRecords =
    osmResult.status === "fulfilled"
      ? (osmResult.value ?? [])
      : [];

  const oneMapRawRecords =
    oneMapResult.status === "fulfilled"
      ? (oneMapResult.value ?? [])
      : [];

  const osmNormalized = osmRawRecords
    .map(normalizeOsmElement)
    .filter(
      (restaurant): restaurant is NormalizedRestaurant =>
        restaurant !== null,
    );

  const oneMapNormalized = oneMapRawRecords
    .map(normalizeOneMapRecord)
    .filter(
      (restaurant): restaurant is NormalizedRestaurant =>
        restaurant !== null,
    );

  const normalizedRestaurants: NormalizedRestaurant[] = [
    ...osmNormalized,
    ...oneMapNormalized,
  ];

  const uniqueRestaurants =
    removeDuplicateRestaurants(normalizedRestaurants);

  const restaurantsWithDistances = addRestaurantDistances(
    uniqueRestaurants,
    request.location,
  );

  const filteredRestaurants = filterAndSortRestaurants(
    restaurantsWithDistances,
    {
      radius: request.radius,
      categories,
      limit: RESULT_LIMIT,
    },
  );

  const restaurants =
    buildRestaurantResponse(filteredRestaurants);

  return {
    search: {
      location: request.location,
      radius: request.radius,
      resultCount: restaurants.length,
    },
    restaurants,
    providers: providerStatuses,
  };
}
