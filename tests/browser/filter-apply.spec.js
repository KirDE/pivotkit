// Moving a field into Filters without editing its pick keeps the saved selection (#1838).
import { expect, openZones, tableRows, test, TEXTS } from "./fixtures.js";
import { mountReport } from "./chart/report.js";

const rows = [{ Place: "A", Sales: 2 }, { Place: "B", Sales: 4 }, { Place: "C", Sales: 8 }];

for (const { name, items, not, limit } of [
    { name: "an exclusion beyond the last listed value", items: ["C"], not: true, limit: 2 },
    { name: "an inclusion that also applies to future data", items: ["A", "B"], not: false, limit: 3 }
]) {
    test(`Add to Filters keeps ${name} when the pick is untouched`, async ({ page }) => {
        await page.goto("pages/host.html");
        const pick = { field: "Place", type: "in", items, not, blanks: "include" };
        const view = { rows: ["Place"], values: [{ field: "Sales", agg: "sum" }], filters: [pick] };
        await mountReport(page, { id: "picks", rows, view, height: 810, props: { limits: { items: limit } } });
        const scope = page.locator("#picks");
        await openZones(scope);
        await expect.poll(() => tableRows(scope)).toEqual([["A", "2"], ["B", "4"], [TEXTS.core.grandTotal, "6"]]);
        await scope.getByTestId("field-menu-Place").click();
        await page.getByTestId("field-filter-Place").click();
        await page.getByTestId("filter-apply").click();
        await expect(scope.locator('[data-zone="filters"] [data-chip="Place"]')).toBeVisible();
        const moved = await page.evaluate(() => window.__views.at(-1));
        expect(moved.filters).toEqual([pick]);
        await expect.poll(() => tableRows(scope)).toEqual([[TEXTS.core.grandTotal, "6"]]);
        await page.evaluate((data) => window.__rerender({ data }), [rows[0], { Place: "B", Sales: 5 }, rows[2], { Place: "D", Sales: 16 }]);
        await expect.poll(() => tableRows(scope)).toEqual([[TEXTS.core.grandTotal, not ? "23" : "7"]]);
    });
}
for (const [edit, total] of [["unchanged", "2"], ["A", "8"], ["", "10"]]) {
    test(`Add to Filters preserves the second rule when the first is ${edit || "cleared"}`, async ({ page }) => {
        await page.goto("pages/host.html");
        const filters = ["C", "B"].map((value) => ({ field: "Place", type: "text", op: "contains", not: true, value }));
        const view = { rows: ["Place"], values: [{ field: "Sales", agg: "sum" }], filters };
        await mountReport(page, { id: "rules", rows, view, height: 810 });
        const scope = page.locator("#rules");
        await openZones(scope);
        await scope.getByTestId("field-menu-Place").click();
        await page.getByTestId("field-filter-Place").click();
        const text = page.getByTestId("filter-condition-text");
        await expect(text).toHaveValue("C");
        if (edit !== "unchanged") await text.fill(edit);
        await page.getByTestId("filter-apply").click();
        await expect.poll(() => tableRows(scope)).toEqual([[TEXTS.core.grandTotal, total]]);
        const moved = await page.evaluate(() => window.__views.at(-1));
        expect(moved.filters.map((f) => f.value)).toEqual(edit === "" ? ["B"] : [edit === "unchanged" ? "C" : "A", "B"]);
    });
}

for (const edit of ["", "A"]) {
    test(`clearing a name rule ${edit ? "and replacing it " : ""}keeps the other rule`, async ({ page }) => {
        await page.goto("pages/host.html");
        const filters = ["C", "B"].map((value) => ({ field: "Place", type: "text", op: "contains", not: true, value }));
        await mountReport(page, { id: "saved", rows, view: { values: [{ field: "Sales", agg: "sum" }], filters }, height: 810 });
        const scope = page.locator("#saved");
        await openZones(scope);
        await scope.getByTestId("field-menu-Place").click();
        await page.getByTestId("field-filter-Place").click();
        const menu = page.locator(".pk-filter-popover");
        await menu.getByTestId("clear-input").click();
        await expect.poll(() => tableRows(scope)).toEqual([[TEXTS.core.grandTotal, "10"]]);
        if (edit) await menu.getByTestId("filter-condition-text").fill(edit);
        await menu.getByTestId("filter-apply").click();
        await expect(menu).toHaveCount(0);
        const changed = await page.evaluate(() => window.__views.at(-1));
        expect(changed.filters.map((f) => f.value)).toEqual(edit ? [edit, "B"] : ["B"]);
        expect(await tableRows(scope)).toEqual([[TEXTS.core.grandTotal, edit ? "8" : "10"]]);
        await scope.getByTestId("field-menu-Place").click();
        await page.getByTestId("field-filter-Place").click();
        await expect(menu.getByTestId("filter-condition-text")).toHaveValue(edit || "B");
    });
}
