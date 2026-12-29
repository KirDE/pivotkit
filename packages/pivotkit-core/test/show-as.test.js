import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG, computePivot, encode, findNode, numberRepeats, toGrid, validate } from "../src/index.js";
import { toEChartsOption } from "../src/chart.js";
import { SALES } from "./fixtures.js";
import * as SHOW_AS_MODULE from "../src/show-as.js";

const data = encode(SALES);
// Sum of Units by Region x Product:
//            A   B   total
//   North    8   2   10
//   South    7   1    8
//   West     4        4
//   (blank)  6        6
//   total   25   3   28
const pivot = (showAs, rows = ["Region"]) => {
    const r = computePivot(data, { rows, cols: ["Product"], values: [{ field: "Units", agg: "sum", showAs }] });
    const at = (rowPath, colPath = []) => r.display(findNode(r, "rows", rowPath), findNode(r, "cols", colPath), 0);
    return { r, at };
};
const close = (a, b) => assert.ok(a !== null && Math.abs(a - b) < 1e-12, `${a} != ${b}`);

test("percent of grand total, row total and column total", () => {
    close(pivot("percentOfGrandTotal").at(["North"], ["A"]), 8 / 28);
    close(pivot("percentOfGrandTotal").at([], []), 1);
    close(pivot("percentOfRowTotal").at(["North"], ["A"]), 8 / 10);
    close(pivot("percentOfRowTotal").at([], ["B"]), 3 / 28);
    close(pivot("percentOfColumnTotal").at(["North"], ["A"]), 8 / 25);
    close(pivot("percentOfColumnTotal").at(["South"], []), 8 / 28);
});

test("percent of parent row and parent column", () => {
    const p = pivot({ type: "percentOfParentRow" }, ["Region", "Product"]);
    close(p.at(["North", "A"]), 8 / 10);
    close(p.at(["North"]), 10 / 28);
    close(p.at([]), 1);
    close(pivot("percentOfParentColumn").at(["North"], ["A"]), 8 / 10);
});

test("difference and percent difference from the previous item", () => {
    const d = pivot("differenceFromPrevious");
    assert.equal(d.at(["North"]), null);
    assert.equal(d.at(["South"]), -2);
    assert.equal(d.at(["West"]), -4);
    assert.equal(d.at([null]), 2);
    assert.equal(d.at([]), null);
    close(pivot("percentDifferenceFromPrevious").at(["South"]), -0.2);
    // along the columns: B minus A in each row
    const c = pivot({ type: "differenceFromPrevious", axis: "cols" });
    assert.equal(c.at(["North"], ["A"]), null);
    assert.equal(c.at(["North"], ["B"]), -6);
});

test("running total and percent running total", () => {
    const run = pivot("runningTotal");
    assert.deepEqual([["North"], ["South"], ["West"], [null], []].map((p) => run.at(p)), [10, 18, 22, 28, 28]);
    close(pivot("percentRunningTotal").at(["South"]), 18 / 28);
});

test("rank: ties share a rank, blanks are not ranked", () => {
    const desc = pivot("rankDescending");
    assert.deepEqual([["North"], ["South"], ["West"], [null]].map((p) => desc.at(p)), [1, 2, 4, 3]);
    const asc = pivot("rankAscending");
    assert.deepEqual([["North"], ["South"], ["West"], [null]].map((p) => asc.at(p)), [4, 3, 1, 2]);
    // West has no B: no rank there
    assert.equal(pivot({ type: "rankDescending", axis: "cols" }).at(["West"], ["B"]), null);
    const d = encode([{ k: "a", v: 5 }, { k: "b", v: 5 }, { k: "c", v: 1 }]);
    const r = computePivot(d, { rows: ["k"], values: [{ field: "v", agg: "sum", showAs: "rankDescending" }] });
    assert.deepEqual(["a", "b", "c"].map((k) => r.display(findNode(r, "rows", [k]), r.colRoot, 0)), [1, 1, 3]);
});

test("a gap leaves a rank and a difference blank and carries the running sum across columns", () => {
    const sparse = encode([{ k: "a", p: "X", v: -4 }, { k: "a", p: "Z", v: 4 }, { k: "b", p: "Y", v: 2 }]);
    const types = ["differenceFromPrevious", "percentDifferenceFromPrevious", "runningTotal", "percentRunningTotal", "rankAscending"];
    const r = computePivot(sparse, {
        rows: ["k"], cols: ["p"],
        values: types.map((type) => ({ field: "v", agg: "sum", showAs: { type, axis: "cols" } }))
    });
    const row = (k, type) => ["X", "Y", "Z"].map((p) => r.display(findNode(r, "rows", [k]), findNode(r, "cols", [p]), types.indexOf(type)));
    // For Z the missing Y counts as zero, so a difference exists but a percent difference does not.
    assert.deepEqual(row("a", "differenceFromPrevious"), [null, null, 4]);
    assert.deepEqual(row("a", "percentDifferenceFromPrevious"), [null, null, null]);
    assert.deepEqual(row("a", "runningTotal"), [-4, -4, 0]);
    assert.deepEqual(row("b", "runningTotal"), [0, 2, 2]);
    // The total of a is zero. The same columns have a different base for b.
    assert.deepEqual(row("a", "percentRunningTotal"), [null, null, null]);
    assert.deepEqual(row("b", "percentRunningTotal"), [0, 1, 1]);
    assert.deepEqual(row("a", "rankAscending"), [1, null, 2]);
    assert.deepEqual(row("b", "rankAscending"), [null, 1, null]);
});

test("a missing sales cell has no share and the running grand total is a whole", () => {
    assert.equal(pivot("percentOfRowTotal").at(["West"], ["B"]), null);
    assert.equal(pivot("percentRunningTotal").at([]), 1);
});

test("a running share without a base stays blank, including when calculated without a cache", () => {
    const { percentRunningTotal } = SHOW_AS_MODULE.SHOW_AS;
    const root = { parent: null, children: [] };
    const child = { parent: root, index: 0 };
    root.children.push(child);
    const context = { rowNode: root, colNode: root, rowRoot: root, colRoot: root, raw: () => null, axis: "rows" };
    assert.equal(percentRunningTotal.compute(null, context), null);
    assert.equal(percentRunningTotal.compute(null, { ...context, rowNode: child }), null);
});

test("the calculation catalogue names the axis and additive choices and the grid gives each its format", () => {
    assert.deepEqual(CATALOG.showAsAlongAxis, ["differenceFromPrevious", "percentDifferenceFromPrevious", "runningTotal", "percentRunningTotal", "rankAscending", "rankDescending"]);
    assert.deepEqual(CATALOG.additiveShowAs, ["percentOfGrandTotal", "percentOfRowTotal", "differenceFromPrevious", "runningTotal"]);
    const values = CATALOG.showAs.map((showAs) => ({ field: "Units", agg: "sum", showAs }));
    const grid = toGrid(computePivot(data, { rows: ["Region"], values }));
    const cells = grid.rows[grid.headerRows].slice(grid.rowHeaderColumns);
    assert.deepEqual(Object.fromEntries(cells.map((cell, i) => [values[i].showAs, cell.format])), {
        percentOfGrandTotal: "percent:1", percentOfRowTotal: "percent:1", percentOfColumnTotal: "percent:1",
        percentOfParentRow: "percent:1", percentOfParentColumn: "percent:1",
        differenceFromPrevious: "number:0", percentDifferenceFromPrevious: "percent:1",
        runningTotal: "number:0", percentRunningTotal: "percent:1", rankAscending: "integer", rankDescending: "integer"
    });
});

test("the grid ranks regions within each product and the subtotal columns against each other (#1579)", () => {
    const units = { field: "Units", agg: "sum" };
    const grid = toGrid(computePivot(data, {
        cols: ["Product", "Region"],
        values: [units, { ...units, showAs: "percentOfParentColumn" }, { ...units, showAs: { type: "rankDescending", axis: "cols" } }],
        totals: { colSubtotals: true }
    }));
    // A program printing this grid reads the numbers in column order. Each group has three values.
    const row = grid.rows[grid.headerRows];
    const groups = [];
    for (let i = grid.rowHeaderColumns; i < row.length; i += 3) {
        const [sum, share, rank] = row.slice(i, i + 3);
        groups.push([sum.colPath, sum.value, share.value, rank.value]);
    }
    assert.deepEqual(groups, [
        [["A", "North"], 8, 8 / 25, 1],
        [["A", "South"], 7, 7 / 25, 2],
        [["A", "West"], 4, 4 / 25, 4],
        [["A", null], 6, 6 / 25, 3],
        [["A"], 25, 25 / 28, 1],
        [["B", "North"], 2, 2 / 3, 1],
        [["B", "South"], 1, 1 / 3, 2],
        [["B"], 3, 3 / 28, 2],
        [[], 28, 1, null]
    ]);
});

test("the grid formats percent show-as as percent and keeps the raw aggregate apart", () => {
    const { r } = pivot("percentOfGrandTotal");
    const grid = toGrid(r, { locale: "en-US" });
    const north = grid.rows[grid.headerRows];
    assert.equal(north[0].text, "North");
    assert.equal(north[1].text, "28.6%");
    assert.equal(north[1].format, "percent:1");
    assert.equal(r.value(findNode(r, "rows", ["North"]), findNode(r, "cols", ["A"]), 0), 8);
});

test("running totals need an aggregator that adds up", () => {
    for (const agg of ["average", "median", "min", "countUnique"]) {
        for (const type of ["runningTotal", "percentRunningTotal"]) {
            const { errors } = validate({ rows: ["Region"], values: [{ field: "Units", agg, showAs: type }] }, data);
            assert.deepEqual(errors.map((e) => e.path), ["values[0].showAs"], `${agg} ${type}`);
            const r = computePivot(data, { rows: ["Region"], values: [{ field: "Units", agg, showAs: type }] });
            // the value stays, shown as it is
            assert.equal(r.values[0].showAs, null);
        }
    }
    for (const agg of ["sum", "count"]) {
        assert.equal(validate({ rows: ["Region"], values: [{ field: "Units", agg, showAs: "runningTotal" }] }, data).valid, true, agg);
    }
    // difference from the previous item is meaningful for an average
    assert.equal(validate({ rows: ["Region"], values: [{ field: "Units", agg: "average", showAs: "differenceFromPrevious" }] }, data).valid, true);
});

test("a percent format of the view's choice is kept for percent show-as", () => {
    const r = computePivot(data, { rows: ["Region"], values: [{ field: "Units", agg: "sum", showAs: "percentOfGrandTotal", format: "percent:2" }] });
    const grid = toGrid(r);
    assert.equal(grid.rows[grid.headerRows][1].text, "35.71%");
});

test("a value shown as a calculation is named after it", () => {
    const name = (spec, labels) => toGrid(computePivot(data, { rows: ["Region"], values: [spec] }), labels ? { labels } : undefined).valueNames[0];
    assert.equal(name({ field: "Units", agg: "sum", showAs: "percentOfGrandTotal" }), "% of grand total of Units");
    assert.equal(name({ field: "Units", agg: "average", showAs: "rankDescending" }), "Rank (largest first) of Average of Units");
    assert.equal(name({ agg: "count", showAs: "runningTotal" }), "Running total of Count");
    assert.equal(name({ field: "Units", agg: "sum", showAs: "percentOfGrandTotal", label: "Share" }), "Share", "an own name wins");
    assert.equal(name({ field: "Units", agg: "sum", showAs: "percentOfRowTotal" }, { showAsName: "{showAs} von {value}", showAs: { percentOfRowTotal: "% der Zeilensumme" } }), "% der Zeilensumme von Units");
});

test("the same value twice: the second is numbered in the table, its header and the chart's series (#581)", () => {
    const view = { rows: ["Region"], values: [{ field: "Units", agg: "sum" }, { field: "Units", agg: "sum", showAs: "percentOfGrandTotal" }, { field: "Units", agg: "sum" }] };
    const grid = toGrid(computePivot(data, view));
    assert.deepEqual(grid.valueNames, ["Sum of Units", "% of grand total of Units", "Sum of Units (2)"]);
    const header = grid.rows.slice(0, grid.headerRows).flat().map((c) => c.text);
    assert.ok(header.includes("Sum of Units (2)"), header.join(" | "));
    const series = toEChartsOption(computePivot(data, { ...view, display: "chart", chart: { type: "bar" } })).series.map((s) => s.name);
    assert.deepEqual(series, ["Sum of Units", "% of grand total of Units", "Sum of Units (2)"]);
});

test("numberRepeats numbers a name that comes again, case-insensitively", () => {
    assert.deepEqual(numberRepeats(["Sum of A", "Count", "sum of a", "Sum of A"]), ["Sum of A", "Count", "sum of a (2)", "Sum of A (3)"]);
});

test("numberRepeats skips a number another name has already", () => {
    assert.deepEqual(numberRepeats(["X", "X", "X (2)"]), ["X", "X (3)", "X (2)"]);
    assert.deepEqual(numberRepeats(["X (2)", "X", "X"]), ["X (2)", "X", "X (3)"]);
    const names = numberRepeats(["A", "A", "A (2)", "A (3)", "A"]);
    assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length);
});

test("rank and running total read each sibling group once: the work grows with the cells, not with cells x siblings", () => {
    const { SHOW_AS } = SHOW_AS_MODULE;
    // a group of n siblings under one parent, with values n-1 .. 0 and one gap
    const n = 2000;
    const parent = { parent: null, children: [] };
    for (let i = 0; i < n; i++) parent.children.push({ parent, index: i });
    const col = { parent: null };
    const values = parent.children.map((node) => (node.index === 7 ? null : n - 1 - node.index));
    for (const type of ["rankDescending", "rankAscending", "runningTotal"]) {
        let reads = 0;
        const memo = new Map();
        const raw = (r) => {
            reads++;
            return r === parent ? null : values[r.index];
        };
        const results = parent.children.map((node) => SHOW_AS[type].compute(values[node.index], { rowNode: node, colNode: col, rowRoot: parent, colRoot: col, raw, axis: "rows", memo, key: 0 }));
        // one pass over the group, plus the parent for a percent: not n per cell
        assert.ok(reads <= 2 * n, `${type}: ${reads} reads of ${n} siblings`);
        if (type === "rankDescending") {
            assert.equal(results[0], 1);
            assert.equal(results[1], 2);
            assert.equal(results[7], null);
        }
        if (type === "rankAscending") assert.equal(results[n - 1], 1);
        if (type === "runningTotal") assert.equal(results[1], 2 * n - 3);
    }
});
