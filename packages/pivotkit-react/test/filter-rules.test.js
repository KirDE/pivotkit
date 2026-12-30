// Editing rules on items and totals, keeping blanks and grouping fields in Filters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PivotkitError, computePivot, encode, normalize } from "pivotkit-core";
import { belowLimits } from "../src/limits-context.js";
import { fill, plural } from "../src/labels.js";
import {
    QUICK_UNITS, RULES_MAX, RULE_TYPES, conditionKind, filterState, itemTotals, ruleTotals, keepsBlanks, rowsInRange,
    setRuleBlanks, setTopFilter, setLabelFilter, textOn, quickChoice, removeRules, ruleKind, ruleText, setItemFilter,
    setQuickRange, setRule, storedNumberText, setYearsCombined
} from "../src/menu-ops.js";
import { axisTopics, filterZoneTopics, searchEntries, searchHits } from "../src/menu-topics.js";
import { itemRuleText } from "../src/names.js";
import { addField, filterZoneFields, filtersOf, groupField, selectedItems } from "../src/view-ops.js";
import { MENU } from "./helpers.js";
import { data, norm, types, YEAR, byYear } from "./filter-data.js";

test("rules: added, replaced and removed one at a time; Remove the rules keeps the picks and Top items", () => {
    const rule = { field: YEAR, type: "compare", op: ">=", value: 2022 };
    let v = setRule(byYear, YEAR, null, rule);
    v = setRule(v, YEAR, null, { field: YEAR, type: "value", by: { field: null, agg: "count" }, op: ">", value: 0 });
    assert.deepEqual(filtersOf(v, YEAR, RULE_TYPES).map((f) => f.type), ["compare", "value"]);
    const edited = setRule(v, YEAR, rule, { ...rule, op: "<", value: 2025 });
    assert.deepEqual(filtersOf(edited, YEAR, ["compare"]), [{ ...rule, op: "<", value: 2025 }]);
    assert.deepEqual(filtersOf(setRule(v, YEAR, rule, null), YEAR, RULE_TYPES).map((f) => f.type), ["value"]);
    // a rule emptied and typed again goes back before the rule that followed it (#159), not last
    const total = filtersOf(v, YEAR, ["value"])[0];
    const again = setRule(setRule(v, YEAR, rule, null), YEAR, null, { ...rule, value: 2020 }, total);
    assert.deepEqual(filtersOf(again, YEAR, RULE_TYPES).map((f) => f.type), ["compare", "value"]);
    assert.equal(filtersOf(again, YEAR, ["compare"])[0].value, 2020);
    // all rules apply together: the years from 2022 with rows
    const r = computePivot(data, { ...v, values: [{ agg: "count" }] });
    assert.deepEqual(r.rowRoot.children.map((n) => n.key), [2022, 2025]);
    v = setItemFilter(v, YEAR, [2022], [2019, 2022, 2025]);
    v = { ...v, filters: [...v.filters, { field: YEAR, type: "top", count: 1, bottom: false }] };
    assert.deepEqual(filtersOf(removeRules(v, YEAR), YEAR).map((f) => f.type), ["in", "top"]);
    // a field in Filters stays there when its last rule goes
    const zone = addField(norm({}), "Region", "filters");
    const ruled = setRule(zone, "Region", null, { field: "Region", type: "text", op: "contains", value: "o" });
    assert.deepEqual(filtersOf(removeRules(ruled, "Region"), "Region"), [{ field: "Region", type: "in", items: [], not: true, blanks: "include" }]);
    assert.ok(RULES_MAX >= 5);
});

test("the Filters zone's menu: Filter with its state, Group for a date, Name, then Move to (no sort or Top items)", () => {
    const v = setQuickRange(addField(norm({}), "Released", "filters"), "Released", { unit: "year", count: 2 });
    const topics = filterZoneTopics({ view: v, index: 0, field: "Released", types, labels: MENU.en, locale: "en-US", state: { summary: null, rules: ["last 2 years"] }, encoded: data });
    assert.deepEqual(topics.map((t) => t.id), ["filter", "group", "name", "move"]);
    assert.equal(topics[0].state, "last 2 years");
    assert.equal(topics[0].changed, true);
    assert.deepEqual(topics[3].groups[0].choices.map((c) => c.id), ["move-cols", "move-rows", "move-values"]);
    // a text field in Filters: no Group
    const text = filterZoneTopics({ view: addField(norm({}), "Region", "filters"), index: 0, field: "Region", types, labels: MENU.en, locale: "en-US", encoded: data });
    assert.deepEqual(text.map((t) => t.id), ["filter", "name", "move"]);
});

test("a date in Filters is grouped from its menu: the grouping takes its place among the Filters, its filter starts empty", () => {
    let v = addField(addField(addField(norm({ rows: ["Region"] }), "Product", "filters"), "Released", "filters"), "Region", "filters");
    v = setQuickRange(v, "Released", { unit: "year", count: 2 });
    const at = (view) => filterZoneFields(view);
    assert.deepEqual(at(v), ["Product", "Released", "Region"]);
    const group = filterZoneTopics({ view: v, index: 1, field: "Released", types, labels: MENU.en, locale: "en-US", encoded: data }).find((t) => t.id === "group");
    assert.equal(group.title, MENU.en.groupTopic);
    assert.equal(group.state, MENU.en.groupNoneShort);
    const year = group.groups.flatMap((g) => g.choices).find((c) => c.id === "group-year");
    const { view: next, note } = year.change();
    assert.deepEqual(at(next), ["Product", "Released by year", "Region"]);
    assert.deepEqual(filtersOf(next, "Released", RULE_TYPES), []);
    assert.equal(note.step, "group");
    // grouped, its state says the unit, and None takes it back to the date
    const again = filterZoneTopics({ view: next, index: 1, field: "Released by year", types, labels: MENU.en, locale: "en-US", encoded: data }).find((t) => t.id === "group");
    assert.equal(again.state, MENU.en.units.year);
    assert.deepEqual(at(again.groups.flatMap((g) => g.choices).find((c) => c.id === "group-none").change().view), ["Product", "Released", "Region"]);
    // the grouping starts with an empty pick; the filtered date's menu said that it clears the filter
    assert.deepEqual(filtersOf(next, "Released by year").map((f) => [f.type, f.items, f.not]), [["in", [], true]]);
    assert.equal(group.intro.endsWith(MENU.en.groupClearsFilter), true);
});

test("a date in Filters grouped to a grouping the report has already: it goes there, no second chip or pick", () => {
    // Released by year on Rows, filtered to 2025; the raw date in Filters
    let v = addField(norm({ derived: [{ name: "Released by year", field: "Released", by: "year" }], rows: ["Released by year"] }), "Released", "filters");
    v = setItemFilter(v, "Released by year", [2025], [2019, 2022, 2025]);
    const group = filterZoneTopics({ view: v, index: 0, field: "Released", types, labels: MENU.en, locale: "en-US", encoded: data }).find((t) => t.id === "group");
    const { view: next } = group.groups.flatMap((g) => g.choices).find((c) => c.id === "group-year").change();
    assert.deepEqual(filterZoneFields(next), []);
    assert.deepEqual(next.rows, ["Released by year"]);
    assert.deepEqual(next.filters.map((f) => [f.field, f.type]), [["Released by year", "in"]]);
    assert.deepEqual(selectedItems(next, "Released by year", [2019, 2022, 2025]), [2025]);
});

test("a rule on the names says its words as the others do; counts of one have their own words (en, de)", () => {
    const label = { field: "Region", type: "text", op: "contains", value: "linux" };
    assert.equal(itemRuleText(label, MENU.en, "en-US", { timeZone: "UTC", date: false }), "contains “linux”");
    assert.equal(itemRuleText(label, MENU.de, "de-DE", { timeZone: "UTC", date: false }), "enthält „linux“");
    // the chip's words already hold it: the first level does not say it twice
    const v = setRule(norm({ rows: ["Region"] }), "Region", null, label);
    assert.equal(filterState(v, "Region", { summary: null, rules: ["contains “linux”"] }, MENU.en, "en-US"), "contains “linux”");
    assert.equal(filterState(v, "Region", null, MENU.en, "en-US"), "contains “linux”");
    const say = (forms, n, lang) => plural(forms, n, { lang, locale: lang === "de" ? "de-DE" : "en-US" });
    // the quick choices' words around the count and the unit ("Letztes [1] [Jahr]", "Vor den letzten [3] [Monaten]")
    assert.equal(fill(say(MENU.de.relativeMore.last.year, 1, "de"), { count: 1 }), "letztes 1 Jahr");
    assert.equal(fill(say(MENU.de.relativeMore.last.month, 3, "de"), { count: 3 }), "letzte 3 Monate");
    assert.equal(fill(say(MENU.de.relativeMore.before.month, 3, "de"), { count: 3 }), "vor den letzten 3 Monaten");
    assert.equal(fill(say(MENU.en.relativeMore.last.year, 1, "en"), { count: 1 }), "last 1 year");
    // each unit the quick choices offer has its words and its count's name in both languages
    for (const L of [MENU.en, MENU.de]) {
        for (const unit of QUICK_UNITS) {
            for (const d of ["last", "next", "before"]) {
                assert.match(L.relativeMore[d][unit].one, /\{count\}/, `${d} ${unit}`);
            }
            assert.ok(L.relativeMore.this[unit] && L.quickCount[unit] && L.quickCurrent[unit], unit);
        }
    }
    assert.equal(`${say(MENU.de.lastOp, 1, "de")} 1 ${say(MENU.de.ruleUnits.month, 1, "de")}`, "im letzten 1 Monat");
    assert.equal(`${say(MENU.de.lastOp, 3, "de")} 3 ${say(MENU.de.ruleUnits.month, 3, "de")}`, "in den letzten 3 Monaten");
});

test("a rule on the names keeps every item that begins with the text, whatever its case and spaces (#159)", () => {
    // items copied from a web page hold no-break spaces; the text typed has plain ones and a space at the end
    const nbsp = String.fromCharCode(0xa0);
    const names = encode([{ Name: `ACTIVE${nbsp}DIRECTORY` }, { Name: "ACTIVE DIRECTORY Sync" }, { Name: `Active${nbsp}Directory admins` }, { Name: "Other" }]);
    const view = setLabelFilter(normalize({ rows: ["Name"] }, names).view, "Name", { op: "beginsWith", value: "ACTIVE DIRECTORY ", on: textOn(names, "Name") });
    const result = computePivot(names, view);
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.rowRoot.children.map((n) => n.key).sort(), [`ACTIVE${nbsp}DIRECTORY`, "ACTIVE DIRECTORY Sync", `Active${nbsp}Directory admins`].sort());
    // begins and ends with have their negations; a not the menus have no word for is said in words
    assert.equal(itemRuleText({ type: "text", op: "beginsWith", value: "a", not: true }, MENU.en, "en-US", { timeZone: "UTC", date: false }), "does not begin with “a”");
    assert.equal(itemRuleText({ type: "text", op: "endsWith", value: "a", not: true }, MENU.de, "de-DE", { timeZone: "UTC", date: false }), "endet nicht mit „a“");
    assert.equal(itemRuleText({ type: "compare", op: ">", value: 5, not: true }, MENU.en, "en-US", { timeZone: "UTC", date: false }), "not (> 5)");
    assert.equal(itemRuleText({ type: "text", op: "contains", value: "a", not: true }, MENU.de, "de-DE", { timeZone: "UTC", date: false }), "enthält nicht „a“");
    // a number field's rule compares the label the table shows
    assert.equal(textOn(data, "Units"), "label");
    assert.equal(textOn(names, "Name"), "value");
});

// rows with blank names and blank dates: what "Also keep items without a value" must keep
const gaps = encode([
    { Team: "Service desk", Opened: "2026-01-10", Hours: 4 },
    { Team: "Server", Opened: "2026-02-03", Hours: 6 },
    { Team: "Network", Opened: "2025-11-20", Hours: 2 },
    { Team: null, Opened: null, Hours: 5 },
    { Team: null, Opened: "2026-02-20", Hours: 1 },
    { Team: "Service desk", Opened: null, Hours: 3 }
]);
const gapView = (more) => normalize({ rows: ["Team"], values: [{ field: "Hours", agg: "sum" }], ...more }, gaps).view;
/** The table's rows as [key, value] without the grand total. */
const keyed = (view) => {
    const r = computePivot(gaps, view);
    assert.deepEqual(r.issues, []);
    return r.rowRoot.children.map((n) => [n.key, r.value(n, r.colRoot, 0)]);
};

test("Also keep items without a value: the rules on the items keep the blank item too, a new state for every rule at once", () => {
    let v = setLabelFilter(gapView(), "Team", { op: "notBeginsWith", value: "serv", on: "value" });
    // does not begin with "serv": Network alone; the blanks are dropped by default
    assert.deepEqual(keyed(v), [["Network", 2]]);
    assert.equal(keepsBlanks(v, "Team"), false);
    v = setRuleBlanks(v, "Team", true);
    assert.equal(keepsBlanks(normalize(v, gaps).view, "Team"), true);
    assert.deepEqual(keyed(v).sort(), [["Network", 2], [null, 6]].sort());
    // a second rule: the blank item passes neither unless both keep it
    v = setRule(v, "Team", null, { field: "Team", type: "text", op: "endsWith", value: "desk", not: true, on: "value", blanks: "exclude" });
    assert.equal(keepsBlanks(v, "Team"), false);
    assert.deepEqual(keyed(v), [["Network", 2]]);
    v = setRuleBlanks(v, "Team", true);
    assert.deepEqual(filtersOf(v, "Team").map((f) => f.blanks), ["include", "include"]);
    assert.deepEqual(keyed(v).sort(), [["Network", 2], [null, 6]].sort());
    // off again: every rule drops them
    assert.deepEqual(filtersOf(setRuleBlanks(v, "Team", false), "Team").map((f) => f.blanks), ["exclude", "exclude"]);
    // a rule on the total has no blanks of its own; the picks are left alone
    const mixed = setItemFilter(setRule(v, "Team", null, { field: "Team", type: "value", by: { field: "Hours", agg: "sum" }, op: ">", value: 0 }), "Team", ["Network", null], ["Network", "Server", "Service desk", null]);
    const set = setRuleBlanks(mixed, "Team", false);
    assert.deepEqual(filtersOf(set, "Team", ["value"])[0].blanks, undefined);
    assert.deepEqual(filtersOf(set, "Team", ["in"]), filtersOf(mixed, "Team", ["in"]));
    // without a rule on the items there is nothing to keep them with
    assert.equal(keepsBlanks(gapView(), "Team"), null);
    const blank = setRule(gapView(), "Team", null, { field: "Team", type: "blank" });
    assert.equal(keepsBlanks(blank, "Team"), null);
    assert.deepEqual(setRuleBlanks(blank, "Team", true).filters, blank.filters);
});

test("a date's quick choice keeps the blank dates with the rules, and Years combined keeps them as it rewrites its years", () => {
    const now = new Date("2026-03-15T12:00:00Z");
    const view = normalize({ rows: ["Opened"], values: [{ field: "Hours", agg: "sum" }] }, gaps).view;
    const fk = ruleKind(gaps, view, "Opened");
    let v = setQuickRange(view, "Opened", { direction: "this", unit: "year", blanks: "include" }, null);
    const keys = (x) => computePivot(gaps, x, { now }).rowRoot.children.map((n) => n.key);
    // this year (2026): three dated rows and the blank date
    assert.equal(keys(v).length, 4);
    assert.ok(keys(v).includes(null));
    assert.equal(quickChoice(normalize(v, gaps).view, "Opened", fk).id, "this");
    assert.equal(keepsBlanks(v, "Opened"), true);
    v = setRuleBlanks(v, "Opened", false);
    assert.equal(keys(v).includes(null), false);
    // a cyclic grouping: the years kept rewrite their comparisons with the field's blanks
    const MONTH = "Opened (Month of year)";
    const cyc = normalize(groupField(normalize({ rows: ["Opened"] }, gaps).view, "Opened", "month", { name: MONTH }).view, gaps).view;
    const kept = setRuleBlanks(setYearsCombined(cyc, MONTH, [2026], [2025, 2026]), MONTH, true);
    const again = setYearsCombined(normalize(kept, gaps).view, MONTH, [2025], [2025, 2026]);
    assert.deepEqual(filtersOf(again, MONTH, ["compare"]).map((f) => [f.value, f.blanks]), [["2025-01-01", "include"]]);
    assert.equal(quickChoice(normalize(again, gaps).view, MONTH, ruleKind(gaps, cyc, MONTH), [2025, 2026]).id, "yearsCombined");
});

test("the rows a quick choice keeps: days and minutes both included, before without a start", () => {
    const col = gaps.column("Opened");
    const counts = new Float64Array(col.dict.length);
    for (const c of col.codes) {
        if (c >= 0) {
            counts[c]++;
        }
    }
    assert.equal(rowsInRange({ from: "2026-01-01", to: "2026-12-31" }, col.dict, counts), 3);
    // the last day counts whole, the last minute whole
    assert.equal(rowsInRange({ from: "2026-02-20", to: "2026-02-20" }, col.dict, counts), 1);
    assert.equal(rowsInRange({ from: "2026-02-19T12:00", to: "2026-02-20T00:00" }, col.dict, counts), 1);
    assert.equal(rowsInRange({ from: "2026-02-19T12:00", to: "2026-02-19T23:59" }, col.dict, counts), 0);
    assert.equal(rowsInRange({ from: null, to: "2025-12-31" }, col.dict, counts), 1);
});

test("Top items with ties: the items tied with the last one stay; a change keeps the ties until they are taken off", () => {
    const tied = encode([
        { Name: "A", Score: 9 },
        { Name: "B", Score: 7 },
        { Name: "C", Score: 7 },
        { Name: "D", Score: 7 },
        { Name: "E", Score: 1 }
    ]);
    const base = normalize({ rows: ["Name"], values: [{ field: "Score", agg: "sum" }] }, tied).view;
    const by = { field: "Score", agg: "sum" };
    const names = (v) => computePivot(tied, v).rowRoot.children.map((n) => n.key).sort();
    const top2 = setTopFilter(base, "Name", { count: 2, bottom: false, by });
    assert.equal(names(top2).length, 2);
    const ties = setTopFilter(top2, "Name", { count: 2, bottom: false, by, ties: "all" }, filtersOf(top2, "Name", ["top"])[0]);
    assert.deepEqual(filtersOf(ties, "Name", ["top"])[0].ties, "all");
    assert.deepEqual(names(ties), ["A", "B", "C", "D"]);
    // another count keeps the ties
    const top3 = setTopFilter(normalize(ties, tied).view, "Name", { count: 3, bottom: false, by }, filtersOf(normalize(ties, tied).view, "Name", ["top"])[0]);
    assert.deepEqual(filtersOf(top3, "Name", ["top"])[0].ties, "all");
    // taken off: the first in the data
    const off = setTopFilter(top3, "Name", { count: 2, bottom: false, by, ties: "first" }, filtersOf(top3, "Name", ["top"])[0]);
    assert.equal(filtersOf(off, "Name", ["top"])[0].ties, undefined);
    assert.equal(names(off).length, 2);
});

test("search: the rule on the name is found by its operators, \"does not begin with\" among them (review)", () => {
    for (const [L, locale, q] of [[MENU.en, "en-US", "does not begin"], [MENU.en, "en-US", "not end with"], [MENU.de, "de-DE", "beginnt nicht"]]) {
        const topics = axisTopics({ view: norm({ rows: ["Region"] }), zone: "rows", index: 0, field: "Region", types, labels: L, locale, encoded: data });
        assert.deepEqual(searchHits(searchEntries(topics, q), q, locale).hits.map((e) => e.id), ["open-filter-text"], q);
    }
});

test("a condition on the names of spaces only is none, as an empty one", () => {
    const v = norm({ rows: ["Region"] });
    assert.deepEqual(filtersOf(setLabelFilter(v, "Region", { op: "contains", value: "   " }), "Region", ["text"]), []);
    assert.equal(filtersOf(setLabelFilter(v, "Region", { op: "contains", value: " a " }), "Region", ["text"]).length, 1);
});

test("the condition on the labels by the field's type, none for dates and yes/no", () => {
    const data = encode([{ Region: "North", Units: 3, Day: "2026-01-05", Done: true }]);
    const view = { derived: [{ name: "Day by month", field: "Day", by: "yearMonth" }, { name: "Units (by 2)", field: "Units", by: "bin", size: 2 }] };
    assert.equal(conditionKind(data, view, "Region"), "text");
    assert.equal(conditionKind(data, view, "Units"), "number");
    assert.equal(conditionKind(data, view, "Units (by 2)"), "number");
    assert.equal(conditionKind(data, view, "Day"), null);
    assert.equal(conditionKind(data, view, "Day by month"), null, "a grouping of a date is a date");
    assert.equal(conditionKind(data, view, "Done"), null);
});

// The rules on totals compare what itemTotals counts: with the host's limits, as the report computes,
// and over a limit no totals instead of an error the menu cannot catch.
test("itemTotals counts with the host's limits; over a limit it gives no totals, never an error", async () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ Item: `i${i}`, Units: i }));
    const data = encode(rows);
    const view = normalize({ rows: ["Item"], values: [{ field: "Units", agg: "sum" }] }, data).view;
    const by = { field: "Units", agg: "sum" };
    assert.equal(itemTotals(data, view, "Item", by, [], { groups: 10 }).totals.size, 0);
    assert.equal(itemTotals(data, view, "Item", by, [], { groups: 10 }).rows, 0);
    assert.equal(itemTotals(data, view, "Item", by, []).totals.size, 50);
});

test("rules on the same measure share the unfiltered totals but count the items they keep separately", () => {
    const by = { field: "Units", agg: "sum" };
    const lower = { field: "Region", type: "value", by, op: ">", value: 1 };
    const upper = { ...lower, by: { ...by }, op: "<", value: 2 };
    const other = { ...lower, by: { field: "Price", agg: "sum" }, value: 25 };
    const view = norm({ rows: ["Region"], values: [by], filters: [lower, upper, other] });
    const [a, b, c] = view.filters;
    const { shown, perRule } = ruleTotals(data, view, "Region", a.by, view.filters);
    assert.equal(shown.size, 0);
    assert.equal(perRule.get(a).kept, 2);
    assert.equal(perRule.get(b).kept, 1);
    assert.equal(perRule.get(c).kept, 1);
    assert.equal(perRule.get(a).totals, perRule.get(b).totals);
    assert.deepEqual(perRule.get(c).totals, itemTotals(data, view, "Region", c.by, []).totals);
    const one = ruleTotals(data, view, "Region", a.by, [a]);
    assert.equal(one.shown.size, 2);
    assert.equal(one.perRule.get(a).kept, one.shown.size);
    const limited = ruleTotals(data, view, "Region", a.by, [a], { groups: 1 });
    assert.equal(limited.perRule.get(a).kept, 0);
    assert.equal(limited.perRule.get(a).totals.size, 0);
});

test("belowLimits gives the fallback only for a limit the data or view is over; any other error is thrown on", async () => {
    assert.equal(belowLimits(() => { throw new PivotkitError("LIMIT_EXCEEDED", "over"); }, "none"), "none");
    assert.throws(() => belowLimits(() => { throw new PivotkitError("INVALID_ARGUMENT", "a defect"); }, "none"), /a defect/);
    assert.throws(() => belowLimits(() => { throw new TypeError("a bug"); }, "none"), TypeError);
    assert.equal(belowLimits(() => 3, "none"), 3);
});

test("a rule on a number's name: typed with a decimal comma, stored with a point, shown with the comma (#1481)", () => {
    const stored = (list, locale) => list.map((t) => storedNumberText(t, locale));
    assert.deepEqual(stored(["1,5", "1,", ",5", "15", "1.5", "1.234,5", "1,5, 2"], "de-DE"), ["1.5", "1.", ".5", "15", "1.5", "1.234,5", "1,5, 2"]);
    assert.deepEqual(stored(["1,5"], "en-US"), ["1,5"]);
    const sizes = encode([{ Size: 1.5 }, { Size: 2.5 }]);
    const say = (locale, labels) => {
        const { view } = normalize({ rows: ["Size"], filters: [{ field: "Size", type: "text", on: "label", op: "contains", value: "1.5" }] }, sizes);
        return ruleText(view, view.filters[0], { labels, locale, timeZone: "UTC", date: false, number: true });
    };
    assert.match(say("de-DE", MENU.de), /1,5/);
    assert.match(say("en-US", MENU.en), /1\.5/);
    // the field's menu says a rule its chip does not (a field in Values) the same way
    const onValues = setLabelFilter(normalize({ values: [{ field: "Size", agg: "sum" }] }, sizes).view, "Size", { op: "contains", value: "1.5", on: "label" });
    assert.match(filterState(onValues, "Size", null, MENU.de, "de-DE", sizes), /1,5/);
    // a text with two marks is no number a rule reads: stored as typed, shown as stored
    const two = { type: "text", field: "Size", on: "label", op: "contains", value: storedNumberText("1.234,5", "de-DE") };
    assert.match(ruleText(onValues, two, { labels: MENU.de, locale: "de-DE", timeZone: "UTC", date: false, number: true }), /1\.234,5/);
    // saved in one language, opened in the other: the same items, negated too
    for (const [typed, from, to] of [["1,5", "de-DE", "en-US"], ["1.5", "en-US", "de-DE"]]) {
        for (const [op, kept] of [["contains", [1.5]], ["notContains", [2.5]]]) {
            const view = setLabelFilter(normalize({ rows: ["Size"] }, sizes).view, "Size", { op, value: storedNumberText(typed, from), on: textOn(sizes, "Size") });
            const opened = computePivot(sizes, { ...view, formatting: { locale: to } });
            assert.deepEqual(opened.rowNodes.filter((n) => n.parent).map((n) => n.key), kept, `${op} ${from} to ${to}`);
        }
    }
});
