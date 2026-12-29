// Date filters, their quick choices, the ranges they name and how search finds them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePivot, normalize, relativeDateRange } from "pivotkit-core";
import {
    RULE_TYPES, filterState, quickChoice, removeRules, resetFilter, ruleKind, ruleText, setAnchor, setItemFilter,
    setQuickRange, setRule, setYearsCombined, yearRules
} from "../src/menu-ops.js";
import { axisTopics, searchEntries, searchHits } from "../src/menu-topics.js";
import { compareText, namedUntil, rangeShare, rangeText, relativeText } from "../src/names.js";
import { dateSpan, filtersOf, groupField } from "../src/view-ops.js";
import { MENU } from "./helpers.js";
import { data, norm, types, YEAR, byYear } from "./filter-data.js";

const byMonth = norm(groupField(norm({ rows: ["Released"] }), "Released", "yearMonth", { name: "Released (Month)" }).view);
const CYCLIC = "Released (Month of year)";
const byCyclic = norm(groupField(norm({ rows: ["Released"] }), "Released", "month", { name: CYCLIC }).view);

test("ruleKind: how the rules compare a field's items, and which quick choices a date field has", () => {
    const kind = (item, dates, cyclic, quick, months, days, unit, units = []) => ({ item, dates, cyclic, quick, months, days, unit, units });
    assert.deepEqual(ruleKind(data, norm({ rows: ["Price"] }), "Price"), kind("number", false, false, false, false, false, null));
    // a date field: every quick choice, days and weeks too
    assert.deepEqual(ruleKind(data, norm({ rows: ["Released"] }), "Released"), kind("date", true, false, true, true, true, null, ["day", "week", "month", "quarter", "year"]));
    // a grouping by year: years alone; by month along the time line: months, quarters, years; no unit finer than the grouping
    assert.deepEqual(ruleKind(data, byYear, YEAR), kind("group", true, false, true, false, false, "year", ["year"]));
    assert.deepEqual(ruleKind(data, byMonth, "Released (Month)"), kind("group", true, false, true, true, false, "yearMonth", ["month", "quarter", "year"]));
    const byWeek = norm(groupField(norm({ rows: ["Released"] }), "Released", "yearWeek", { name: "Released (Week)" }).view);
    assert.deepEqual(ruleKind(data, byWeek, "Released (Week)").units, ["week", "month", "quarter", "year"]);
    const byQuarter = norm(groupField(norm({ rows: ["Released"] }), "Released", "yearQuarter", { name: "Released (Quarter)" }).view);
    assert.deepEqual(ruleKind(data, byQuarter, "Released (Quarter)").units, ["quarter", "year"]);
    const byDay = norm(groupField(norm({ rows: ["Released"] }), "Released", "day", { name: "Released (Day)" }).view);
    assert.deepEqual(ruleKind(data, byDay, "Released (Day)").units, ["day", "week", "month", "quarter", "year"]);
    // a grouping that repeats every year ("month of the year") has no quick choices: it combines the years
    assert.deepEqual(ruleKind(data, byCyclic, CYCLIC), kind("group", true, true, false, false, false, "month"));
    assert.deepEqual(ruleKind(data, norm({ rows: ["Region"] }), "Region"), kind(null, false, false, false, false, false, null));
});

test("quick choices: each writes one relative range and replaces the comparisons; All removes them", () => {
    const fk = ruleKind(data, byYear, YEAR);
    let v = setItemFilter(byYear, YEAR, [2019, 2022], [2019, 2022, 2025]);
    assert.deepEqual(quickChoice(v, YEAR, fk), { id: "all", filters: [] });
    v = setQuickRange(v, YEAR, { unit: "year", count: 5 });
    const range = { field: YEAR, type: "relative", unit: "year", count: 5, not: false, blanks: "exclude" };
    const last5 = { id: "last", unit: "year", count: 5, anchor: "today", calendar: true, includeCurrent: true, filters: [range] };
    assert.deepEqual(quickChoice(v, YEAR, fk), last5);
    // the picks stay: the filters apply together
    assert.deepEqual(filtersOf(v, YEAR).map((f) => f.type).sort(), ["in", "relative"]);
    // This year is the current year alone (no count); the last 1 year is a Last choice
    const thisYear = setQuickRange(v, YEAR, { direction: "this", unit: "year" });
    assert.deepEqual(filtersOf(thisYear, YEAR, ["relative"]), [{ field: YEAR, type: "relative", direction: "this", unit: "year", not: false, blanks: "exclude" }]);
    assert.deepEqual(quickChoice(norm(thisYear), YEAR, fk), { id: "this", unit: "year", count: 1, anchor: "today", calendar: true, includeCurrent: true, filters: filtersOf(norm(thisYear), YEAR, ["relative"]) });
    assert.deepEqual(quickChoice(setQuickRange(v, YEAR, { unit: "year", count: 1 }), YEAR, fk).id, "last");
    // a unit finer than the grouping is no quick choice (a rule); the units offered are
    assert.deepEqual(quickChoice(setQuickRange(v, YEAR, { unit: "month", count: 6 }), YEAR, fk).id, "all");
    assert.deepEqual(quickChoice(setQuickRange(v, YEAR, { unit: "month", count: 6 }), YEAR, { ...fk, units: ["month", "quarter", "year"] }).unit, "month");
    const dateKind = ruleKind(data, norm({ rows: ["Released"] }), "Released");
    assert.deepEqual(quickChoice(setQuickRange(norm({ rows: ["Released"] }), "Released", { unit: "week", count: 7 }), "Released", dateKind).unit, "week");
    // next, before the last, without the current period, rolling, from the first record or a date: the quick choice too, as written
    const more = setQuickRange(norm({ rows: ["Released"] }), "Released", { direction: "next", unit: "quarter", count: 2, includeCurrent: false, anchor: "first" });
    assert.deepEqual(filtersOf(more, "Released"), [{ field: "Released", type: "relative", direction: "next", unit: "quarter", count: 2, includeCurrent: false, anchor: "first", not: false, blanks: "exclude" }]);
    assert.deepEqual(normalize(more, data).issues, []);
    const read = quickChoice(norm(more), "Released", dateKind);
    assert.deepEqual([read.id, read.unit, read.count, read.anchor, read.calendar, read.includeCurrent], ["next", "quarter", 2, "first", true, false]);
    // rolling: no includeCurrent written (a rolling range counts from the moment itself)
    const rolling = setQuickRange(norm({ rows: ["Released"] }), "Released", { direction: "before", unit: "day", count: 30, calendar: false, includeCurrent: false, anchor: "2025-06-30" });
    assert.deepEqual(filtersOf(rolling, "Released"), [{ field: "Released", type: "relative", direction: "before", unit: "day", count: 30, calendar: false, anchor: "2025-06-30", not: false, blanks: "exclude" }]);
    assert.deepEqual(normalize(rolling, data).issues, []);
    assert.deepEqual(quickChoice(norm(rolling), "Released", dateKind).id, "before");
    // an inverted range, or one that keeps the blanks alone, is a rule
    assert.deepEqual(quickChoice(norm({ version: 2, rows: ["Released"], filters: [{ field: "Released", type: "relative", unit: "year", count: 1, not: true, blanks: "exclude" }] }), "Released", dateKind).id, "all");
    assert.deepEqual(quickChoice(norm({ version: 2, rows: ["Released"], filters: [{ field: "Released", type: "relative", unit: "year", count: 1, blanks: "only" }] }), "Released", dateKind).id, "all");
    // a comparison is a rule beside the quick choice: both stay, each is changed on its own
    const custom = setRule(v, YEAR, null, { field: YEAR, type: "compare", op: ">=", value: 2022 });
    assert.deepEqual(quickChoice(custom, YEAR, fk), last5);
    assert.deepEqual(filtersOf(setQuickRange(custom, YEAR, { unit: "year", count: 2 }), YEAR).map((f) => f.type).sort(), ["compare", "in", "relative"]);
    assert.deepEqual(filtersOf(setQuickRange(custom, YEAR, null), YEAR).map((f) => f.type).sort(), ["compare", "in"]);
    assert.deepEqual(quickChoice(setQuickRange(custom, YEAR, null), YEAR, fk), { id: "all", filters: [] });
    // a second range is a rule too: the first one that is offered is the quick choice
    const two = setRule(v, YEAR, null, { field: YEAR, type: "relative", unit: "month", count: 3 });
    assert.deepEqual(quickChoice(two, YEAR, fk).filters, [range]);
    assert.deepEqual(quickChoice(two, YEAR, { ...fk, units: ["month", "year"] }).filters, [range]);
    // with the quick choice named, a new choice replaces it alone: the second range stays a rule
    const replaced = setQuickRange(two, YEAR, { unit: "year", count: 2 }, range);
    assert.deepEqual(filtersOf(replaced, YEAR, ["relative"]), [{ ...range, count: 2 }, { field: YEAR, type: "relative", unit: "month", count: 3 }]);
    assert.deepEqual(filtersOf(setQuickRange(two, YEAR, null, range), YEAR, ["relative"]), [{ field: YEAR, type: "relative", unit: "month", count: 3 }]);
    // without one (null) the choice is added after the field's filters
    assert.deepEqual(filtersOf(setQuickRange(custom, YEAR, null, null), YEAR).length, filtersOf(custom, YEAR).length);
    // the anchor: counted back from the latest record is written, today is not; a switch rewrites the field's ranges
    const latest = setQuickRange(v, YEAR, { unit: "year", count: 2, anchor: "latest" });
    assert.deepEqual(filtersOf(latest, YEAR, ["relative"]), [{ field: YEAR, type: "relative", unit: "year", count: 2, anchor: "latest", not: false, blanks: "exclude" }]);
    assert.deepEqual(quickChoice(latest, YEAR, fk).anchor, "latest");
    assert.deepEqual(filtersOf(setAnchor(latest, YEAR, "today"), YEAR, ["relative"]), [{ field: YEAR, type: "relative", unit: "year", count: 2, not: false, blanks: "exclude" }]);
    assert.deepEqual(filtersOf(setAnchor(v, YEAR, "latest"), YEAR, ["relative"]), [{ ...range, anchor: "latest" }]);
    assert.deepEqual(filtersOf(setQuickRange(v, YEAR, { unit: "year", count: 2, anchor: "today" }), YEAR, ["relative"]), [{ ...range, count: 2 }]);
    // every quick choice is a view the core reads without an issue
    assert.deepEqual(normalize(setQuickRange(v, YEAR, { unit: "year", count: 3, anchor: "latest" }), data).issues, []);
    // Reset filter takes the picks, the quick choice and the rules off; Top N stays
    const topped = { ...custom, filters: [...custom.filters, { field: YEAR, type: "top", count: 2 }] };
    assert.deepEqual(filtersOf(resetFilter(topped, YEAR), YEAR).map((f) => f.type), ["top"]);
    // Remove the rules keeps the quick choice when asked to
    const both = setRule(v, YEAR, null, { field: YEAR, type: "value", by: { field: null, agg: "count" }, op: ">", value: 1 });
    assert.deepEqual(filtersOf(removeRules(both, YEAR, [range]), YEAR).map((f) => f.type).sort(), ["in", "relative"]);
    assert.deepEqual(filtersOf(removeRules(both, YEAR), YEAR).map((f) => f.type), ["in"]);
});

test("years combined: a cyclic grouping's years as whole-year comparisons; a gap is a 'not between'", () => {
    const fk = ruleKind(data, byCyclic, CYCLIC);
    const all = [2019, 2022, 2025];
    assert.deepEqual(yearRules(CYCLIC, all, all), []);
    assert.deepEqual(yearRules(CYCLIC, [2022, 2025], all), [{ field: CYCLIC, type: "compare", op: "between", value: "2022-01-01", value2: "2025-12-31", not: false, blanks: "exclude" }]);
    assert.deepEqual(yearRules(CYCLIC, [2019, 2025], all), [
        { field: CYCLIC, type: "compare", op: "between", value: "2019-01-01", value2: "2025-12-31", not: false, blanks: "exclude" },
        { field: CYCLIC, type: "compare", op: "between", value: "2020-01-01", value2: "2024-12-31", not: true, blanks: "exclude" }
    ]);
    let v = setYearsCombined(byCyclic, CYCLIC, [2019, 2025], all);
    assert.deepEqual(quickChoice(v, CYCLIC, fk, all), { id: "yearsCombined", years: [2019, 2025], filters: filtersOf(v, CYCLIC, ["compare"]) });
    // the engine keeps the two years, as months of the year
    const r = computePivot(data, { ...v, values: [{ agg: "count" }] });
    assert.deepEqual(r.rowRoot.children.map((n) => n.key), [5, 12]);
    assert.deepEqual(normalize(v, data).issues, []);
    // every year ticked: no rule; a comparison of a month's own key is a custom rule, not the years
    assert.deepEqual(filtersOf(setYearsCombined(v, CYCLIC, all, all), CYCLIC, ["compare"]), []);
    // a comparison of a month's own key is a rule of its own, no quick choice; it stays beside Years combined
    const fromJun = { field: CYCLIC, type: "compare", op: ">=", value: 6 };
    const withJun = setRule(byCyclic, CYCLIC, null, fromJun);
    assert.deepEqual(quickChoice(withJun, CYCLIC, fk, all), { id: "all", filters: [] });
    const both = setYearsCombined(withJun, CYCLIC, [2025], all);
    const afterToggle = setYearsCombined(both, CYCLIC, [2019, 2025], all);
    assert.deepEqual(quickChoice(afterToggle, CYCLIC, fk, all).years, [2019, 2025]);
    assert.deepEqual(filtersOf(afterToggle, CYCLIC, ["compare"]).filter((f) => f.value === 6), [fromJun]);
    assert.deepEqual(quickChoice(setYearsCombined(afterToggle, CYCLIC, all, all), CYCLIC, fk, all), { id: "all", filters: [] });
    assert.deepEqual(filtersOf(setYearsCombined(afterToggle, CYCLIC, all, all), CYCLIC, ["compare"]), [fromJun]);
    // the chip says the years, not the days
    const L = MENU.en;
    assert.equal(compareText({ op: "between", value: "2022-01-01", value2: "2025-12-31" }, L, "en-US", { date: true }), "2022 to 2025");
    assert.equal(compareText({ op: "between", value: "2025-01-01", value2: "2025-12-31" }, L, "en-US", { date: true }), "2025");
    assert.equal(compareText({ op: "between", not: true, value: "2020-01-01", value2: "2024-12-31" }, L, "en-US", { date: true }), "not 2020 to 2024");
    assert.equal(compareText({ op: "between", value: "2022-01-01", value2: "2025-12-30" }, L, "en-US", { date: true }), "Jan 1, 2022 to Dec 30, 2025");
});

test("the words of a rule: the chip, the first level and the Filter level say the same", () => {
    const L = MENU.en;
    const now = "2026-11-09";
    const r = (unit, count, anchor) => ({ unit, count, ...(anchor ? { anchor } : {}) });
    assert.equal(rangeText(r("year", 5), "en-US", "UTC", now), "2022–2026");
    assert.equal(rangeText(r("year", 1), "en-US", "UTC", now), "2026");
    assert.equal(rangeText(r("month", 3), "en-US", "UTC", now), "Sep 2026–Nov 2026");
    assert.equal(rangeText(r("day", 1), "en-US", "UTC", now), "Nov 9, 2026");
    assert.equal(relativeText(r("year", 5), L, "en-US", "UTC", now), "last 5 years (2022–2026)");
    assert.equal(relativeText(r("year", 1), L, "en-US", "UTC", now), "this year (2026)");
    assert.equal(relativeText(r("month", 12), MENU.de, "de-DE", "UTC", now), "letzte 12 Monate (Dez. 2025–Nov. 2026)");
    // today in the data's time zone: New Year's night in UTC is still December in New York
    assert.equal(rangeText(r("year", 1), "en-US", "America/New_York", new Date("2026-01-01T03:00:00Z")), "2025");
    // the data's share of the range: the data end Dec 31, 2025, so 2026 has no data
    const span = { min: Date.UTC(2023, 0, 1), max: Date.UTC(2025, 11, 31) };
    assert.equal(relativeText(r("year", 2), L, "en-US", "UTC", now, span), "last 2 years (2025; 2026 has no data)");
    assert.equal(relativeText(r("year", 5), L, "en-US", "UTC", now, span), "last 5 years (2023–2025; 2022, 2026 have no data)");
    assert.equal(relativeText(r("month", 12), L, "en-US", "UTC", now, span), "last 12 months (Dec 2025; 2026 has no data)");
    assert.equal(relativeText(r("year", 1), L, "en-US", "UTC", now, span), "this year (2026 has no data)");
    // today (Nov 9) is not over: the days without data are named up to yesterday (#586)
    assert.equal(relativeText(r("day", 7), L, "en-US", "UTC", now, span), "last 7 days (Nov 3, 2026–Nov 8, 2026 has no data)");
    // the data cover the range: the range alone
    assert.equal(relativeText(r("year", 3), L, "en-US", "UTC", "2025-06-01", span), "last 3 years (2023–2025)");
    // a part missing inside a year that has data is written as the unit writes it
    assert.equal(relativeText(r("month", 12), L, "en-US", "UTC", "2026-03-15", { min: Date.UTC(2025, 5, 1), max: Date.UTC(2025, 11, 31) }), "last 12 months (Jun 2025–Dec 2025; Apr 2025–May 2025, 2026 have no data)");
    assert.equal(relativeText(r("year", 2), MENU.de, "de-DE", "UTC", now, span), "letzte 2 Jahre (2025; 2026 hat keine Daten)");
    // counted back from the latest record: the end named, the days only when the data do not cover them
    assert.equal(relativeText(r("month", 12, "latest"), L, "en-US", "UTC", now, span), "last 12 months to Dec 2025");
    assert.equal(relativeText(r("year", 1, "latest"), L, "en-US", "UTC", now, span), "this year to 2025");
    assert.equal(relativeText(r("year", 5, "latest"), L, "en-US", "UTC", now, span), "last 5 years to 2025 (2023–2025; 2021–2022 have no data)");
    assert.equal(relativeText(r("year", 2, "latest"), MENU.de, "de-DE", "UTC", now, span), "letzte 2 Jahre bis 2025");
    assert.equal(rangeText(r("year", 2, "latest"), "en-US", "UTC", now, span.max), "2024–2025");
    // without the data's dates a range anchored at them has no days to name
    assert.equal(relativeText(r("year", 2, "latest"), L, "en-US", "UTC", now), "last 2 years");
    const labelOf = (v) => (v === 202503 ? "Mar 2025" : undefined);
    assert.equal(compareText({ op: ">=", value: 2022 }, L, "en-US", { date: true }), "from 2022");
    assert.equal(compareText({ op: ">=", value: 202503 }, L, "en-US", { date: true, labelOf }), "from Mar 2025");
    assert.equal(compareText({ op: "<", value: "2022-03-01" }, L, "en-US", { date: true }), "before Mar 1, 2022");
    assert.equal(compareText({ op: "between", value: 2024, value2: 2022 }, MENU.de, "de-DE", { date: true }), "2022 bis 2024");
    assert.equal(compareText({ op: ">=", value: 1000 }, L, "en-US", { date: false }), "≥ 1,000");
    assert.equal(compareText({ op: ">=", value: 2022 }, MENU.de, "de-DE", { date: true }), "ab 2022");
    const total = { field: YEAR, type: "value", by: { field: null, agg: "count" }, op: ">", value: 3 };
    assert.equal(ruleText(byYear, total, { labels: L, locale: "en-US", timeZone: "UTC", date: true }), "Count of rows > 3");
    assert.equal(ruleText(byYear, { field: YEAR, type: "text", op: "contains", value: "2" }, { labels: L, locale: "en-US", timeZone: "UTC", date: true }), "contains “2”");
    // the first level's state: the chip's rules first, then the names' and the totals' rules
    const state = { summary: null, rules: ["last 5 years (2022–2026)"] };
    assert.equal(filterState(setRule(byYear, YEAR, null, total), YEAR, state, L, "en-US"), "last 5 years (2022–2026), Count of rows > 3");
});

test("the data's share of a range names no day from today on: they have no data yet (#586)", () => {
    const L = MENU.en;
    // Tuesday, Nov 17, 2026: the current week runs from Monday, Nov 16, to Sunday, Nov 22
    const now = "2026-11-17";
    const until = (iso) => ({ min: Date.UTC(2025, 0, 1), max: Date.parse(iso) });
    const weeks = { unit: "week", count: 4 };
    // the issue's case: data up to yesterday, or up to today, are complete; the range alone
    assert.equal(relativeText(weeks, L, "en-US", "UTC", now, until("2026-11-16")), "last 4 weeks (Oct 26, 2026–Nov 22, 2026)");
    assert.equal(relativeText(weeks, L, "en-US", "UTC", now, until("2026-11-17")), "last 4 weeks (Oct 26, 2026–Nov 22, 2026)");
    assert.equal(relativeText(weeks, MENU.de, "de-DE", "UTC", now, until("2026-11-16")), "letzte 4 Wochen (26.10.2026–22.11.2026)");
    // past days without rows still warn, named up to yesterday
    assert.equal(relativeText(weeks, L, "en-US", "UTC", now, until("2026-11-10")), "last 4 weeks (Oct 26, 2026–Nov 10, 2026; Nov 11, 2026–Nov 16, 2026 have no data)");
    assert.equal(relativeText(weeks, L, "en-US", "UTC", now, until("2026-11-15")), "last 4 weeks (Oct 26, 2026–Nov 15, 2026; Nov 16, 2026 has no data)");
    assert.equal(relativeText(weeks, MENU.de, "de-DE", "UTC", now, until("2026-11-10")), "letzte 4 Wochen (26.10.2026–10.11.2026; 11.11.2026–16.11.2026 haben keine Daten)");
    // a range with no past day and no data: today alone, the current week on its Monday
    assert.equal(relativeText({ unit: "day", count: 1 }, L, "en-US", "UTC", now, until("2026-11-16")), "last 1 day (Nov 17, 2026)");
    assert.equal(relativeText({ unit: "week", count: 1 }, L, "en-US", "UTC", "2026-11-16", until("2026-11-15")), "last 1 week (Nov 16, 2026–Nov 22, 2026)");
    // a range without any data names its days up to yesterday, not the days ahead
    assert.equal(relativeText({ unit: "week", count: 1 }, L, "en-US", "UTC", now, until("2026-11-15")), "last 1 week (Nov 16, 2026 has no data)");
    assert.equal(relativeText(weeks, L, "en-US", "UTC", now, until("2025-06-30")), "last 4 weeks (Oct 26, 2026–Nov 16, 2026 has no data)");
    assert.equal(relativeText({ unit: "week", count: 1 }, MENU.de, "de-DE", "UTC", now, until("2026-11-15")), "letzte 1 Woche (16.11.2026 hat keine Daten)");
    assert.deepEqual(rangeShare({ from: "2026-11-16", to: "2026-11-22" }, "week", until("2026-11-15"), "en-US", now), { none: true, to: "2026-11-16" });
    // a range wholly before today keeps its end
    assert.deepEqual(rangeShare({ from: "2026-11-02", to: "2026-11-08" }, "week", until("2026-10-31"), "en-US", now), { none: true });
    // months and years: the current one is named while its past days have no rows
    assert.equal(relativeText({ unit: "month", count: 3 }, L, "en-US", "UTC", now, until("2026-10-31")), "last 3 months (Sep 2026–Oct 2026; Nov 2026 has no data)");
    assert.equal(relativeText({ unit: "month", count: 3 }, L, "en-US", "UTC", "2026-11-01", until("2026-10-31")), "last 3 months (Sep 2026–Nov 2026)");
    // today in the data's time zone: 11 PM on Nov 16 in New York is Nov 17 in UTC, so Nov 16 is not over
    const late = new Date("2026-11-17T04:00:00Z");
    assert.equal(relativeText(weeks, L, "en-US", "America/New_York", late, until("2026-11-15")), "last 4 weeks (Oct 26, 2026–Nov 22, 2026)");
    assert.equal(relativeText(weeks, L, "en-US", "UTC", late, until("2026-11-15")), "last 4 weeks (Oct 26, 2026–Nov 15, 2026; Nov 16, 2026 has no data)");
    // data with dates ahead (end-of-life dates), a range ahead as Next keeps: the years after their last date are named
    assert.deepEqual(rangeShare({ from: "2027-01-01", to: "2036-12-31" }, "year", until("2031-06-30"), "en-US", now), { none: false, data: "2027–2031", missing: ["2032–2036"], count: 5 });
    // the share alone: with today inside the range, no day from today on is named
    const range = { from: "2026-10-26", to: "2026-11-22" };
    assert.equal(rangeShare(range, "week", until("2026-11-16"), "en-US", "2026-11-17"), null);
    // a range wholly after today on data that ended before it, as Next keeps: the whole range warns
    assert.deepEqual(rangeShare({ from: "2026-11-23", to: "2026-12-06" }, "week", until("2026-11-16"), "en-US", now), { none: true });
    assert.deepEqual(rangeShare({ from: "2027-01-01", to: "2029-12-31" }, "year", until("2026-11-16"), "en-US", now), { none: true });
    // data with a few rows dated after today: every missing day is named, today's week too
    assert.equal(rangeShare(range, "week", { min: Date.UTC(2025, 0, 1), max: Date.UTC(2026, 10, 18) }, "en-US", now).missing.join(), "Nov 19, 2026–Nov 22, 2026");
    // namedUntil: yesterday only while the range holds today and the data have no date after today
    assert.equal(namedUntil(range, until("2026-11-16"), now), "2026-11-16");
    assert.equal(namedUntil({ from: "2026-11-17", to: "2026-11-30" }, until("2026-11-16"), now), "2026-11-16");
    assert.equal(namedUntil({ from: "2026-11-23", to: "2026-12-06" }, until("2026-11-16"), now), "2026-12-06");
    assert.equal(namedUntil(range, until("2026-11-18"), now), "2026-11-22");
    assert.deepEqual(rangeShare(range, "week", until("2026-11-10"), "en-US", "2026-11-17"), { none: false, data: "Oct 26, 2026–Nov 10, 2026", missing: ["Nov 11, 2026–Nov 16, 2026"], count: 2 });
});

test("search: quick choices with the count typed, a year compared, and the rules by name; they apply at once", () => {
    const topics = axisTopics({ view: byYear, zone: "rows", index: 0, field: YEAR, types, labels: MENU.en, locale: "en-US", encoded: data });
    const hits = (q) => searchHits(searchEntries(topics, q), q, "en-US").hits;
    const years = relativeDateRange("year", 2);
    const last2 = hits("last 2 years")[0];
    // the words of the chip, with a capital (the data's share of the range included)
    const span = dateSpan(data, "Released");
    const chip = (f) => relativeText(f, MENU.en, "en-US", "UTC", undefined, span);
    assert.equal(last2.text, chip({ unit: "year", count: 2 }).replace(/^l/, "L"));
    assert.ok(last2.text.startsWith(`Last 2 years (`) && last2.text.includes(years.from.slice(0, 4)));
    assert.deepEqual(filtersOf(last2.choice.change().view, YEAR, RULE_TYPES), [{ field: YEAR, type: "relative", unit: "year", count: 2, not: false, blanks: "exclude" }]);
    // a range counted back from the latest record (2025): the search's choices count from it too
    const anchored = axisTopics({ view: setQuickRange(byYear, YEAR, { unit: "year", count: 1, anchor: "latest" }), zone: "rows", index: 0, field: YEAR, types, labels: MENU.en, locale: "en-US", encoded: data });
    const hit = searchHits(searchEntries(anchored, "last 3 years"), "last 3 years", "en-US").hits[0];
    assert.equal(hit.text, chip({ unit: "year", count: 3, anchor: "latest" }).replace(/^l/, "L"));
    assert.deepEqual(filtersOf(hit.choice.change().view, YEAR, RULE_TYPES), [{ field: YEAR, type: "relative", unit: "year", count: 3, anchor: "latest", not: false, blanks: "exclude" }]);
    // a cyclic grouping has no quick choices to find
    const cyclic = axisTopics({ view: byCyclic, zone: "rows", index: 0, field: CYCLIC, types, labels: MENU.en, locale: "en-US", encoded: data });
    assert.equal(searchHits(searchEntries(cyclic, "last 2 years"), "last 2 years", "en-US").hits.length, 0);
    // a year grouping: no months
    assert.equal(hits("last 2 months").length, 0);
    const from = hits("from 2022")[0];
    assert.equal(from.text, "From 2022");
    assert.deepEqual(filtersOf(from.choice.change().view, YEAR, RULE_TYPES), [{ field: YEAR, type: "compare", op: ">=", value: 2022, not: false, blanks: "exclude" }]);
    // "rule" finds the rules first, and the buttons that add one under their "Filter by …" names
    assert.equal(hits("rule")[0].id, "open-filter-rules");
    assert.ok(hits("rule").some((e) => e.id === "open-filter-text"));
    assert.ok(hits("rule").some((e) => e.id === "open-filter-value"));
    // a date field: months too, and a year as its first or last day
    const raw = axisTopics({ view: norm({ rows: ["Released"] }), zone: "rows", index: 0, field: "Released", types, labels: MENU.en, locale: "en-US", encoded: data });
    const rawHits = (q) => searchHits(searchEntries(raw, q), q, "en-US").hits;
    assert.equal(rawHits("last 6 months").length, 1);
    // a date field compares days: no year entry, whose chip would say a day ("from Jan 1, 2022")
    assert.equal(rawHits("up to 2022").length, 0);
    assert.equal(rawHits("from 2022").length, 0);
    // German words
    const de = axisTopics({ view: byYear, zone: "rows", index: 0, field: YEAR, types, labels: MENU.de, locale: "de-DE", encoded: data });
    assert.equal(searchHits(searchEntries(de, "ab 2022"), "ab 2022", "de-DE").hits[0].text, "Ab 2022");
    assert.ok(searchHits(searchEntries(de, "letzte 3 jahre"), "letzte 3 jahre", "de-DE").hits[0].text.startsWith("Letzte 3 Jahre ("));
    // a text field gets none of them; nothing typed, nothing made
    const text = axisTopics({ view: norm({ rows: ["Region"] }), zone: "rows", index: 0, field: "Region", types, labels: MENU.en, locale: "en-US", encoded: data });
    assert.equal(searchHits(searchEntries(text, "last 2 years"), "last 2 years", "en-US").hits.length, 0);
    assert.equal(searchEntries(topics).some((e) => e.id.startsWith("quick-")), false);
});

test("a relative range says what it keeps: whole periods by their names, the others by their dates; a loaded one is the quick choice", () => {
    const now = "2026-03-15T12:00:00Z";
    const say = (f, L = MENU.en, locale = "en-US") => relativeText({ blanks: "exclude", not: false, calendar: true, includeCurrent: true, anchor: "today", ...f }, L, locale, "UTC", now);
    assert.equal(say({ direction: "next", unit: "week", count: 2 }), "next 2 weeks (Mar 9, 2026 – Mar 22, 2026)");
    assert.equal(say({ direction: "this", unit: "quarter" }), "this quarter (Q1 2026)");
    assert.equal(say({ direction: "last", unit: "quarter", count: 4 }), "last 4 quarters (Q2 2025–Q1 2026)");
    assert.equal(say({ direction: "last", unit: "week", count: 2 }), "last 2 weeks (Mar 2, 2026–Mar 15, 2026)");
    assert.equal(say({ direction: "this", unit: "day" }), "today (Mar 15, 2026)");
    assert.equal(say({ direction: "before", unit: "day", count: 30, calendar: false }), "before the last 30 days, rolling (until Feb 13, 2026, 11:59 AM)");
    assert.equal(say({ direction: "last", unit: "month", count: 1, includeCurrent: false }), "last 1 month, current period excluded (Feb 2026)");
    assert.equal(say({ direction: "last", unit: "month", count: 3, includeCurrent: false }, MENU.de, "de-DE"), "letzte 3 Monate, ohne den laufenden Zeitraum (Dez. 2025–Feb. 2026)");
    assert.equal(say({ direction: "last", unit: "year", count: 1, anchor: "2025-06-30" }), "last 1 year, counted from Jun 30, 2025 (Jan 1, 2025 – Dec 31, 2025)");
    assert.equal(say({ direction: "next", unit: "week", count: 2 }, MENU.de, "de-DE"), "nächste 2 Wochen (09.03.2026 – 22.03.2026)");
    assert.equal(say({ direction: "before", unit: "year", count: 1 }, MENU.de, "de-DE"), "vor dem letzten 1 Jahr (bis 31.12.2025)");
    // the menus' own ranges keep their words
    assert.equal(say({ direction: "last", unit: "year", count: 2 }), "last 2 years (2025–2026)");
    const loaded = norm({ version: 2, rows: ["Released"], filters: [{ field: "Released", type: "relative", direction: "next", unit: "year", count: 1, blanks: "exclude" }] });
    assert.deepEqual(quickChoice(loaded, "Released", ruleKind(data, loaded, "Released")).id, "next");
});

test("a comparison of dates by another precision says its unit", () => {
    const say = (f) => compareText({ op: "=", ...f }, MENU.en, "en-US", { date: true });
    assert.equal(say({ value: "2026-02-01", precision: "month" }), "Feb 2026");
    assert.equal(say({ op: ">=", value: "2026-04-01", precision: "quarter" }), "from Q2 2026");
    assert.equal(say({ op: "<", value: "2026-01-01", precision: "year" }), "before 2026");
    assert.equal(say({ value: "2026-03-01T14:00", precision: "hour" }), "Mar 1, 2026, 2:00 PM");
    assert.equal(say({ value: "2026-03-01" }), "Mar 1, 2026");
});

test("search: a quick choice found takes the place of the one set, keeps a range that is a rule and the blanks as the rules keep them", () => {
    const fk = ruleKind(data, byYear, YEAR);
    // a quick choice that keeps the blanks, and an inverted range (a rule)
    const rule = { field: YEAR, type: "relative", unit: "year", count: 1, not: true, blanks: "include" };
    const view = norm(setRule(setQuickRange(byYear, YEAR, { unit: "year", count: 5, blanks: "include" }, null), YEAR, null, rule));
    assert.equal(quickChoice(view, YEAR, fk).count, 5);
    const topics = axisTopics({ view, zone: "rows", index: 0, field: YEAR, types, labels: MENU.en, locale: "en-US", encoded: data });
    const hit = searchHits(searchEntries(topics, "last 3 years"), "last 3 years", "en-US").hits[0];
    const ranges = filtersOf(hit.choice.change().view, YEAR, ["relative"]);
    assert.deepEqual(ranges.map((f) => [f.count, f.not, f.blanks]), [[3, false, "include"], [1, true, "include"]]);
});

test("a rolling range from a date of its own says its days, not midnight as a time; a range with a time keeps it (review)", () => {
    const now = "2026-03-15T12:00:00Z";
    const say = (f, L = MENU.en, locale = "en-US") => relativeText({ blanks: "exclude", not: false, includeCurrent: true, ...f }, L, locale, "UTC", now);
    // rolling 3 months counted from Jun 30, 2024: from midnight Mar 30 to midnight Jun 30, both kept
    assert.equal(say({ direction: "last", unit: "month", count: 3, calendar: false, anchor: "2024-06-30" }), "last 3 months, rolling, counted from Jun 30, 2024 (Mar 30, 2024 – Jun 30, 2024)");
    assert.equal(say({ direction: "before", unit: "day", count: 30, calendar: false, anchor: "2024-06-30" }), "before the last 30 days, rolling, counted from Jun 30, 2024 (until May 30, 2024)");
    // counted from now: the minutes stay
    assert.equal(say({ direction: "before", unit: "day", count: 30, calendar: false }), "before the last 30 days, rolling (until Feb 13, 2026, 11:59 AM)");
});

test("the quick choice reads a rolling range as rolling, not as whole periods (review)", () => {
    const dateKind = ruleKind(data, norm({ rows: ["Released"] }), "Released");
    const rolling = norm(setQuickRange(norm({ rows: ["Released"] }), "Released", { direction: "last", unit: "month", count: 3, calendar: false }));
    const read = quickChoice(rolling, "Released", dateKind);
    assert.deepEqual([read.id, read.unit, read.count, read.calendar], ["last", "month", 3, false]);
    const whole = quickChoice(norm(setQuickRange(norm({ rows: ["Released"] }), "Released", { direction: "last", unit: "month", count: 3 })), "Released", dateKind);
    assert.equal(whole.calendar, true);
});

test("Counted back from: every relative range of the field takes the reference, the rules' ranges too (review)", () => {
    const base = norm({
        version: 2,
        rows: ["Released"],
        filters: [
            { field: "Released", type: "relative", unit: "year", count: 3, blanks: "exclude" },
            { field: "Released", type: "relative", direction: "next", unit: "hour", count: 2, blanks: "exclude" },
            { field: "Region", type: "text", op: "contains", value: "o", blanks: "exclude" }
        ]
    });
    const latest = setAnchor(base, "Released", "latest");
    assert.deepEqual(filtersOf(latest, "Released", ["relative"]).map((f) => f.anchor), ["latest", "latest"]);
    assert.deepEqual(filtersOf(latest, "Region"), filtersOf(base, "Region"));
    // today is the default: not written
    assert.deepEqual(filtersOf(setAnchor(latest, "Released", "today"), "Released", ["relative"]).map((f) => "anchor" in f), [false, false]);
});
