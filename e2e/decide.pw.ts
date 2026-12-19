import { test, expect, type Page } from "@playwright/test";

async function addOptions(page: Page, options: string[]) {
    const input = page.getByPlaceholder("e.g. Chicken rice");
    const addButton = page.getByRole("button", { name: "Add option" });

    for (const option of options) {
        await input.fill(option);
        await addButton.click();
    }
}

const matchupButtons = (page: Page) =>
    page.getByRole("button").filter({ hasText: "Choose this" });

const winnerHeading = (page: Page, names: string[]) =>
    page.getByRole("heading", {
        name: new RegExp(`^(${names.map(escapeRegExp).join("|")})$`),
    });

function escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test.describe("Decide page", () => {
    test("DEC-01 completes a Quick Pick with one option", async ({ page }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice"]);

        await page.getByRole("button", { name: "Let's go" }).click();

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();
        await expect(
            page.getByRole("heading", { name: "Chicken rice" }),
        ).toBeVisible();
    });

    test("DEC-02 completes a Quick Pick with multiple options", async ({ page }) => {
        const options = ["Chicken rice", "Noodle House", "Pizza Place"];
        await page.goto("/decide");
        await addOptions(page, options);
        await page.getByRole("button", { name: "Let's go" }).click();

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();
        await expect(winnerHeading(page, options)).toBeVisible();
    });

    test("DEC-03 adds multiple options and updates the option count", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice", "Noodle House", "Pizza Place"]);

        for (const option of ["Chicken rice", "Noodle House", "Pizza Place"]) {
            await expect(page.getByText(option, { exact: true })).toBeVisible();
        }
        await expect(page.getByText("3 options ready to go.")).toBeVisible();
    });

    test("DEC-04 rejects duplicate options regardless of letter case", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice", "chicken rice"]);

        await expect(
            page.getByText("Chicken rice", { exact: true }),
        ).toHaveCount(1);
        await expect(
            page.getByText("chicken rice", { exact: true }),
        ).toHaveCount(0);
        await expect(
            page.getByText(
                "One option added. Add another if you want to run a bracket.",
            ),
        ).toBeVisible();
    });

    test("DEC-05 removes an option and updates the remaining count", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice", "Noodle House"]);

        await page.getByRole("button", { name: "Remove Chicken rice" }).click();

        await expect(
            page.getByText("Chicken rice", { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByText("Noodle House", { exact: true })).toBeVisible();
        await expect(
            page.getByText("One option added. Add another if you want to run a bracket."),
        ).toBeVisible();
    });

    test("DEC-06 completes a manual Guided Decision", async ({ page }) => {
        const options = ["Chicken rice", "Noodle House"];
        await page.goto("/decide");
        await addOptions(page, options);
        await page.getByRole("button", { name: "Guided Decision" }).click();

        await expect(
            page.getByRole("button", { name: "Guided Decision" }),
        ).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("button", { name: "Let's go" }).click();
        await expect(
            page.getByRole("heading", { name: "Let's narrow it down." }),
        ).toBeVisible();
        await expect(matchupButtons(page)).toHaveCount(2);
        await matchupButtons(page).first().click();

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();
        await expect(winnerHeading(page, options)).toBeVisible();
    });

    test("DEC-07 advances winners through every round of a multi-round bracket", async ({
        page,
    }) => {
        const options = [
            "Chicken rice",
            "Noodle House",
            "Pizza Place",
            "Sushi Bar",
        ];
        await page.goto("/decide");
        await addOptions(page, options);
        await page.getByRole("button", { name: "Guided Decision" }).click();
        await page.getByRole("button", { name: "Let's go" }).click();

        await expect(
            page.getByRole("heading", { name: "Let's narrow it down." }),
        ).toBeVisible();

        // Four entrants require two first-round winners and one final decision.
        for (let decision = 0; decision < 3; decision += 1) {
            await expect(matchupButtons(page)).toHaveCount(2);
            await matchupButtons(page).first().click();
        }

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();
        await expect(winnerHeading(page, options)).toBeVisible();
    });

    test("DEC-08 undoes a decision and restores the previous matchup", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, [
            "Chicken rice",
            "Noodle House",
            "Pizza Place",
            "Sushi Bar",
        ]);
        await page.getByRole("button", { name: "Guided Decision" }).click();
        await page.getByRole("button", { name: "Let's go" }).click();
        await expect(matchupButtons(page)).toHaveCount(2);

        const beforeUndo = await matchupButtons(page).allTextContents();
        await matchupButtons(page).first().click();

        const undoButton = page.getByRole("button", {
            name: /Undo previous decision/,
        });
        await expect(undoButton).toBeVisible();
        await undoButton.click();

        await expect(matchupButtons(page)).toHaveCount(2);
        await expect(matchupButtons(page).first()).toContainText(
            beforeUndo[0].replace(/\s+/g, " ").trim(),
        );
        await expect(
            page.getByRole("button", { name: /Undo previous decision/ }),
        ).toHaveCount(0);
    });

    test("DEC-09 keeps Guided Decision disabled until at least two options exist", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice"]);
        await page.getByRole("button", { name: "Guided Decision" }).click();

        await expect(
            page.getByRole("button", { name: "Let's go" }),
        ).toBeDisabled();
        await expect(
            page.getByText("Add at least two options to start a bracket."),
        ).toBeVisible();

        await addOptions(page, ["Noodle House"]);
        await expect(
            page.getByRole("button", { name: "Let's go" }),
        ).toBeEnabled();
    });

    test("DEC-10 returns from the result screen without losing the options", async ({
        page,
    }) => {
        await page.goto("/decide");
        await addOptions(page, ["Chicken rice", "Noodle House"]);
        await page.getByRole("button", { name: "Let's go" }).click();
        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();

        await page.getByRole("button", { name: "Back to options" }).click();
        await expect(
            page.getByRole("heading", { name: "What are you considering?" }),
        ).toBeVisible();
        await expect(page.getByText("Chicken rice", { exact: true })).toBeVisible();
        await expect(page.getByText("Noodle House", { exact: true })).toBeVisible();
        await expect(page.getByText("2 options ready to go.")).toBeVisible();
    });

    test("DEC-11 keeps Guided Decision disabled when the list is empty", async ({
        page,
    }) => {
        await page.goto("/decide");
        await page.getByRole("button", { name: "Guided Decision" }).click();

        await expect(
            page.getByText(
                "Your list is empty. Add a few options to get started.",
            ),
        ).toBeVisible();
        await expect(
            page.getByText("Start by adding your first option."),
        ).toBeVisible();
        await expect(
            page.getByRole("button", { name: "Let's go" }),
        ).toBeDisabled();
    });

    test("DEC-12 completes a Guided Decision bracket with an odd number of options", async ({
        page,
    }) => {
        const options = ["Chicken rice", "Noodle House", "Pizza Place"];
        await page.goto("/decide");
        await addOptions(page, options);
        await page.getByRole("button", { name: "Guided Decision" }).click();
        await page.getByRole("button", { name: "Let's go" }).click();

        await expect(
            page.getByRole("heading", { name: "Let's narrow it down." }),
        ).toBeVisible();

        // Three entrants create one first-round bye, so only two choices are needed.
        for (let decision = 0; decision < 2; decision += 1) {
            await expect(matchupButtons(page)).toHaveCount(2);
            await matchupButtons(page).first().click();
        }

        await expect(
            page.getByRole("heading", { name: "It's settled." }),
        ).toBeVisible();
        await expect(winnerHeading(page, options)).toBeVisible();
    });

});