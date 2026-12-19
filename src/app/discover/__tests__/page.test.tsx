
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";

import DiscoverPage from "../page";

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        push: vi.fn(),
        replace: vi.fn(),
        refresh: vi.fn(),
        back: vi.fn(),
        forward: vi.fn(),
        prefetch: vi.fn(),
    }),
}));

vi.mock("next/dynamic", () => ({
    default: () => function MockDynamicComponent() {
        return null;
    },
}));

const SHORTLIST_STORAGE_KEY = "whattheate:discover-shortlist:v1";
const DECIDE_IMPORT_STORAGE_KEY = "whattheate:decide-import:v1";

const savedRestaurant = {
    id: "restaurant-1",
    name: "Orchard Cafe",
    category: "cafe",
    location: {
        latitude: 1.304,
        longitude: 103.831,
    },
    distanceMeters: 450,
    cuisine: ["Cafe"],
    address: "Orchard Road",
    openingHours: null,
    website: null,
};

const mockDiscoverResponse = {
    success: true,
    data: {
        search: {
            location: {
                latitude: 1.304,
                longitude: 103.831,
            },
            radius: 1500,
            resultCount: 1,
        },
        restaurants: [savedRestaurant],
        providers: {
            osm: "success",
            onemap: "skipped",
        },
    },
};

describe("Discover page integration", () => {
    beforeEach(() => {
        window.sessionStorage.clear();
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
        vi.unstubAllGlobals();
    });

    it("restores the shortlist from sessionStorage on mount", async () => {
        window.sessionStorage.setItem(
            SHORTLIST_STORAGE_KEY,
            JSON.stringify([savedRestaurant]),
        );

        render(<DiscoverPage />);

        expect(
            await screen.findByRole("heading", {
                name: "Your shortlist",
            }),
        ).toBeInTheDocument();

        expect(screen.getByText("Orchard Cafe")).toBeInTheDocument();

        expect(
            screen.getByText("1 place saved across your searches."),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Remove Orchard Cafe from shortlist",
            }),
        ).toBeInTheDocument();
    });

    it("discards malformed shortlist entries but keeps valid restaurants", async () => {
        window.sessionStorage.setItem(
            SHORTLIST_STORAGE_KEY,
            JSON.stringify([
                savedRestaurant,
                null,
                { ...savedRestaurant, id: "", name: "Invalid restaurant" },
                { ...savedRestaurant, id: "restaurant-2", distanceMeters: -10 },
            ]),
        );

        render(<DiscoverPage />);

        expect(
            await screen.findByRole("heading", { name: "Your shortlist" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Orchard Cafe")).toBeInTheDocument();
        expect(screen.getByText("1 place saved across your searches.")).toBeInTheDocument();
        expect(screen.queryByText("Invalid restaurant")).not.toBeInTheDocument();

        await waitFor(() => {
            expect(
                JSON.parse(
                    window.sessionStorage.getItem(SHORTLIST_STORAGE_KEY) ?? "null",
                ),
            ).toEqual([savedRestaurant]);
        });
    });

    it("recovers from corrupted shortlist JSON and replaces it with an empty list", async () => {
        window.sessionStorage.setItem(SHORTLIST_STORAGE_KEY, "{broken-json");

        render(<DiscoverPage />);

        await waitFor(() => {
            expect(
                screen.queryByRole("heading", { name: "Your shortlist" }),
            ).not.toBeInTheDocument();
            expect(
                window.sessionStorage.getItem(SHORTLIST_STORAGE_KEY),
            ).toBe("[]");
        });
    });

    it("recovers from a valid JSON value that is not an array", async () => {
        window.sessionStorage.setItem(
            SHORTLIST_STORAGE_KEY,
            JSON.stringify({ restaurant: savedRestaurant }),
        );

        render(<DiscoverPage />);

        await waitFor(() => {
            expect(
                window.sessionStorage.getItem(SHORTLIST_STORAGE_KEY),
            ).toBe("[]");
        });
    });

    it("adds a restaurant to the shortlist and persists it", async () => {
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                getCurrentPosition: vi.fn((success) => {
                    success({
                        coords: {
                            latitude: 1.304,
                            longitude: 103.831,
                        },
                    });
                }),
            },
        });

        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => mockDiscoverResponse,
            }),
        );

        render(<DiscoverPage />);

        fireEvent.click(
            screen.getByRole("button", {
                name: /use my location/i,
            }),
        );

        expect(
            await screen.findByText(/current gps location/i),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: /^search/i,
            }),
        );

        const addButton = await screen.findByRole("button", {
            name: "+ Add to shortlist",
        });

        fireEvent.click(addButton);

        expect(
            await screen.findByRole("heading", {
                name: "Your shortlist",
            }),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "✓ Added to shortlist",
            }),
        ).toHaveAttribute("aria-pressed", "true");

        await waitFor(() => {
            const stored = window.sessionStorage.getItem(
                SHORTLIST_STORAGE_KEY,
            );

            expect(stored).not.toBeNull();

            expect(JSON.parse(stored!)).toEqual([
                savedRestaurant,
            ]);
        });
    });


    it("removes a restaurant from the shortlist and updates sessionStorage", async () => {
        window.sessionStorage.setItem(
            SHORTLIST_STORAGE_KEY,
            JSON.stringify([savedRestaurant]),
        );

        render(<DiscoverPage />);

        const removeButton = await screen.findByRole("button", {
            name: "Remove Orchard Cafe from shortlist",
        });

        fireEvent.click(removeButton);

        await waitFor(() => {
            expect(
                screen.queryByRole("heading", {
                    name: "Your shortlist",
                }),
            ).not.toBeInTheDocument();

            const stored = window.sessionStorage.getItem(
                SHORTLIST_STORAGE_KEY,
            );

            expect(stored).not.toBeNull();
            expect(JSON.parse(stored!)).toEqual([]);
        });
    });


    it("saves the shortlist as a Decide import payload", async () => {
        window.sessionStorage.setItem(
            SHORTLIST_STORAGE_KEY,
            JSON.stringify([savedRestaurant]),
        );

        render(<DiscoverPage />);

        const decideButton = await screen.findByRole("button", {
            name: /decide where to eat/i,
        });

        fireEvent.click(decideButton);

        await waitFor(() => {
            const stored = window.sessionStorage.getItem(
                DECIDE_IMPORT_STORAGE_KEY,
            );

            expect(stored).not.toBeNull();

            expect(JSON.parse(stored!)).toEqual({
                version: 1,
                options: [
                    {
                        id: "restaurant-1",
                        name: "Orchard Cafe",
                    },
                ],
            });
        });
    });
});
