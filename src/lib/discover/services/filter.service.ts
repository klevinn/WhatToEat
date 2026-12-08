import type { FoodCategory } from "../types";
import type { RestaurantWithDistance } from "./distance.service";

export interface RestaurantFilterOptions {
  radius: number;
  categories?: FoodCategory[];
  limit?: number;
}

/**
 * Filters restaurants by radius and category,
 * then sorts them by nearest first.
 */
export function filterAndSortRestaurants(
  restaurants: RestaurantWithDistance[],
  options: RestaurantFilterOptions,
): RestaurantWithDistance[] {
  const { radius, categories, limit = 50 } = options;

  let filtered = restaurants.filter(
    (restaurant) => restaurant.distanceMeters <= radius,
  );

  if (categories && categories.length > 0) {
    const selectedCategories = new Set(categories);

    filtered = filtered.filter((restaurant) =>
      selectedCategories.has(restaurant.category),
    );
  }

  return filtered
    .sort((first, second) => first.distanceMeters - second.distanceMeters)
    .slice(0, limit);
}
