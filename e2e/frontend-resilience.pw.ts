
import { test, expect, type Page } from "@playwright/test";

const gpsLocation = {
    latitude: 1.304,
    longitude: 103.831,
};

const SHORTLIST_STORAGE_KEY =
    "whattheate:discover-shortlist:v1";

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

async function fulfillDiscover(
    route: Parameters<
        Parameters<Page["route"]>[1]
    >[0],
    results: Restaurant[] = restaurants,
) {
    await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
            success: true,
            data: {
                search: {
                    location: gpsLocation,
                    radius: 1500,
                    resultCount: results.length,
                },
                restaurants: results,
                providers: {
                    osm: "success",
                    onemap: "skipped",
                },
            },
        }),
    });
}

async function mockDiscoverApi(
    page: Page,
    results: Restaurant[] = restaurants,
) {
    await page.route("**/api/discover", async (route) => {
        await fulfillDiscover(route, results);
    });
}

async function prepareDiscover(
    page: Page,
    results: Restaurant[] = restaurants,
) {
    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation(gpsLocation);

    await mockDiscoverApi(page, results);

    await page.goto("/discover");

    await page.getByRole("button", {
        name: /Use my location/,
    }).click();

    await expect(
        page.getByText("Location selected: Current GPS location"),
    ).toBeVisible();
}

async function search(page: Page) {
    await page.getByRole("button", {
        name: "Search",
    }).click();
}

async function searchForRestaurants(page: Page) {
    await prepareDiscover(page);
    await search(page);

    await expect(
        page.getByRole("heading", {
            name: "Orchard Cafe",
        }),
    ).toBeVisible();
}

async function addToShortlist(
    page: Page,
    restaurantName: string,
) {
    const card = page.locator("article").filter({
        hasText: restaurantName,
    });

    await card.getByRole("button", {
        name: "+ Add to shortlist",
    }).click();
}

// --------------------------------------------------
// FR-01: STORAGE RESILIENCE
// --------------------------------------------------

test.describe("FR-01: Storage resilience", () => {
    test("FR-01.1 discards malformed and duplicate stored records", async ({
        page,
    }) => {
        const duplicate = {
            ...restaurants[0],
            name: "Different Cafe",
        };

        const invalid = {
            ...restaurants[1],
            distanceMeters: "nearby",
        };

        const storedData = [
            restaurants[0],
            duplicate,
            invalid,
            null,
        ];

        await page.addInitScript(
            ({ key, value }) => {
                window.sessionStorage.setItem(key, value);
            },
            {
                key: SHORTLIST_STORAGE_KEY,
                value: JSON.stringify(storedData),
            },
        );

        await searchForRestaurants(page);

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toBeVisible();

        const saved = await page.evaluate((key) => {
            const value = window.sessionStorage.getItem(key);
            return value ? JSON.parse(value) : null;
        }, SHORTLIST_STORAGE_KEY);

        expect(saved).toEqual([restaurants[0]]);
    });

    test("FR-01.2 handles malformed JSON without crashing", async ({
        page,
    }) => {
        await page.addInitScript((key) => {
            window.sessionStorage.setItem(key, "{invalid json");
        }, SHORTLIST_STORAGE_KEY);

        const pageErrors: string[] = [];

        page.on("pageerror", (error) => {
            pageErrors.push(error.message);
        });

        await searchForRestaurants(page);

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toHaveCount(0);

        expect(pageErrors).toEqual([]);
    });

    test("FR-01.3 remains usable when shortlist storage is unavailable", async ({
        page,
    }) => {
        const pageErrors: string[] = [];

        page.on("pageerror", (error) => {
            pageErrors.push(error.message);
        });

        await page.addInitScript((key) => {
            const originalGetItem = Storage.prototype.getItem;
            const originalSetItem = Storage.prototype.setItem;

            Storage.prototype.getItem = function (storageKey) {
                if (storageKey === key) {
                    throw new DOMException(
                        "Storage unavailable",
                        "SecurityError",
                    );
                }

                return originalGetItem.call(this, storageKey);
            };

            Storage.prototype.setItem = function (
                storageKey,
                value,
            ) {
                if (storageKey === key) {
                    throw new DOMException(
                        "Storage unavailable",
                        "SecurityError",
                    );
                }

                return originalSetItem.call(
                    this,
                    storageKey,
                    value,
                );
            };
        }, SHORTLIST_STORAGE_KEY);

        await searchForRestaurants(page);

        await addToShortlist(page, "Orchard Cafe");

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toBeVisible();

        expect(pageErrors).toEqual([]);
    });
});

// --------------------------------------------------
// FR-02: API AND NETWORK RESILIENCE
// --------------------------------------------------

test.describe("FR-02: API and network resilience", () => {
    test("FR-02.1 handles a network failure without crashing", async ({
        page,
    }) => {
        const pageErrors: string[] = [];

        page.on("pageerror", (error) => {
            pageErrors.push(error.message);
        });

        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            await route.abort("failed");
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByText(/Failed to fetch|fetch failed|network/i),
        ).toBeVisible();

        expect(pageErrors).toEqual([]);
    });

    test("FR-02.2 handles an invalid JSON response", async ({
        page,
    }) => {
        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: "{invalid json",
            });
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByText(/JSON|Unexpected|unexpected/i),
        ).toBeVisible();
    });

    test("FR-02.3 handles an unsuccessful API response", async ({
        page,
    }) => {
        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            await route.fulfill({
                status: 503,
                contentType: "application/json",
                body: JSON.stringify({
                    success: false,
                    error: {
                        message: "Discovery service is temporarily unavailable.",
                    },
                }),
            });
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByText(
                "Discovery service is temporarily unavailable.",
                { exact: true },
            ),
        ).toBeVisible();
    });

    test("FR-02.4 ensures the latest search response takes priority", async ({
        page,
    }) => {
        let requestNumber = 0;

        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            requestNumber += 1;

            const currentRequest = requestNumber;

            // Deliberately make the first request slower.
            await new Promise((resolve) =>
                setTimeout(
                    resolve,
                    currentRequest === 1 ? 1000 : 100,
                ),
            );

            const results =
                currentRequest === 1
                    ? [restaurants[0]]
                    : [restaurants[1]];

            await fulfillDiscover(route, results);
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect.poll(() => requestNumber).toBe(1);

        // Start another search before the first response returns.
        await search(page);

        await expect(
            page.getByRole("heading", {
                name: "Noodle House",
            }),
        ).toBeVisible();

        // Wait for the older request to finish.
        await expect.poll(() => requestNumber).toBe(2);
        await page.waitForTimeout(1100);

        await expect(
            page.getByRole("heading", {
                name: "Noodle House",
            }),
        ).toBeVisible();

        await expect(
            page.getByRole("heading", {
                name: "Orchard Cafe",
            }),
        ).toHaveCount(0);
    });
});

// --------------------------------------------------
// FR-03: RAPID INTERACTION AND STATE CONSISTENCY
// --------------------------------------------------

test.describe("FR-03: Interaction resilience", () => {
    test("FR-03.1 keeps shortlist state consistent after rapid add and remove", async ({
        page,
    }) => {
        await searchForRestaurants(page);

        await addToShortlist(page, "Orchard Cafe");

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toBeVisible();

        await page.getByRole("button", {
            name: "Remove Orchard Cafe from shortlist",
        }).click();

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toHaveCount(0);

        await addToShortlist(page, "Orchard Cafe");

        await addToShortlist(page, "Noodle House");

        await expect(
            page.getByText(
                "2 places saved across your searches.",
            ),
        ).toBeVisible();

        const stored = await page.evaluate((key) => {
            const value = window.sessionStorage.getItem(key);
            return value ? JSON.parse(value) : [];
        }, SHORTLIST_STORAGE_KEY);

        expect(stored).toHaveLength(2);

        expect(
            stored.map((item: { id: string }) => item.id),
        ).toEqual([
            "restaurant-1",
            "restaurant-2",
        ]);
    });

    test("FR-03.2 preserves shortlist state after repeated searches", async ({
        page,
    }) => {
        await searchForRestaurants(page);

        await addToShortlist(page, "Orchard Cafe");

        await search(page);
        await search(page);

        await expect(
            page.getByText(
                "1 place saved across your searches.",
            ),
        ).toBeVisible();

        await expect(
            page.getByRole("button", {
                name: "Remove Orchard Cafe from shortlist",
            }),
        ).toBeVisible();
    });

    test("FR-03.3 allows a user to complete Decide after importing multiple options", async ({
        page,
    }) => {
        await searchForRestaurants(page);

        await addToShortlist(page, "Orchard Cafe");
        await addToShortlist(page, "Noodle House");

        await page.getByRole("button", {
            name: /Decide where to eat/,
        }).click();

        await expect(page).toHaveURL(/\/decide$/);

        await expect(
            page.getByText("Orchard Cafe", { exact: true }),
        ).toBeVisible();

        await expect(
            page.getByText("Noodle House", { exact: true }),
        ).toBeVisible();

        await page.getByRole("button", {
            name: "Let's go",
        }).click();

        await expect(
            page.getByRole("heading", {
                name: "It's settled.",
            }),
        ).toBeVisible();
    });
});

// --------------------------------------------------
// FR-04: RESPONSIVE AND KEYBOARD USABILITY
// --------------------------------------------------

test.describe("FR-04: Responsive and keyboard usability", () => {
    test("FR-04.1 Discover has no horizontal overflow on mobile", async ({
        page,
    }) => {
        await page.setViewportSize({
            width: 390,
            height: 844,
        });

        await page.goto("/discover");

        const dimensions = await page.evaluate(() => ({
            viewport: document.documentElement.clientWidth,
            content: document.documentElement.scrollWidth,
        }));

        expect(dimensions.content).toBeLessThanOrEqual(
            dimensions.viewport,
        );
    });

    test("FR-04.2 Decide has no horizontal overflow on mobile", async ({
        page,
    }) => {
        await page.setViewportSize({
            width: 390,
            height: 844,
        });

        await page.goto("/decide");

        const dimensions = await page.evaluate(() => ({
            viewport: document.documentElement.clientWidth,
            content: document.documentElement.scrollWidth,
        }));

        expect(dimensions.content).toBeLessThanOrEqual(
            dimensions.viewport,
        );
    });

    test("FR-04.3 Discover has no horizontal overflow on tablet", async ({
        page,
    }) => {
        await page.setViewportSize({
            width: 768,
            height: 1024,
        });

        await page.goto("/discover");

        const dimensions = await page.evaluate(() => ({
            viewport: document.documentElement.clientWidth,
            content: document.documentElement.scrollWidth,
        }));

        expect(dimensions.content).toBeLessThanOrEqual(
            dimensions.viewport,
        );
    });

    test("FR-04.4 allows adding Decide options using the keyboard", async ({
        page,
    }) => {
        await page.goto("/decide");

        const input = page.getByPlaceholder("e.g. Chicken rice");

        await input.focus();
        await input.fill("Chicken rice");
        await input.press("Enter");

        await expect(
            page.getByText("Chicken rice", {
                exact: true,
            }),
        ).toBeVisible();

        await expect(
            page.getByText(
                "One option added. Add another if you want to run a bracket.",
            ),
        ).toBeVisible();
    });

    test("FR-04.5 allows keyboard activation of the Discover search button", async ({
        page,
    }) => {
        await prepareDiscover(page);

        const searchButton = page.getByRole("button", {
            name: "Search",
        });

        await searchButton.focus();

        await expect(searchButton).toBeFocused();

        const response = page.waitForResponse("**/api/discover");

        await searchButton.press("Enter");

        await response;

        await expect(
            page.getByRole("heading", {
                name: "Orchard Cafe",
            }),
        ).toBeVisible();
    });
});

// --------------------------------------------------
// FR-05: ERROR RECOVERY
// --------------------------------------------------

test.describe("FR-05: Error recovery", () => {
    test("FR-05.1 distinguishes empty results from API errors", async ({
        page,
    }) => {
        await prepareDiscover(page, []);

        await search(page);

        await expect(
            page.getByRole("heading", {
                name: "No food places found.",
            }),
        ).toBeVisible();

        await expect(
            page.getByText(
                "Try enabling more categories or increasing your search radius.",
            ),
        ).toBeVisible();
    });

    test("FR-05.2 allows retrying after a temporary API failure", async ({
        page,
    }) => {
        let requestCount = 0;

        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            requestCount += 1;

            if (requestCount === 1) {
                await route.fulfill({
                    status: 503,
                    contentType: "application/json",
                    body: JSON.stringify({
                        success: false,
                        error: {
                            message: "Discovery service is temporarily unavailable.",
                        },
                    }),
                });

                return;
            }

            await fulfillDiscover(route, [restaurants[0]]);
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByText(
                "Discovery service is temporarily unavailable.",
            ),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByRole("heading", {
                name: "Orchard Cafe",
            }),
        ).toBeVisible();

        expect(requestCount).toBe(2);
    });

    test("FR-05.3 clears the previous error after a successful retry", async ({
        page,
    }) => {
        let requestCount = 0;

        await page.context().grantPermissions(["geolocation"]);
        await page.context().setGeolocation(gpsLocation);

        await page.route("**/api/discover", async (route) => {
            requestCount += 1;

            if (requestCount === 1) {
                await route.fulfill({
                    status: 503,
                    contentType: "application/json",
                    body: JSON.stringify({
                        success: false,
                        error: {
                            message: "Temporary discovery failure.",
                        },
                    }),
                });

                return;
            }

            await fulfillDiscover(route, [restaurants[0]]);
        });

        await page.goto("/discover");

        await page.getByRole("button", {
            name: /Use my location/,
        }).click();

        await expect(
            page.getByText("Location selected: Current GPS location"),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByText("Temporary discovery failure."),
        ).toBeVisible();

        await search(page);

        await expect(
            page.getByRole("heading", {
                name: "Orchard Cafe",
            }),
        ).toBeVisible();

        await expect(
            page.getByText("Temporary discovery failure."),
        ).toHaveCount(0);
    });
});
