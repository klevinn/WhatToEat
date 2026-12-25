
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
    render,
    screen,
    fireEvent,
} from "@testing-library/react";

import DecidePage from "../page";

const DECIDE_IMPORT_STORAGE_KEY = "whattheate:decide-import:v1";

const importPayload = {
    version: 1,
    options: [
        {
            id: "restaurant-1",
            name: "Orchard Cafe",
        },
        {
            id: "restaurant-2",
            name: "Noodle House",
        },
    ],
};

describe("Decide page integration", () => {
    beforeEach(() => {
        window.sessionStorage.clear();
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    it("imports options from sessionStorage and removes the one-time payload", async () => {
        window.sessionStorage.setItem(
            DECIDE_IMPORT_STORAGE_KEY,
            JSON.stringify(importPayload),
        );

        render(<DecidePage />);

        expect(
            await screen.findByText("Orchard Cafe"),
        ).toBeInTheDocument();

        expect(
            screen.getByText("Noodle House"),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Remove Orchard Cafe",
            }),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Remove Noodle House",
            }),
        ).toBeInTheDocument();

        expect(
            window.sessionStorage.getItem(
                DECIDE_IMPORT_STORAGE_KEY,
            ),
        ).toBeNull();
    });

    it("ignores duplicate imported names regardless of capitalisation", async () => {
        window.sessionStorage.setItem(
            DECIDE_IMPORT_STORAGE_KEY,
            JSON.stringify({
                version: 1,
                options: [
                    { id: "restaurant-1", name: "Orchard Cafe" },
                    { id: "restaurant-2", name: "orchard cafe" },
                    { id: "restaurant-3", name: "Noodle House" },
                ],
            }),
        );

        render(<DecidePage />);

        expect(
            await screen.findByText("Orchard Cafe"),
        ).toBeInTheDocument();

        expect(screen.getByText("Noodle House")).toBeInTheDocument();

        expect(screen.queryByText("orchard cafe")).not.toBeInTheDocument();

        expect(
            screen.getByText("2 options ready to go."),
        ).toBeInTheDocument();
    });


    it("allows manual options to coexist with imported options", async () => {
        window.sessionStorage.setItem(
            DECIDE_IMPORT_STORAGE_KEY,
            JSON.stringify(importPayload),
        );

        render(<DecidePage />);

        expect(
            await screen.findByText("Orchard Cafe"),
        ).toBeInTheDocument();

        const input = screen.getByPlaceholderText("e.g. Chicken rice");

        fireEvent.change(input, {
            target: { value: "Chicken Rice" },
        });

        fireEvent.click(
            screen.getByRole("button", {
                name: "Add option",
            }),
        );

        expect(screen.getByText("Orchard Cafe")).toBeInTheDocument();
        expect(screen.getByText("Noodle House")).toBeInTheDocument();
        expect(screen.getByText("Chicken Rice")).toBeInTheDocument();

        expect(
            screen.getByText("3 options ready to go."),
        ).toBeInTheDocument();
    });

    it("remains usable when sessionStorage access throws", async () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("Storage blocked");
        });
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
            throw new Error("Storage blocked");
        });

        render(<DecidePage />);

        expect(
            await screen.findByText("Start by adding your first option."),
        ).toBeInTheDocument();

        expect(screen.getByText("Your list is empty. Add a few options to get started."))
            .toBeInTheDocument();
    });
});
