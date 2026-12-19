import { test, expect, type Page } from "@playwright/test";

const gpsLocation = { latitude: 1.304, longitude: 103.831 };

const restaurants = [
    {
        id: "restaurant-1",
        name: "Orchard Cafe",
        category: "cafe",
        location: gpsLocation,
        distanceMeters: 450,
        cuisine: ["Cafe"],
        address: "Orchard Road",
        openingHours: null,
        website: null,
    },
    {
        id: "restaurant-2",
        name: "Noodle House",
        category: "restaurant",
        location: gpsLocation,
        distanceMeters: 600,
        cuisine: ["Chinese"],
        address: "Somerset Road",
        openingHours: null,
        website: null,
    },
    {
        id: "restaurant-3",
        name: "Quick Bites",
        category: "fast_food",
        location: gpsLocation,
        distanceMeters: 750,
        cuisine: ["Fast food"],
        address: "Orchard Road",
        openingHours: null,
        website: null,
    },
];

type Restaurant = (typeof restaurants)[number];

async function mockDiscoverApi(
    page: Page,
    options: {
        restaurants?: Restaurant[];
        status?: number;
        errorMessage?: string;
    } = {},
) {
    await page.route("**/api/discover", async (route) => {
        const status = options.status ?? 200;
        if (status >= 400) {
            await route.fulfill({
                status,
                contentType: "application/json",
                body: JSON.stringify({
                    success: false,
                    error: {
                        message:
                            options.errorMessage ??
                            "Discovery service is temporarily unavailable.",
                    },
                }),
            });
            return;
        }

        const results = options.restaurants ?? restaurants;
        const requestBody = route.request().postDataJSON() as {
            radius?: number;
        };
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                success: true,
                data: {
                    search: {
                        location: gpsLocation,
                        radius: requestBody.radius ?? 1500,
                        resultCount: results.length,
                    },
                    restaurants: results,
                    providers: { osm: "success", onemap: "skipped" },
                },
            }),
        });
    });
}

async function prepareDiscover(page: Page, options?: {
    restaurants?: Restaurant[];
    status?: number;
    errorMessage?: string;
}) {
    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation(gpsLocation);
    await mockDiscoverApi(page, options);
    await page.goto("/discover");
}

async function selectCurrentLocation(page: Page) {
    await page.getByRole("button", { name: /Use my location/ }).click();
    await expect(
        page.getByText("Location selected: Current GPS location"),
    ).toBeVisible();
}

async function search(page: Page) {
    await page.getByRole("button", { name: "Search" }).click();
}

test.describe("Discover page", () => {
    test("DIS-01 searches using the selected location", async ({ page }) => {
        let requestBody: Record<string, unknown> | null = null;
        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);
        await page.route("**/api/discover", async (route) => {
            requestBody = route.request().postDataJSON();
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: {
                        search: { location: gpsLocation, radius: 1500, resultCount: 1 },
                        restaurants: [restaurants[0]],
                        providers: { osm: "success", onemap: "skipped" },
                    },
                }),
            });
        });

        await page.goto("/discover");
        await selectCurrentLocation(page);
        const response = page.waitForResponse("**/api/discover");
        await search(page);
        await response;

        expect(requestBody).toMatchObject({
            location: gpsLocation,
            radius: 1500,
        });
    });

    test("DIS-02 requires a selected location before searching", async ({ page }) => {
        await mockDiscoverApi(page);
        await page.goto("/discover");
        await search(page);

        await expect(
            page.getByText(
                "Select a location from the suggestions or use your current location.",
                { exact: true },
            ),
        ).toBeVisible();
    });

    test("DIS-03 renders successful restaurant search results", async ({ page }) => {
        await prepareDiscover(page);
        await selectCurrentLocation(page);
        await search(page);

        await expect(
            page.getByRole("heading", { name: "Orchard Cafe" }),
        ).toBeVisible();
        await expect(
            page.getByRole("heading", { name: "Noodle House" }),
        ).toBeVisible();
        await expect(
            page.getByRole("heading", { name: "Quick Bites" }),
        ).toBeVisible();
        await expect(page.getByText("3 food places found nearby.")).toBeVisible();
    });

    test("DIS-04 adds a restaurant to the shortlist", async ({ page }) => {
        await prepareDiscover(page, { restaurants: [restaurants[0]] });
        await selectCurrentLocation(page);
        await search(page);

        await page.getByRole("button", { name: "+ Add to shortlist" }).click();
        await expect(
            page.getByRole("button", { name: "✓ Added to shortlist" }),
        ).toHaveAttribute("aria-pressed", "true");
        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();
        await expect(
            page.getByRole("button", { name: "Remove Orchard Cafe from shortlist" }),
        ).toBeVisible();
    });

    test("DIS-05 removes a restaurant from the shortlist", async ({ page }) => {
        await prepareDiscover(page, { restaurants: [restaurants[0]] });
        await selectCurrentLocation(page);
        await search(page);
        await page.getByRole("button", { name: "+ Add to shortlist" }).click();
        await page.getByRole("button", {
            name: "Remove Orchard Cafe from shortlist",
        }).click();

        await expect(
            page.getByText("1 place saved across your searches."),
        ).toHaveCount(0);
        await expect(
            page.getByRole("button", { name: "+ Add to shortlist" }),
        ).toHaveAttribute("aria-pressed", "false");
        await expect(
            page.getByRole("heading", { name: "Your shortlist" }),
        ).toHaveCount(0);
    });

    test("DIS-06 preserves the shortlist when a new search replaces results", async ({
        page,
    }) => {
        await prepareDiscover(page);
        await selectCurrentLocation(page);
        await search(page);
        await page.getByRole("button", { name: "+ Add to shortlist" }).first().click();
        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();

        await search(page);
        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();
        await expect(
            page.getByRole("button", { name: "Remove Orchard Cafe from shortlist" }),
        ).toBeVisible();
    });

    test("DIS-07 restores the shortlist after a page reload", async ({ page }) => {
        await prepareDiscover(page, { restaurants: [restaurants[0]] });
        await selectCurrentLocation(page);
        await search(page);
        await page.getByRole("button", { name: "+ Add to shortlist" }).click();
        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();

        await page.reload();
        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();
        await expect(
            page.getByRole("button", { name: "Remove Orchard Cafe from shortlist" }),
        ).toBeVisible();
    });

    test("DIS-08 filters results by category without another API request", async ({
        page,
    }) => {
        await prepareDiscover(page);
        let requestCount = 0;
        page.on("request", (request) => {
            if (request.url().includes("/api/discover")) requestCount += 1;
        });

        await selectCurrentLocation(page);
        await search(page);
        await expect(page.getByRole("heading", { name: "Noodle House" })).toBeVisible();
        const initialRequestCount = requestCount;

        await page.getByRole("button", { name: "Restaurants" }).click();
        await expect(
            page.getByRole("heading", { name: "Noodle House" }),
        ).toHaveCount(0);
        await expect(
            page.getByRole("heading", { name: "Orchard Cafe" }),
        ).toBeVisible();
        expect(requestCount).toBe(initialRequestCount);
    });

    test("DIS-09 displays an empty state when no restaurants are returned", async ({
        page,
    }) => {
        await prepareDiscover(page, { restaurants: [] });
        await selectCurrentLocation(page);
        await search(page);

        await expect(
            page.getByRole("heading", { name: "No food places found." }),
        ).toBeVisible();
        await expect(
            page.getByText(
                "Try enabling more categories or increasing your search radius.",
            ),
        ).toBeVisible();
    });

    test("DIS-10 displays the API error when discovery fails", async ({ page }) => {
        await prepareDiscover(page, {
            status: 503,
            errorMessage: "Discovery service is temporarily unavailable.",
        });
        await selectCurrentLocation(page);
        await search(page);

        await expect(
            page.getByText(
                "Discovery service is temporarily unavailable.",
                { exact: true },
            ),
        ).toBeVisible();
    });

    test("DIS-11 displays an error when location permission is denied", async ({
        page,
        context,
    }) => {
        await context.clearPermissions();
        await page.goto("/discover");
        await page.getByRole("button", { name: /Use my location/ }).click();

        await expect(
            page.getByText(
                "Unable to access your location. Check your browser permissions.",
                { exact: true },
            ),
        ).toBeVisible();
    });

    test("DIS-12 sends the selected search radius to the API", async ({ page }) => {
        let requestBody: Record<string, unknown> | null = null;
        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);
        await page.route("**/api/discover", async (route) => {
            requestBody = route.request().postDataJSON();
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: {
                        search: { location: gpsLocation, radius: 3000, resultCount: 0 },
                        restaurants: [],
                        providers: { osm: "success", onemap: "skipped" },
                    },
                }),
            });
        });

        await page.goto("/discover");
        await selectCurrentLocation(page);
        await page.getByRole("combobox", { name: "Search radius" }).selectOption("3000");
        const response = page.waitForResponse("**/api/discover");
        await search(page);
        await response;

        expect(requestBody).toMatchObject({ radius: 3000 });
    });

    test("DIS-13 selects a typed location suggestion and searches its coordinates", async ({
        page,
    }) => {
        const selectedCoordinates = {
            latitude: 1.3331,
            longitude: 103.7422,
        };
        let requestBody: Record<string, unknown> | null = null;

        await page.route("**/api/location-search?**", async (route) => {
            const url = new URL(route.request().url());
            expect(url.searchParams.get("q")).toBe("Jurong East");

            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    results: [
                        {
                            id: "1.3331,103.7422",
                            label: "JURONG EAST MRT STATION",
                            address: "JURONG EAST MRT STATION, SINGAPORE",
                            ...selectedCoordinates,
                        },
                    ],
                }),
            });
        });
        await page.route("**/api/discover", async (route) => {
            requestBody = route.request().postDataJSON();
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: {
                        search: {
                            location: selectedCoordinates,
                            radius: 1500,
                            resultCount: 0,
                        },
                        restaurants: [],
                        providers: { osm: "success", onemap: "skipped" },
                    },
                }),
            });
        });

        await page.goto("/discover");
        const locationInput = page.getByRole("combobox", {
            name: "Search location",
        });
        await locationInput.fill("Jurong East");

        const suggestion = page.getByRole("option", {
            name: /JURONG EAST MRT STATION/,
        });
        await expect(suggestion).toBeVisible();
        await suggestion.click();

        await expect(
            page.getByText(
                "Location selected: JURONG EAST MRT STATION, SINGAPORE",
            ),
        ).toBeVisible();

        const response = page.waitForResponse("**/api/discover");
        await search(page);
        await response;

        expect(requestBody).toMatchObject({
            location: selectedCoordinates,
            radius: 1500,
        });
    });

});