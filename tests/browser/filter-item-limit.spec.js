// A field can have more values than the host allows in a filter (#1836).
import { chipMenu, expect, openRules, openZones, tableRows, test, TEXTS, textOf } from "./fixtures.js";
import { mountReport } from "./chart/report.js";

const rows = [{ Place: "A", Sales: 2 }, { Place: "B", Sales: 4 }, { Place: "C", Sales: 8 }];

async function report(page, items, filters = []) {
    await page.goto("pages/host.html");
    await mountReport(page, { id: "limited", rows, view: { rows: ["Place"], filters, values: [{ field: "Sales", agg: "sum" }] }, height: 810, props: { limits: { items } } });
    const scope = page.locator("#limited");
    await openZones(scope);
    return scope;
}

test("an incomplete list says so and keeps individual checkboxes, with no count for the whole field", async ({ page }) => {
    const scope = await report(page, 2);
    await chipMenu(page, "Place", "filter");
    const menu = page.locator(".pk-chip-menu");
    await expect(menu.locator(".pk-value-label")).toHaveText(["A", "B"]);
    await expect(menu.locator(".pk-only")).toHaveCount(0);
    await expect(menu.getByTestId("select-none")).toBeDisabled();
    const picks = menu.getByTestId("section-picks");
    await expect(picks).toHaveText(TEXTS.pickItems);
    await expect(menu.getByTestId("filter-summary-head")).toHaveText(TEXTS.partialList);
    await menu.getByRole("checkbox", { name: /^B/ }).uncheck();
    await expect.poll(() => tableRows(scope)).toEqual([["A", "2"], ["C", "8"], [TEXTS.core.grandTotal, "10"]]);
    await expect(picks).toHaveText(TEXTS.pickItems);
    await menu.getByTestId("level-back").click();
    await expect(menu.getByTestId("topic-state-filter")).toHaveText(`● ${TEXTS.stateFiltered}`);
    await expect(scope.locator('[data-chip="Place"] .pk-badge-text')).toHaveCount(0);
});

test("Add to Filters also identifies an incomplete list before Apply", async ({ page }) => {
    const scope = await report(page, 2);
    await scope.getByTestId("field-menu-Place").click();
    await page.getByTestId("field-filter-Place").click();
    const menu = page.locator(".pk-filter-popover");
    await expect(menu.getByTestId("filter-selected")).toHaveText(TEXTS.partialList);
    await expect(menu.locator(".pk-only")).toHaveCount(0);
    await expect(menu.getByTestId("select-none")).toBeDisabled();
    await menu.getByRole("checkbox", { name: /^B/ }).uncheck();
    await menu.getByTestId("filter-apply").click();
    await expect.poll(() => tableRows(scope)).toEqual([[TEXTS.core.grandTotal, "10"]]);
});

test("a rule can keep just the unlisted value without saying that it keeps none", async ({ page }) => {
    const scope = await report(page, 2);
    await chipMenu(page, "Place", "filter");
    const menu = page.locator(".pk-chip-menu");
    await openRules(menu);
    await menu.getByTestId("rule-add-name").click();
    await expect(menu.getByTestId("rule-result")).toHaveText(TEXTS.ruleIncomplete);
    await menu.getByTestId("filter-condition-text").fill("C");
    await expect.poll(() => tableRows(scope)).toEqual([["C", "8"], [TEXTS.core.grandTotal, "8"]]);
    await expect(menu.getByTestId("rule")).toBeVisible();
    await expect(menu.getByTestId("rule-result")).toHaveCount(0);
});

test("a pick beyond the end of the list can still be cleared", async ({ page }) => {
    const scope = await report(page, 2, [{ field: "Place", type: "in", items: ["C"], not: true }]);
    await chipMenu(page, "Place", "filter");
    const menu = page.locator(".pk-chip-menu");
    await expect.poll(() => tableRows(scope)).toEqual([["A", "2"], ["B", "4"], [TEXTS.core.grandTotal, "6"]]);
    await expect(menu.getByTestId("filter-reset")).toBeEnabled();
    await menu.getByTestId("filter-clear-picks").click();
    await expect.poll(() => tableRows(scope)).toEqual([["A", "2"], ["B", "4"], ["C", "8"], [TEXTS.core.grandTotal, "14"]]);
    await expect(menu.getByTestId("filter-clear-picks")).toBeDisabled();
});

test("Only still keeps one value when the field fits the limit exactly", async ({ page }) => {
    const scope = await report(page, 3);
    await chipMenu(page, "Place", "filter");
    const menu = page.locator(".pk-chip-menu");
    await expect(menu.getByTestId("select-none")).toBeEnabled();
    await expect(menu.getByTestId("section-picks")).toContainText(textOf("picksAll", { total: 3 }));
    const first = menu.locator(".pk-value").first();
    await first.hover();
    await first.locator(".pk-only").click();
    await expect.poll(() => tableRows(scope)).toEqual([["A", "2"], [TEXTS.core.grandTotal, "2"]]);
});
