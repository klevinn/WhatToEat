
import { test, expect, type Page } from "@playwright/test";

const gpsLocation = { latitude: 1.304, longitude: 103.831 };

const restaurant = {
    id: "restaurant-1",
    name: "Orchard Cafe",
    category: "cafe",
    location: gpsLocation,
    distanceMeters: 450,
    cuisine: ["Cafe"],
    address: "Orchard Road",
    openingHours: null,
    website: null,
};

async function mockDiscoverApi(page: Page) {
    await page.route("**/api/discover", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                success: true,
                data: {
                    search: {
                        location: gpsLocation,
                        radius: 1500,
                        resultCount: 1,
                    },
                    restaurants: [restaurant],
                    providers: {
                        osm: "success",
                        onemap: "skipped",
                    },
                },
            }),
        });
    });
}

async function discoverRestaurant(page: Page) {
    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation(gpsLocation);
    await mockDiscoverApi(page);

    await page.goto("/discover");

    await page.getByRole("button", { name: /Use my location/ }).click();

    await expect(
        page.getByText("Location selected: Current GPS location"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Search" }).click();

    await expect(
        page.getByRole("heading", { name: "Orchard Cafe" }),
    ).toBeVisible();
}

test.describe("Browser and usability", () => {
    test("UX-01 supports direct navigation to Discover", async ({ page }) => {
        await page.goto("/discover");

        await expect(page).toHaveURL(/\/discover$/);

        await expect(
            page.getByRole("heading", { name: /Find somewhere to eat\./ }),
        ).toBeVisible();

        await expect(
            page.getByRole("button", { name: "Search" }),
        ).toBeVisible();
    });

    test("UX-02 supports direct navigation to Decide", async ({ page }) => {
        await page.goto("/decide");

        await expect(page).toHaveURL(/\/decide$/);

        await expect(
            page.getByRole("heading", {
                name: /Let's figure out what to eat\./,
            }),
        ).toBeVisible();

        await expect(
            page.getByPlaceholder("e.g. Chicken rice"),
        ).toBeVisible();
    });

    test("UX-03 keeps the main Discover controls usable on a mobile viewport", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });

        await discoverRestaurant(page);

        await expect(
            page.getByRole("button", { name: "Search" }),
        ).toBeVisible();

        await expect(
            page.getByRole("combobox", { name: "Search radius" }),
        ).toBeVisible();

        await expect(
            page.getByRole("button", { name: "List", exact: true }),
        ).toBeVisible();

        await expect(
            page.getByRole("button", { name: "Map", exact: true }),
        ).toBeVisible();

        await page.getByRole("button", { name: "Map", exact: true }).click();

        await expect(
            page.getByRole("button", { name: "Map", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");

        await page.getByRole("button", { name: "List", exact: true }).click();

        await expect(
            page.getByRole("button", { name: "List", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");

        await page.getByRole("button", { name: "+ Add to shortlist" }).click();

        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();
    });

    test("UX-04 browser back navigation returns from Decide to Discover", async ({
        page,
    }) => {
        await discoverRestaurant(page);

        await page.getByRole("button", { name: "+ Add to shortlist" }).click();

        await page.getByRole("button", { name: /Decide where to eat/ }).click();

        await expect(page).toHaveURL(/\/decide$/);

        await page.goBack();

        await expect(page).toHaveURL(/\/discover$/);

        await expect(
            page.getByText("1 place saved across your searches."),
        ).toBeVisible();
    });

    test("UX-05 completes a Discover-to-Decide journey without uncaught page errors", async ({
        page,
    }) => {
        const pageErrors: string[] = [];

        page.on("pageerror", (error) => pageErrors.push(error.message));

        await discoverRestaurant(page);

        await page.getByRole("button", { name: "+ Add to shortlist" }).click();

        await page.getByRole("button", { name: /Decide where to eat/ }).click();

        await expect(page).toHaveURL(/\/decide$/);

        await page.getByRole("button", { name: "Let's go" }).click();

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();

        await expect(pageErrors).toEqual([]);
    });
});
