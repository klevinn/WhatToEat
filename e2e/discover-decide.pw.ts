
import { test, expect, type Page } from "@playwright/test";

const gpsLocation = { latitude: 1.304, longitude: 103.831 };
const SHORTLIST_STORAGE_KEY = "whattheate:discover-shortlist:v1";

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

async function mockDiscoverApi(page: Page, results = restaurants) {
    await page.route("**/api/discover", async (route) => {
        const body = route.request().postDataJSON() as { radius?: number };
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                success: true,
                data: {
                    search: {
                        location: gpsLocation,
                        radius: body.radius ?? 1500,
                        resultCount: results.length,
                    },
                    restaurants: results,
                    providers: { osm: "success", onemap: "skipped" },
                },
            }),
        });
    });
}

async function prepareDiscover(page: Page, results = restaurants) {
    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation(gpsLocation);
    await mockDiscoverApi(page, results);
    await page.goto("/discover");
    await page.getByRole("button", { name: /Use my location/ }).click();
    await expect(
        page.getByText("Location selected: Current GPS location"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Search" }).click();
    await expect(
        page.getByRole("heading", {
            name: results[0]?.name ?? "Explore nearby.",
        }),
    ).toBeVisible();
}

async function addToShortlist(page: Page, restaurantName: string) {
    const card = page.locator("article").filter({ hasText: restaurantName });
    await card.getByRole("button", { name: "+ Add to shortlist" }).click();
}

async function openDecide(page: Page) {
    await page.getByRole("button", { name: /Decide where to eat/ }).click();
    await expect(page).toHaveURL(/\/decide$/);
}

test.describe("Discover → Decide integration", () => {
    test("INT-01 transfers one shortlisted restaurant into Decide", async ({ page }) => {
        await prepareDiscover(page, [restaurants[0]]);
        await addToShortlist(page, "Orchard Cafe");
        await openDecide(page);

        await expect(page.getByText("Orchard Cafe", { exact: true })).toBeVisible();
        await expect(page.getByText("One option added. Add another if you want to run a bracket.")).toBeVisible();
        await page.getByRole("button", { name: "Let's go" }).click();
        await expect(page.getByRole("heading", { name: "It's settled." })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Orchard Cafe" })).toBeVisible();
    });

    test("INT-02 transfers multiple shortlisted restaurants into Decide", async ({ page }) => {
        await prepareDiscover(page, restaurants.slice(0, 2));
        await addToShortlist(page, "Orchard Cafe");
        await addToShortlist(page, "Noodle House");
        await openDecide(page);

        await expect(page.getByText("Orchard Cafe", { exact: true })).toBeVisible();
        await expect(page.getByText("Noodle House", { exact: true })).toBeVisible();
        await expect(page.getByText("2 options ready to go.")).toBeVisible();
    });

    test("INT-03 allows an imported restaurant to be removed in Decide", async ({ page }) => {
        await prepareDiscover(page, [restaurants[0], restaurants[1]]);
        await addToShortlist(page, "Orchard Cafe");
        await addToShortlist(page, "Noodle House");
        await openDecide(page);

        await page.getByRole("button", { name: "Remove Orchard Cafe" }).click();
        await expect(page.getByText("Orchard Cafe", { exact: true })).toHaveCount(0);
        await expect(page.getByText("Noodle House", { exact: true })).toBeVisible();
        await expect(page.getByText("One option added. Add another if you want to run a bracket.")).toBeVisible();
    });

    test("INT-04 allows manual options to be added after importing a shortlist", async ({ page }) => {
        await prepareDiscover(page, [restaurants[0]]);
        await addToShortlist(page, "Orchard Cafe");
        await openDecide(page);

        const input = page.getByPlaceholder("e.g. Chicken rice");
        await input.fill("Laksa");
        await page.getByRole("button", { name: "Add option" }).click();

        await expect(page.getByText("Orchard Cafe", { exact: true })).toBeVisible();
        await expect(page.getByText("Laksa", { exact: true })).toBeVisible();
        await expect(page.getByText("2 options ready to go.")).toBeVisible();
    });

    test("INT-05 consumes the one-time import so it is not repeated after refresh", async ({ page }) => {
        await prepareDiscover(page, [restaurants[0]]);
        await addToShortlist(page, "Orchard Cafe");
        await openDecide(page);

        await expect(page.getByText("Orchard Cafe", { exact: true })).toBeVisible();
        await expect
            .poll(() =>
                page.evaluate(() =>
                    window.sessionStorage.getItem("whattheate:decide-import:v1"),
                ),
            )
            .toBeNull();

        await page.reload();
        await expect(page.getByText("Start by adding your first option.")).toBeVisible();
        await expect(page.getByText("Orchard Cafe", { exact: true })).toHaveCount(0);
        const remainingImport = await page.evaluate(() =>
            window.sessionStorage.getItem("whattheate:decide-import:v1"),
        );
        expect(remainingImport).toBeNull();
    });

    test("INT-06 sanitises invalid and duplicate shortlist records before importing into Decide", async ({ page }) => {
        const duplicateRestaurant = {
            ...restaurants[0],
            name: "Duplicate Cafe",
        };

        const invalidRestaurant = {
            ...restaurants[1],
            distanceMeters: "invalid",
        };

        const seededShortlist = [
            restaurants[0],
            duplicateRestaurant,
            invalidRestaurant,
        ];

        // Seed sessionStorage once, before the application loads.
        // The null check prevents reseeding when navigating to Decide.
        await page.addInitScript(
            ({ storageKey, initialData }) => {
                if (window.sessionStorage.getItem(storageKey) === null) {
                    window.sessionStorage.setItem(
                        storageKey,
                        JSON.stringify(initialData),
                    );
                }
            },
            {
                storageKey: SHORTLIST_STORAGE_KEY,
                initialData: seededShortlist,
            },
        );

        await prepareDiscover(page);

        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();

        // Confirm the stored shortlist was sanitised.
        await expect.poll(async () => {
            return page.evaluate((storageKey) => {
                const stored = window.sessionStorage.getItem(storageKey);
                return stored ? JSON.parse(stored) : null;
            }, SHORTLIST_STORAGE_KEY);
        }).toEqual([restaurants[0]]);

        // Only the valid, unique restaurant should reach Decide.
        await openDecide(page);

        await expect(
            page.getByText("Orchard Cafe", { exact: true }),
        ).toBeVisible();

        await expect(
            page.getByText("Duplicate Cafe", { exact: true }),
        ).toHaveCount(0);

        await expect(
            page.getByText("Noodle House", { exact: true }),
        ).toHaveCount(0);

        await expect(
            page.getByText(
                "One option added. Add another if you want to run a bracket.",
            ),
        ).toBeVisible();
    });
});
