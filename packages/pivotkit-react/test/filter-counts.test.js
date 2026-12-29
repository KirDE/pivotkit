// Counts next to the rules in the Filter level: reuse a list only when it answers the same question.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encode, fieldItems, normalize } from "pivotkit-core";
import { quickChoice, ruleItems, ruleKind, setQuickRange, setRule } from "../src/menu-ops.js";
import { filtersOf, groupField } from "../src/view-ops.js";
import { SALES } from "../../../tests/pivot-fixtures.js";

const data = encode(SALES);
const norm = (view) => normalize(view, data).view;
const YEAR = "Year";
const byYear = norm(groupField(norm({ rows: ["Date"] }), "Date", "year", { name: YEAR }).view);

test("one item rule reuses the list even with picks, totals and filters on other fields", () => {
    const text = { field: "Region", type: "text", op: "contains", value: "o" };
    const by = { field: "Units", agg: "sum" };
    const total = { field: "Region", type: "value", by, op: ">", value: 4 };
    const pick = { field: "Region", type: "in", items: ["North"] };
    const view = norm({ rows: ["Region"], values: [by], filters: [text, total, pick, { field: "Price", type: "blank" }] });
    const rules = filtersOf(view, "Region", ["text"]);
    for (const limit of [1, 3]) {
        const { items } = fieldItems(data, "Region", { view, limits: { items: limit } });
        const result = ruleItems(view, "Region", rules, [], items, () => assert.fail("listed the items again"));
        assert.equal(result.counts.get(rules[0]), limit === 1 ? 1 : 2);
    }
});

test("a second item rule or a loaded blank filter must leave each rule's own count intact", () => {
    const text = { field: "Region", type: "text", op: "contains", value: "o" };
    const second = { ...text, op: "beginsWith", value: "W" };
    for (const extra of [second, { field: "Region", type: "blank" }]) {
        const view = norm({ rows: ["Region"], filters: [text, extra] });
        const rules = filtersOf(view, "Region", ["text"]);
        const list = (filters) => fieldItems(data, "Region", { view: { ...view, filters } }).items;
        const items = list(view.filters);
        assert.ok(items.every((i) => !i.kept));
        const { counts } = ruleItems(view, "Region", rules, [], items, list);
        assert.deepEqual([...counts.values()], extra === second ? [2, 1] : [2]);
    }
});

test("a quick choice and a rule on the years count independently", () => {
    const range = setQuickRange(byYear, YEAR, { unit: "year", count: 1, anchor: "latest" });
    const view = norm(setRule(range, YEAR, null, { field: YEAR, type: "compare", op: "<", value: 2026 }));
    const quick = quickChoice(view, YEAR, ruleKind(data, view, YEAR)).filters;
    const rules = filtersOf(view, YEAR, ["compare"]);
    const list = (filters) => fieldItems(data, YEAR, { view: { ...view, filters } }).items;
    const items = list(view.filters);
    const kept = (list) => list.filter((i) => i.kept).map((i) => i.value);
    assert.deepEqual(kept(items), []);
    const { counts, choice, itemRules } = ruleItems(view, YEAR, rules, quick, items, list);
    assert.equal(itemRules, 1);
    assert.equal(counts.get(rules[0]), 1);
    assert.deepEqual(kept(choice), [2026]);
    assert.equal(ruleItems(range, YEAR, [], quick, choice, () => assert.fail("listed the years again")).choice, choice);
});

test("a loaded blank rule also counts separately from the quick choice (#1716)", () => {
    const filters = [
        { field: "Date", type: "blank" },
        { field: "Date", type: "relative", unit: "year", count: 1, anchor: "latest", blanks: "include" }
    ];
    const view = norm({ rows: ["Date"], filters });
    const quick = quickChoice(view, "Date", ruleKind(data, view, "Date")).filters;
    const list = (filters) => fieldItems(data, "Date", { view: { ...view, filters } }).items;
    const items = list(view.filters);
    const { choice, itemRules } = ruleItems(view, "Date", [], quick, items, list);
    assert.equal(itemRules, 1);
    assert.ok(items.every((i) => !i.kept));
    assert.ok(choice.some((i) => i.kept));
    assert.ok(choice.some((i) => !i.kept));
});
