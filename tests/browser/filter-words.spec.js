// The words of filtering in plain language (#595, #177): the condition on the names in a field's
// filter says what it does, the count of the values says when nothing is filtered yet, and the buttons
// that add a rule follow one pattern, "Filter by …", in English and German.
import { encodeViewLink } from "pivotkit-core/link";
import { TEXTS, chipMenu, expect, openRules, test, textOf } from "./fixtures.js";
import { fill } from "../../packages/pivotkit-react/src/labels.js";
import { de as firstDe } from "../../packages/pivotkit-react/src/labels-de.js";
import { de as menuDe } from "../../packages/pivotkit-react/src/menu-labels-de.js";

/** A grouping of a date in Rows: its Filter level offers all three kinds of rule. */
const YEAR = "Released by year";
const byYear = { derived: [{ name: YEAR, field: "Released", by: "year" }], rows: [YEAR], values: [{ agg: "count" }] };

for (const [lang, t] of [["en", TEXTS], ["de", { ...firstDe, ...menuDe }]]) {
    test(`${lang}: a field's filter says when it keeps every value, and its condition on the names in plain words`, async ({ page }) => {
        await page.goto(`?data=sales&lang=${lang}`);
        await page.getByTestId("field-menu-Channel").click();
        await page.getByTestId("field-filter-Channel").click();
        const form = page.locator(".pk-filter");
        await expect(form.locator(".pk-condition legend")).toHaveText(t.condition);
        await expect(form.locator(".pk-condition select option").first()).toHaveText(t.conditionNone);
        const all = fill(t.selectedAll, { count: 3 });
        // every value ticked, no condition: nothing is filtered yet
        await expect(form.getByTestId("filter-selected")).toHaveText(all);
        await form.locator(".pk-values input[type=checkbox]").first().uncheck();
        await expect(form.getByTestId("filter-selected")).toHaveText(fill(t.selected, { count: 2 }));
        await form.locator(".pk-values input[type=checkbox]").first().check();
        await expect(form.getByTestId("filter-selected")).toHaveText(all);
        // a condition without its text filters nothing yet; with a text it does, and the count says
        // only how many are ticked
        await form.locator(".pk-condition select").selectOption("contains");
        await expect(form.getByTestId("filter-selected")).toHaveText(all);
        await form.getByTestId("filter-condition-text").fill("e");
        await expect(form.getByTestId("filter-selected")).toHaveText(fill(t.selected, { count: 3 }));
    });

    test(`${lang}: the buttons that add a rule read "Filter by …"`, async ({ page }) => {
        await page.goto(`?data=endoflife&empty&lang=${lang}#pivot-playground=${encodeViewLink(byYear)}`);
        await chipMenu(page, YEAR, "filter");
        const menu = page.locator(".pk-chip-menu");
        await openRules(menu);
        const item = fill(t.addRuleItem, { field: YEAR });
        // The shared wording of these buttons is itself under test.
        for (const label of [item, t.addRuleTotal, t.addRuleName]) expect(label).toMatch(lang === "de" ? /^Nach .+ filtern$/ : /^Filter by .+$/);
        await expect(menu.getByTestId("rule-add-item")).toHaveText(item);
        await expect(menu.getByTestId("rule-add-total")).toHaveText(t.addRuleTotal);
        // a text field: the rule on its names
        await page.goto(`?data=sales&lang=${lang}`);
        await chipMenu(page, "Region", "filter");
        await openRules(menu);
        await expect(menu.getByTestId("rule-add-name")).toHaveText(t.addRuleName);
        await expect(menu.getByTestId("rule-add-total")).toHaveText(t.addRuleTotal);
    });
}

test("the count does not say nothing is filtered while another rule of the field's filters it", async ({ page }) => {
    // Region in Rows with Top 2: every value ticked, but the top N still filters
    const view = { rows: ["Region"], values: [{ field: "Revenue", agg: "sum" }], filters: [{ field: "Region", type: "top", count: 2 }] };
    await page.goto(`?data=sales&lang=en&empty#pivot-playground=${encodeViewLink(view)}`);
    await page.getByTestId("field-menu-Region").click();
    await page.getByTestId("field-filter-Region").click();
    const form = page.locator(".pk-filter");
    await expect(form.getByTestId("filter-selected")).toHaveText(textOf("selected", { count: 5 }));
    // a condition of spaces only is no condition: it filters nothing
    await form.locator(".pk-condition select").selectOption("contains");
    await form.getByTestId("filter-condition-text").fill("   ");
    await expect(form.getByTestId("filter-selected")).toHaveText(textOf("selected", { count: 5 }));
});
