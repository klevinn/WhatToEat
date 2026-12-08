import type { NormalizedRestaurant } from "../types";

const EXACT_MATCH_DISTANCE_METERS = 50;
const FUZZY_MATCH_DISTANCE_METERS = 25;
const FUZZY_MATCH_THRESHOLD = 0.92;

/**
 * Normalises a venue name for comparison.
 * Keeps the original name unchanged in the final result.
 */
function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Calculates the similarity between two names using
 * the Sørensen-Dice coefficient over character bigrams.
 */
function calculateNameSimilarity(first: string, second: string): number {
  if (first === second) {
    return 1;
  }

  if (first.length < 2 || second.length < 2) {
    return 0;
  }

  const getBigrams = (value: string): Map<string, number> => {
    const bigrams = new Map<string, number>();

    for (let index = 0; index < value.length - 1; index++) {
      const bigram = value.slice(index, index + 2);

      bigrams.set(bigram, (bigrams.get(bigram) ?? 0) + 1);
    }

    return bigrams;
  };

  const firstBigrams = getBigrams(first);
  const secondBigrams = getBigrams(second);

  let intersection = 0;

  for (const [bigram, count] of firstBigrams) {
    intersection += Math.min(count, secondBigrams.get(bigram) ?? 0);
  }

  const total =
    [...firstBigrams.values()].reduce((sum, count) => sum + count, 0) +
    [...secondBigrams.values()].reduce((sum, count) => sum + count, 0);

  return total === 0 ? 0 : (2 * intersection) / total;
}

/**
 * Calculates the distance between two coordinates using
 * the Haversine formula.
 */
function calculateDistanceMeters(
  first: NormalizedRestaurant["location"],
  second: NormalizedRestaurant["location"],
): number {
  const earthRadiusMeters = 6_371_000;

  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const latitudeDifference = toRadians(second.latitude - first.latitude);

  const longitudeDifference = toRadians(second.longitude - first.longitude);

  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  const centralAngle = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusMeters * centralAngle;
}

/**
 * Allows equivalent categories to match.
 *
 * A hawker centre may be tagged as a food court in OSM.
 */
function areCategoriesCompatible(
  first: NormalizedRestaurant["category"],
  second: NormalizedRestaurant["category"],
): boolean {
  if (first === second) {
    return true;
  }

  const compatibleCategories = new Set([
    "hawker_centre:food_court",
    "food_court:hawker_centre",
  ]);

  return compatibleCategories.has(`${first}:${second}`);
}

/**
 * Determines whether two records represent the same venue.
 */
function isDuplicate(
  first: NormalizedRestaurant,
  second: NormalizedRestaurant,
): boolean {
  if (!areCategoriesCompatible(first.category, second.category)) {
    return false;
  }

  const firstName = normalizeName(first.name);
  const secondName = normalizeName(second.name);

  if (!firstName || !secondName) {
    return false;
  }

  const distance = calculateDistanceMeters(first.location, second.location);

  // Exact normalised name match with a wider distance allowance.
  if (firstName === secondName && distance <= EXACT_MATCH_DISTANCE_METERS) {
    return true;
  }

  // Fuzzy matching is deliberately more restrictive.
  if (distance > FUZZY_MATCH_DISTANCE_METERS) {
    return false;
  }

  return (
    calculateNameSimilarity(firstName, secondName) >= FUZZY_MATCH_THRESHOLD
  );
}

/**
 * Merges two records while preserving all provider references.
 */
function mergeRestaurants(
  existing: NormalizedRestaurant,
  incoming: NormalizedRestaurant,
): NormalizedRestaurant {
  const sources = [...existing.sources, ...incoming.sources];

  const uniqueSources = Array.from(
    new Map(
      sources.map((source) => [`${source.provider}:${source.id}`, source]),
    ).values(),
  );

  return {
    ...existing,
    cuisine: Array.from(new Set([...existing.cuisine, ...incoming.cuisine])),
    address: existing.address ?? incoming.address,
    openingHours: existing.openingHours ?? incoming.openingHours,
    website: existing.website ?? incoming.website,
    sources: uniqueSources,
  };
}

/**
 * Removes duplicate venues while preserving their source references.
 */
export function removeDuplicateRestaurants(
  restaurants: NormalizedRestaurant[],
): NormalizedRestaurant[] {
  const uniqueRestaurants: NormalizedRestaurant[] = [];

  for (const restaurant of restaurants) {
    const existingIndex = uniqueRestaurants.findIndex((existing) =>
      isDuplicate(existing, restaurant),
    );

    if (existingIndex === -1) {
      uniqueRestaurants.push(restaurant);
      continue;
    }

    uniqueRestaurants[existingIndex] = mergeRestaurants(
      uniqueRestaurants[existingIndex],
      restaurant,
    );
  }

  return uniqueRestaurants;
}
