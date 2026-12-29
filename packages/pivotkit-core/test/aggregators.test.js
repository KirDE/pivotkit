import { test } from "node:test";
import assert from "node:assert/strict";
import { AGGREGATOR_ALIASES, aggregatorsFor, CATALOG, computePivot, encode, findNode, validate } from "../src/index.js";
import { SALES } from "./fixtures.js";

const data = encode(SALES);
// Units: 3, 5, 2, 7, 1, (blank), 4, 6
const grand = (value, rows = []) => {
    const r = computePivot(data, { rows, values: [value] });
    return { r, total: r.value(r.rowRoot, r.colRoot, 0), at: (key) => r.value(findNode(r, "rows", [key]), r.colRoot, 0) };
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);

test("count counts non-blank values of a field, or rows without a field", () => {
    assert.equal(grand({ field: "Units", agg: "count" }).total, 7);
    assert.equal(grand({ agg: "count" }).total, 8);
    assert.equal(grand({ field: "Region", agg: "count" }).total, 7);
});

test("countUnique and listUnique ignore blanks and list in natural order", () => {
    assert.equal(grand({ field: "Rep", agg: "countUnique" }).total, 5);
    assert.equal(grand({ field: "Rep", agg: "listUnique" }).total, "Ann, Bob, Cid, Dee, Eve");
    assert.equal(grand({ field: "Rep", agg: "listUnique" }, ["Region"]).at("South"), "Cid, Dee");
    assert.equal(grand({ field: "Region", agg: "countUnique" }).total, 3);
});

test("sum, average, median, min, max", () => {
    assert.equal(grand({ field: "Units", agg: "sum" }).total, 28);
    const average = grand({ field: "Units", agg: "average" });
    assert.deepEqual(average.r.valueTypes, ["number"]);
    assert.equal(average.total, 4);
    assert.equal(grand({ field: "Units", agg: "median" }).total, 4);
    assert.equal(grand({ field: "Units", agg: "median" }, ["Region"]).at("North"), 3);
    // even count: the mean of the two middle values (7 and 1)
    assert.equal(grand({ field: "Units", agg: "median" }, ["Region"]).at("South"), 4);
    assert.equal(grand({ field: "Units", agg: "min" }).total, 1);
    assert.equal(grand({ field: "Units", agg: "max" }).total, 7);
});

test("sample and population variance and standard deviation", () => {
    // deviations from the mean 4: 1 1 4 9 9 0 4 -> 28
    close(grand({ field: "Units", agg: "var" }).total, 28 / 6);
    close(grand({ field: "Units", agg: "varp" }).total, 4);
    close(grand({ field: "Units", agg: "stdev" }).total, Math.sqrt(28 / 6));
    close(grand({ field: "Units", agg: "stdevp" }).total, 2);
    // one value: no sample variance, population variance 0
    assert.equal(grand({ field: "Units", agg: "var" }, ["Region"]).at("West"), null);
    assert.equal(grand({ field: "Units", agg: "varp" }, ["Region"]).at("West"), 0);
});

test("first and last follow the natural order of the values (PivotTable.js)", () => {
    assert.equal(grand({ field: "Rep", agg: "first" }).total, "Ann");
    assert.equal(grand({ field: "Rep", agg: "last" }).total, "Eve");
    assert.equal(grand({ field: "Units", agg: "first" }).total, 1);
    assert.equal(grand({ field: "Units", agg: "last" }).total, 7);
});

test("only first, last and listUnique need the sort order of a measure's field", () => {
    const d = encode([{ t: "Item 10", v: 2 }, { t: "Item 2", v: 1 }]);
    const ordered = ["first", "last", "listUnique"];
    const others = CATALOG.aggregators.filter((agg) => !ordered.includes(agg));
    // With no axes or derived fields the cache holds only the sort orders the measures use.
    const values = others.map((agg) => ({ field: "v", agg }));
    computePivot(d, { values: [...values, { field: "t", agg: "count" }, { field: "t", agg: "countUnique" }] }, { strict: true });
    assert.equal(d.cache.size, 0);
    const r = computePivot(d, { values: ordered.map((agg) => ({ field: "t", agg })) });
    assert.deepEqual(ordered.map((_, i) => r.value(r.rowRoot, r.colRoot, i)), ["Item 2", "Item 10", "Item 2, Item 10"]);
    assert.equal(d.cache.size, 1, "all three share the field's sort order");
});

test("cells with rows but no numbers: sum 0, the others blank", () => {
    const d = encode([{ k: "x", v: null }, { k: "x", v: 1 }]);
    const r = computePivot(d, { rows: ["k"], values: ["sum", "average", "min", "max", "median", "stdev"].map((agg) => ({ field: "v", agg })), filters: [{ field: "v", type: "include", items: [null] }] });
    const x = findNode(r, "rows", ["x"]);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((vi) => r.value(x, r.colRoot, vi)), [0, null, null, null, null, null]);
});

test("dates: min, max and median are dates; sum of dates is refused", () => {
    const r = computePivot(data, { values: [{ field: "Date", agg: "min" }, { field: "Date", agg: "max" }, { field: "Date", agg: "sum" }] });
    assert.equal(r.values.length, 2);
    assert.deepEqual(r.valueTypes, ["date", "date"]);
    assert.equal(r.value(r.rowRoot, r.colRoot, 0), Date.UTC(2025, 11, 31));
    assert.equal(r.value(r.rowRoot, r.colRoot, 1), Date.UTC(2026, 3, 30));
});

test("booleans sum as 1 and 0", () => {
    const d = encode([{ ok: true }, { ok: false }, { ok: true }, { ok: null }]);
    const r = computePivot(d, { values: [{ field: "ok", agg: "sum" }, { field: "ok", agg: "average" }] });
    assert.equal(r.value(r.rowRoot, r.colRoot, 0), 2);
    close(r.value(r.rowRoot, r.colRoot, 1), 2 / 3);
});

test("subtotal medians come from the rows, not from the medians below", () => {
    const d = encode([
        { g: "a", h: "x", v: 1 }, { g: "a", h: "x", v: 2 }, { g: "a", h: "x", v: 3 }, { g: "a", h: "y", v: 100 }
    ]);
    const r = computePivot(d, { rows: ["g", "h"], values: [{ field: "v", agg: "median" }] });
    // medians below are 2 and 100; the rows of "a" are 1 2 3 100
    assert.equal(r.value(findNode(r, "rows", ["a"]), r.colRoot, 0), 2.5);
});

test("the field type determines the available aggregators, and only counts and sums add up", () => {
    const all = ["count", "countUnique", "listUnique", "sum", "average", "median", "min", "max", "stdev", "stdevp", "var", "varp", "first", "last"];
    for (const type of ["number", "boolean", "null"]) assert.deepEqual(aggregatorsFor(type), all);
    assert.deepEqual(aggregatorsFor("date"), ["count", "countUnique", "listUnique", "average", "median", "min", "max", "first", "last"]);
    assert.deepEqual(aggregatorsFor("string"), ["count", "countUnique", "listUnique", "first", "last"]);
    assert.deepEqual(CATALOG.additiveAggregators, ["count", "sum"]);
});

test("aliases are suggestions only, and the name must be a string", () => {
    const aliases = { avg: "average", mean: "average", cnt: "count", total: "sum", distinct: "countUnique", stddev: "stdev" };
    assert.deepEqual(AGGREGATOR_ALIASES, aliases);
    for (const [agg, suggestion] of Object.entries(aliases)) {
        const { errors } = validate({ values: [{ field: "Units", agg }] }, data.schema);
        assert.deepEqual(errors.map((e) => [e.code, e.params]), [["unknownAggregator", { value: agg, suggestion }]]);
    }
    const { errors } = validate({ values: [{ field: "Units", agg: ["sum"] }] }, data.schema);
    assert.deepEqual(errors.map((e) => e.code), ["unknownAggregator"]);
});

test("first and last keep dates and numbers, turn booleans into text and skip blanks", () => {
    const d = encode([{ g: "none", ok: null }, { g: "both", ok: true }, { g: "both", ok: false }, { g: "both", ok: null }]);
    const values = ["first", "last"].map((agg) => ({ field: "ok", agg }));
    const r = computePivot(d, { rows: ["g"], values });
    const pair = (key) => values.map((_, i) => r.value(findNode(r, "rows", [key]), r.colRoot, i));
    assert.deepEqual(r.valueTypes, ["text", "text"]);
    assert.deepEqual(pair("both"), ["false", "true"]);
    assert.deepEqual(pair("none"), [null, null]);
    const sales = computePivot(data, { values: ["Date", "Units", "Rep"].flatMap((field) => ["first", "last"].map((agg) => ({ field, agg }))) });
    assert.deepEqual(sales.valueTypes, ["date", "date", "number", "number", "text", "text"]);
    assert.deepEqual(sales.values.map((_, i) => sales.value(sales.rowRoot, sales.colRoot, i)), [Date.UTC(2025, 11, 31), Date.UTC(2026, 3, 30), 1, 7, "Ann", "Eve"]);
});

test("a list counts each distinct label and separator once per cell, including the total", () => {
    const d = encode([{ g: "x", v: "B" }, { g: "x", v: "AA" }, { g: "x", v: "B" }, { g: "y", v: "AA" }, { g: "z", v: null }]);
    const view = { rows: ["g"], values: ["listUnique", "countUnique"].map((agg) => ({ field: "v", agg })) };
    // "AA, B" in x and in the total, "AA" in y, nothing in z.
    const r = computePivot(d, view, { limits: { listText: 12 } });
    assert.deepEqual(r.valueTypes, ["text", "number"]);
    const z = findNode(r, "rows", ["z"]);
    assert.equal(r.value(z, r.colRoot, 0), null);
    assert.equal(r.value(z, r.colRoot, 1), 0);
    assert.deepEqual(r.listOf(z, r.colRoot, 0), { values: [], separator: ", " });
    assert.deepEqual(r.listOf(r.rowRoot, r.colRoot, 0), { values: ["AA", "B"], separator: ", " });
    assert.equal(r.value(r.rowRoot, r.colRoot, 0), "AA, B");
    assert.equal(r.value(r.rowRoot, r.colRoot, 1), 2);
    assert.throws(() => computePivot(d, view, { limits: { listText: 11 } }), { code: "LIMIT_EXCEEDED", details: { limit: "listText", value: 12, max: 11 } });
});

test("countUnique, listUnique and median each charge ten updates per row in a single cell", () => {
    for (const agg of ["countUnique", "listUnique", "median"]) {
        const view = { values: [{ field: "Units", agg }] };
        assert.throws(() => computePivot(data, view, { limits: { work: 79 } }), { code: "LIMIT_EXCEEDED", details: { limit: "work", value: 80, max: 79 } });
        const r = computePivot(data, view, { limits: { work: 80 } });
        assert.equal(r.value(r.rowRoot, r.colRoot, 0), { countUnique: 7, listUnique: "1, 2, 3, 4, 5, 6, 7", median: 4 }[agg]);
    }
});
