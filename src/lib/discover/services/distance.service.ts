import type { Coordinates, NormalizedRestaurant } from "../types";

export interface RestaurantWithDistance extends NormalizedRestaurant {
  distanceMeters: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates the distance between two coordinates
 * using the Haversine formula.
 */
export function calculateDistanceMeters(
  origin: Coordinates,
  destination: Coordinates,
): number {
  const latitudeDifference = toRadians(destination.latitude - origin.latitude);

  const longitudeDifference = toRadians(
    destination.longitude - origin.longitude,
  );

  const originLatitude = toRadians(origin.latitude);
  const destinationLatitude = toRadians(destination.latitude);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(originLatitude) *
      Math.cos(destinationLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  const centralAngle = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * centralAngle;
}

/**
 * Adds calculated distances to normalised restaurants.
 */
export function addRestaurantDistances(
  restaurants: NormalizedRestaurant[],
  origin: Coordinates,
): RestaurantWithDistance[] {
  return restaurants.map((restaurant) => ({
    ...restaurant,
    distanceMeters: Math.round(
      calculateDistanceMeters(origin, restaurant.location),
    ),
  }));
}
