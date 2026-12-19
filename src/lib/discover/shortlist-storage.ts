export type RestaurantCategory =
    | "restaurant"
    | "cafe"
    | "fast_food"
    | "food_court"
    | "hawker_centre";

export interface ShortlistRestaurant {
    id: string;
    name: string;
    category: RestaurantCategory;
    location: {
        latitude: number;
        longitude: number;
    };
    distanceMeters: number;
    cuisine: string[];
    address: string | null;
    openingHours: string | null;
    website: string | null;
}

const RESTAURANT_CATEGORIES = new Set<RestaurantCategory>([
    "restaurant",
    "cafe",
    "fast_food",
    "food_court",
    "hawker_centre",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
    return value === null || typeof value === "string";
}

export function isShortlistRestaurant(value: unknown): value is ShortlistRestaurant {
    if (!isRecord(value) || !isRecord(value.location)) {
        return false;
    }

    const { latitude, longitude } = value.location;

    return (
        typeof value.id === "string" &&
        value.id.trim().length > 0 &&
        typeof value.name === "string" &&
        value.name.trim().length > 0 &&
        typeof value.category === "string" &&
        RESTAURANT_CATEGORIES.has(value.category as RestaurantCategory) &&
        typeof latitude === "number" &&
        Number.isFinite(latitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        typeof longitude === "number" &&
        Number.isFinite(longitude) &&
        longitude >= -180 &&
        longitude <= 180 &&
        typeof value.distanceMeters === "number" &&
        Number.isFinite(value.distanceMeters) &&
        value.distanceMeters >= 0 &&
        Array.isArray(value.cuisine) &&
        value.cuisine.every((item) => typeof item === "string") &&
        isNullableString(value.address) &&
        isNullableString(value.openingHours) &&
        isNullableString(value.website)
    );
}

/**
 * Restores only structurally valid restaurant records and removes duplicate IDs.
 * Invalid JSON, non-array values, and invalid entries are safely ignored.
 */
export function parseStoredShortlist(raw: string | null): ShortlistRestaurant[] {
    if (!raw) return [];

    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch {
        return [];
    }

    if (!Array.isArray(parsed)) return [];

    const validRestaurants: ShortlistRestaurant[] = [];
    const seenIds = new Set<string>();

    for (const item of parsed) {
        if (!isShortlistRestaurant(item) || seenIds.has(item.id)) {
            continue;
        }

        seenIds.add(item.id);
        validRestaurants.push(item);
    }

    return validRestaurants;
}
