import type { FoodCategory } from "../types";
import type { RestaurantWithDistance } from "./distance.service";

export interface RestaurantFilterOptions {
  radius: number;
  categories?: FoodCategory[];
  limit?: number;
}

/**
 * Filters restaurants by radius and category, then selects a
 * diverse set of results while preserving proximity relevance.
 *
 * Selection strategy:
 * 1. Keep restaurants within the requested radius.
 * 2. Apply the selected category filters.
 * 3. Group restaurants by category and sort each group by distance.
 * 4. Guarantee one result from every available category.
 * 5. Distribute remaining slots using square-root weighting.
 * 6. Sort the final selection by distance.
 *
 * Square-root weighting gives less common categories more
 * representation without enforcing equal category quotas.
 */
export function filterAndSortRestaurants(
  restaurants: RestaurantWithDistance[],
  options: RestaurantFilterOptions,
): RestaurantWithDistance[] {
  const { radius, categories, limit = 50 } = options;

  if (limit <= 0) {
    return [];
  }

  // Filter by radius.
  let filtered = restaurants.filter(
    (restaurant) => restaurant.distanceMeters <= radius,
  );

  // Apply category filters when provided.
  if (categories && categories.length > 0) {
    const selectedCategories = new Set(categories);

    filtered = filtered.filter((restaurant) =>
      selectedCategories.has(restaurant.category),
    );
  }

  if (filtered.length <= limit) {
    return filtered.sort(
      (first, second) => first.distanceMeters - second.distanceMeters,
    );
  }

  // Group restaurants by category.
  const categoryGroups = new Map<FoodCategory, RestaurantWithDistance[]>();

  for (const restaurant of filtered) {
    const group = categoryGroups.get(restaurant.category) ?? [];
    group.push(restaurant);
    categoryGroups.set(restaurant.category, group);
  }

  // Keep each category's results nearest-first.
  for (const group of categoryGroups.values()) {
    group.sort((first, second) => first.distanceMeters - second.distanceMeters);
  }

  const selected: RestaurantWithDistance[] = [];

  const selectedCounts = new Map<FoodCategory, number>();

  // Guarantee representation for every available category.
  // Categories with no results are naturally excluded.
  for (const [category, group] of categoryGroups) {
    if (selected.length >= limit) {
      break;
    }

    selected.push(group[0]);
    selectedCounts.set(category, 1);
  }

  // Distribute remaining slots using square-root weighting.
  while (selected.length < limit) {
    let bestCategory: FoodCategory | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const [category, group] of categoryGroups) {
      const selectedCount = selectedCounts.get(category) ?? 0;

      // Skip categories that have no remaining results.
      if (selectedCount >= group.length) {
        continue;
      }

      // Lower scores favour underrepresented categories.
      const score = (selectedCount + 1) / Math.sqrt(group.length);

      const nextRestaurant = group[selectedCount];
      const nextDistance = nextRestaurant.distanceMeters;

      if (
        score < bestScore ||
        (score === bestScore && nextDistance < bestDistance)
      ) {
        bestCategory = category;
        bestScore = score;
        bestDistance = nextDistance;
      }
    }

    // No more eligible results.
    if (bestCategory === null) {
      break;
    }

    const selectedCount = selectedCounts.get(bestCategory) ?? 0;
    const nextRestaurant = categoryGroups.get(bestCategory)![selectedCount];

    selected.push(nextRestaurant);
    selectedCounts.set(bestCategory, selectedCount + 1);
  }

  // Keep the displayed results nearest-first.
  return selected.sort(
    (first, second) => first.distanceMeters - second.distanceMeters,
  );
}
