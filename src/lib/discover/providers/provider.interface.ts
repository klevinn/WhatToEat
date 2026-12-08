import type { Coordinates, FoodCategory, ProviderName } from "../types";

export interface ProviderSearchInput {
  location: Coordinates;
  radius: number;
  categories: FoodCategory[];
}

/**
 * Contract that every restaurant data provider must follow.
 *
 * TRaw represents the provider's own raw data structure.
 */
export interface RestaurantProvider<TRaw> {
  readonly name: ProviderName;

  searchNearby(input: ProviderSearchInput): Promise<TRaw[]>;
}
