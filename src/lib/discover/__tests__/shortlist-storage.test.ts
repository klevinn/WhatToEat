
import { describe, expect, it } from "vitest";

import {
    isShortlistRestaurant,
    parseStoredShortlist,
    type ShortlistRestaurant,
} from "../shortlist-storage";

const validRestaurant: ShortlistRestaurant = {
    id: "restaurant-1",
    name: "Orchard Cafe",
    category: "cafe",
    location: { latitude: 1.304, longitude: 103.831 },
    distanceMeters: 450,
    cuisine: ["Cafe"],
    address: "Orchard Road",
    openingHours: null,
    website: null,
};

describe("shortlist storage validation", () => {
    it("accepts a valid restaurant record", () => {
        expect(isShortlistRestaurant(validRestaurant)).toBe(true);
    });

    it("rejects null, arrays, and primitive values", () => {
        for (const value of [null, [], "restaurant", 42, true]) {
            expect(isShortlistRestaurant(value)).toBe(false);
        }
    });

    it("rejects records with missing required properties", () => {
        const missingName = { ...validRestaurant };
        Reflect.deleteProperty(missingName, "name");
        expect(isShortlistRestaurant(missingName)).toBe(false);
    });

    it("rejects invalid category values", () => {
        expect(
            isShortlistRestaurant({ ...validRestaurant, category: "bakery" }),
        ).toBe(false);
    });

    it("rejects invalid coordinate values", () => {
        expect(
            isShortlistRestaurant({
                ...validRestaurant,
                location: { latitude: Number.NaN, longitude: 103.831 },
            }),
        ).toBe(false);
        expect(
            isShortlistRestaurant({
                ...validRestaurant,
                location: { latitude: 1.304, longitude: 181 },
            }),
        ).toBe(false);
    });

    it("rejects invalid distance and cuisine values", () => {
        expect(
            isShortlistRestaurant({ ...validRestaurant, distanceMeters: -1 }),
        ).toBe(false);
        expect(
            isShortlistRestaurant({ ...validRestaurant, cuisine: ["Cafe", 5] }),
        ).toBe(false);
    });

    it("rejects non-string optional text fields", () => {
        expect(
            isShortlistRestaurant({ ...validRestaurant, address: 123 }),
        ).toBe(false);
    });

    it("restores valid records from JSON", () => {
        expect(parseStoredShortlist(JSON.stringify([validRestaurant]))).toEqual([
            validRestaurant,
        ]);
    });

    it("returns an empty shortlist for malformed JSON", () => {
        expect(parseStoredShortlist("{not valid json")).toEqual([]);
    });

    it("returns an empty shortlist when stored data is not an array", () => {
        expect(parseStoredShortlist(JSON.stringify({ restaurant: validRestaurant }))).toEqual([]);
    });

    it("filters invalid entries while preserving valid records", () => {
        const invalidRestaurant = { ...validRestaurant, distanceMeters: "nearby" };

        expect(
            parseStoredShortlist(
                JSON.stringify([validRestaurant, null, invalidRestaurant]),
            ),
        ).toEqual([validRestaurant]);
    });

    it("removes duplicate restaurant IDs while preserving the first record", () => {
        const updatedRestaurant = { ...validRestaurant, name: "Different Name" };

        expect(
            parseStoredShortlist(
                JSON.stringify([validRestaurant, updatedRestaurant]),
            ),
        ).toEqual([validRestaurant]);
    });

    it("handles missing storage values", () => {
        expect(parseStoredShortlist(null)).toEqual([]);
        expect(parseStoredShortlist("")).toEqual([]);
    });
});
