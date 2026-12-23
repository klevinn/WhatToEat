export const FOOD_CATEGORIES = [
  "restaurant",
  "cafe",
  "fast_food",
  "food_court",
  "hawker_centre",
] as const;

export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export type ProviderName = "osm" | "onemap";

export type ProviderStatus = "success" | "unavailable" | "skipped";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface RestaurantSource {
  provider: ProviderName;
  id: string;
}

export interface NormalizedRestaurant {
  name: string;
  category: FoodCategory;
  location: Coordinates;
  cuisine: string[];
  address: string | null;
  openingHours: string | null;
  website: string | null;
  sources: RestaurantSource[];
}

export interface Restaurant {
  id: string;
  name: string;
  category: FoodCategory;

  location: Coordinates;
  distanceMeters: number;

  cuisine: string[];
  address: string | null;
  openingHours: string | null;
  website: string | null;

  sources: RestaurantSource[];
}

export interface DiscoverSearch {
  location: Coordinates;
  radius: number;
  resultCount: number;
}

export interface DiscoverSuccessResponse {
  success: true;

  data: {
    search: DiscoverSearch;
    restaurants: Restaurant[];

    providers: Record<ProviderName, ProviderStatus>;
  };
}

export type DiscoverErrorCode =
  | "INVALID_REQUEST"
  | "INVALID_LOCATION"
  | "INVALID_RADIUS"
  | "RATE_LIMITED"
  | "RATE_LIMIT_UNAVAILABLE"
  | "PROVIDER_ERROR"
  | "PROVIDER_TIMEOUT"
  | "INTERNAL_ERROR";

export interface DiscoverErrorResponse {
  success: false;

  error: {
    code: DiscoverErrorCode;
    message: string;
  };
}
