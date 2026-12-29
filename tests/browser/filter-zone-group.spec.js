// A date in the Filters zone is grouped from its chip's menu (#100): Group offers the units, a unit
// puts the grouping in the date's place among the Filters, and its Filter level then lists those
// units' items (years, months), English and German.
import { encodeViewLink } from "pivotkit-core/link";
import { fill } from "../../packages/pivotkit-react/src/labels.js";
import { de as menuDe } from "../../packages/pivotkit-react/src/menu-labels-de.js";
import { de } from "../../packages/pivotkit-react/src/labels-de.js";
import { chipMenu, expect, test, TEXTS } from "./fixtures.js";

/** The sales data with Month and Product in Filters, Region in Rows. */
const VIEW = { rows: ["Region"], filters: [{ field: "Product", type: "in", items: [], not: true }, { field: "Month", type: "in", items: [], not: true }], values: [{ field: "Revenue", agg: "sum" }] };
const filterChips = (page) => page.locator('[data-zone="filters"] .pk-chip').evaluateAll((els) => els.map((e) => e.getAttribute("data-chip")));

for (const [lang, labels, menuTexts] of [["en", TEXTS, TEXTS], ["de", de, menuDe]]) {
    const grouped = fill(labels.derivedName, { field: "Month", unit: labels.unitInName.year });
    test(`${lang}: a date in Filters is grouped from its menu and keeps its place`, async ({ page }) => {
        await page.goto(`?data=sales&lang=${lang}&empty#pivot-playground=${encodeViewLink(VIEW)}`);
        await expect(page.getByTestId("pivot-table")).toBeVisible();
        expect(await filterChips(page)).toEqual(["Product", "Month"]);
        await chipMenu(page, "Month");
        const menu = page.locator(".pk-chip-menu");
        await expect(menu.getByTestId("topic-group")).toContainText(menuTexts.groupTopic);
        await menu.getByTestId("topic-group").click();
        await menu.getByRole("menuitemradio", { name: new RegExp(`^${RegExp.escape(labels.units.year)}\\b`) }).click();
        // the menu closes: the grouping is another chip, in the date's place
        await expect(page.locator(".pk-chip-menu")).toHaveCount(0);
        expect(await filterChips(page)).toEqual(["Product", grouped]);
        // its Filter level lists the years
        await chipMenu(page, grouped, "filter");
        await expect(page.locator(".pk-chip-menu .pk-values")).toContainText("2025");
        await page.keyboard.press("Escape");
        await page.keyboard.press("Escape");
        // Undo brings the date back, in its place
        await page.getByTestId("undo").click();
        expect(await filterChips(page)).toEqual(["Product", "Month"]);
    });
}

// #1299: a chip in Filters names what it keeps when that is short, else how many of how many; a
// filter that keeps everything says so. A click still opens its menu.
test("a chip in Filters says what it keeps: its items when short, else how many, all when nothing is filtered", async ({ page }) => {
    const view = {
        rows: ["Region"],
        filters: [
            { field: "Channel", type: "in", items: ["Direct"] },
            { field: "Product", type: "in", items: ["Gateway", "Sensor kit"] },
            { field: "Country", type: "in", items: ["Norway", "Sweden", "Denmark", "Spain"] },
            { field: "Category", type: "in", items: [], not: true, blanks: "include" }
        ],
        values: [{ field: "Revenue", agg: "sum" }]
    };
    for (const [lang, labels] of [["en", TEXTS], ["de", de]]) {
        const kept = (field, items) => fill(labels.filterKept, { field, items });
        const country = kept("Country", fill(labels.filterSummary, { shown: 4, total: 15 }));
        const channel = kept("Channel", "Direct");
        const category = kept("Category", labels.filterKeptAll);
        await page.goto(`?data=sales&lang=${lang}#pivot-playground=${encodeViewLink(view)}`);
        await page.locator('[data-testid="pivot-table"]').waitFor();
        const chip = (field) => page.getByTestId(`chip-menu-${field}`);
        await expect(chip("Channel")).toHaveText(channel);
        await expect(chip("Product")).toHaveText(kept("Product", "Gateway, Sensor kit"));
        await expect(chip("Country")).toHaveText(country);
        await expect(chip("Category")).toHaveText(category);
        // the whole of it is the chip's name too, with its state: the short text does not say it filters
        await expect(chip("Channel")).toHaveAccessibleName(`${channel}, ${labels.stateFiltered}`);
        await expect(chip("Country")).toHaveAccessibleName(`${country}, ${labels.stateFiltered}`);
        await expect(chip("Category")).toHaveAccessibleName(category);
        // on a desktop's narrow Filters shelf the field's name gives way: a count and "all" stay whole
        const cut = await page.locator('[data-zone="filters"] .pk-chip-kept-whole').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
        expect(cut).toEqual([]);
    }
    // a click opens the field's menu, as before
    await page.getByTestId("chip-menu-Channel").click();
    await expect(page.getByTestId("topic-filter")).toBeVisible();
});
