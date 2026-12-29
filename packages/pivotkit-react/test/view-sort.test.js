// Calendar and custom orders, Top N and sorting from table headers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePivot, encode, normalize, toGrid } from "pivotkit-core";
import { addField, setSort, withHostOrders, sortEntry, ownOrderOf, shownSort } from "../src/view-ops.js";
import { headerSortTarget, headerSortState, nextHeaderSort } from "../src/header-sort.js";
import { setTopFilter } from "../src/menu-ops.js";
import { sortText } from "../src/names.js";
import { LABELS, fill } from "../src/labels.js";
// the German first-load texts: pivotkit-react adds them as it loads (deferred.js)
import "../src/deferred.js";
import { data, norm, empty } from "./view-data.js";

test("Top N on a field in calendar order ranks by its value; Default order brings the calendar back (#1297)", () => {
    const months = encode([
        { Month: "Jan", Units: 2 }, { Month: "Feb", Units: 9 }, { Month: "Mar", Units: 5 }, { Month: "Apr", Units: 1 }
    ]);
    const units = { field: "Units", agg: "sum" };
    const v = normalize({ rows: ["Month"], values: [units] }, months).view;
    const shown = (view) => computePivot(months, normalize(view, months).view).rowRoot.children.map((n) => n.key);
    assert.deepEqual(shown(v), ["Jan", "Feb", "Mar", "Apr"], "the calendar order needs no sort entry");
    // the calendar order is the field's default order: Top N ranks the months it keeps by their value
    const top = setTopFilter(v, "Month", { count: 3, bottom: false, by: units });
    assert.deepEqual(top.sort, [{ field: "Month", by: "value", order: "desc", value: units }]);
    assert.deepEqual(shown(top), ["Feb", "Mar", "Jan"]);
    // "Default order" removes the sort entry: the kept months come in calendar order again
    assert.deepEqual(shown(setSort(top, "Month", null)), ["Jan", "Feb", "Mar"]);
});

test("a field's own order: the host's, else the calendar order of month names, said as Calendar order (#1297)", () => {
    const months = encode([{ Month: "Jan", Region: "North" }, { Month: "Feb", Region: "South" }, { Month: "Mar", Region: "West" }]);
    const v = normalize({ rows: ["Month", "Region"] }, months).view;
    assert.equal(ownOrderOf(v, "Month", months), "calendar");
    assert.equal(ownOrderOf(v, "Month", months, ["Mar", "Jan"]), "host", "the host's order wins");
    assert.equal(ownOrderOf(v, "Region", months), null);
    assert.equal(ownOrderOf(v, "Region", months, []), null, "an empty order is none");
    // a grouping has items of its own, even under a column's name
    const grouped = { ...v, derived: [{ name: "Month", field: "Region", by: "first" }] };
    assert.equal(ownOrderOf(grouped, "Month", months), null);
    // without an entry the calendar order is shown, in words "Calendar order"; a host's order stays "Custom order"
    const calendar = shownSort(v, "Month", "calendar");
    assert.deepEqual([sortText(v, calendar, LABELS.en), sortText(v, calendar, LABELS.en, undefined, { state: true })], ["Calendar order", "calendar order"]);
    assert.deepEqual([sortText(v, calendar, LABELS.de), sortText(v, calendar, LABELS.de, undefined, { state: true })], ["Kalenderreihenfolge", "Kalenderreihenfolge"]);
    assert.equal(sortText(v, shownSort(v, "Month", "host"), LABELS.en), "Custom order");
    // reversed (#1410): an entry without items
    const back = shownSort(setSort(v, "Month", { by: "custom", order: "desc" }), "Month", "calendar");
    assert.deepEqual([LABELS.en, LABELS.de].flatMap((l) => [sortText(v, back, l), sortText(v, back, l, undefined, { state: true })]), ["Calendar order, reversed", "calendar order, reversed", "Kalenderreihenfolge, umgekehrt", "Kalenderreihenfolge, umgekehrt"]);
    // an entry wins: A to Z set on the month field is said as A to Z
    assert.equal(sortText(v, shownSort(setSort(v, "Month", { by: "label", order: "asc" }), "Month", "calendar"), LABELS.en), "A to Z");
});

test("Top N ranks the items it keeps by its value, largest first, unless the field has a sort of its own (#1298)", () => {
    const units = { field: "Units", agg: "sum" };
    const v = norm({ rows: ["Region"], values: [units] });
    const regions = (view) => computePivot(data, norm(view)).rowRoot.children.map((n) => n.key);
    // North 3, South 7, West 1: Top 2 keeps South and North, largest first, not A to Z
    const ranked = setTopFilter(v, "Region", { count: 2, bottom: false, by: units });
    assert.deepEqual(regions(ranked), ["South", "North"]);
    assert.deepEqual(ranked.sort, [{ field: "Region", by: "value", order: "desc", value: units }], "stored as any sort");
    // a sort the person set stays
    const sorted = setSort(v, "Region", { by: "label", order: "desc" });
    assert.deepEqual(setTopFilter(sorted, "Region", { count: 2, bottom: false, by: units }).sort, sorted.sort);
    // a new count, Off and Bottom N keep the sort: it is an ordinary sort, the person's alike too
    assert.deepEqual(setTopFilter(ranked, "Region", { count: 1, bottom: false, by: units }, ranked.filters[0]).sort, ranked.sort);
    assert.deepEqual(setTopFilter(ranked, "Region", null).sort, ranked.sort);
    assert.deepEqual(setTopFilter(ranked, "Region", { count: 2, bottom: true, by: units }, ranked.filters[0]).sort, ranked.sort);
    const ownLargest = setSort(v, "Region", { by: "value", order: "desc", value: units });
    assert.deepEqual(setTopFilter(setTopFilter(ownLargest, "Region", { count: 2, bottom: false, by: units }), "Region", null).sort, ownLargest.sort);
    // Bottom N turned into Top N sorts as Top N turned on
    const bottom = setTopFilter(v, "Region", { count: 2, bottom: true, by: units });
    assert.deepEqual(setTopFilter(bottom, "Region", { count: 2, bottom: false, by: units }, bottom.filters[0]).sort, ranked.sort);
    // an edit writes no sort: a Top N from a template keeps its order, and A to Z set afterwards stays
    const template = norm({ rows: ["Region"], values: [units], filters: [{ field: "Region", type: "top", count: 2, bottom: false, by: units }] });
    assert.deepEqual(setTopFilter(template, "Region", { count: 3, bottom: false, by: units }, template.filters[0]).sort, []);
    const aToZ = setSort(ranked, "Region", null);
    assert.deepEqual(setTopFilter(aToZ, "Region", { count: 3, bottom: false, by: units }, aToZ.filters[0]).sort, []);
    // a sort the person set otherwise stays on Off
    assert.deepEqual(setTopFilter(sorted, "Region", null).sort, sorted.sort);
    // a new value: the sort Top N wrote follows it; a sort the person set by a value stays
    const count = { field: "Units", agg: "count" };
    assert.deepEqual(setTopFilter(ranked, "Region", { count: 2, bottom: false, by: count }, ranked.filters[0]).sort, [{ field: "Region", by: "value", order: "desc", value: count }]);
    const ascending = setSort(ranked, "Region", { by: "value", order: "asc", value: units });
    assert.deepEqual(setTopFilter(ascending, "Region", { count: 2, bottom: false, by: count }, ascending.filters[0]).sort, ascending.sort);
    const byOther = setSort(ranked, "Region", { by: "value", order: "desc", value: { field: "Units", agg: "max" } });
    assert.deepEqual(setTopFilter(byOther, "Region", { count: 2, bottom: false, by: count }, byOther.filters[0]).sort, byOther.sort);
    // Bottom N and a field outside Rows and Columns get no sort
    assert.deepEqual(setTopFilter(v, "Region", { count: 2, bottom: true, by: units }).sort, []);
    assert.deepEqual(setTopFilter(norm({ filters: [{ field: "Region", type: "in", items: [], not: true }], values: [units] }), "Region", { count: 2, bottom: false, by: units }).sort, []);
});

test("a saved view sorts a field by the host's order when it has no sort entry of its own", () => {
    const orderOf = (field) => (field.toLowerCase() === "product" ? ["B", "A"] : undefined);
    const v = norm({ rows: ["Region"], cols: ["Product"], values: [{ field: "Units", agg: "sum" }] });
    const ordered = withHostOrders(v, orderOf);
    assert.deepEqual(ordered.sort, [{ field: "Product", by: "custom", order: "asc", items: ["B", "A"] }]);
    assert.deepEqual(computePivot(data, ordered).colRoot.children.map((n) => n.key), ["B", "A"]);
    // an entry of the view wins, "A to Z" included; nothing to add: the same view
    const own = norm({ ...v, sort: [{ field: "Product", by: "label", order: "asc" }] });
    assert.equal(withHostOrders(own, orderOf), own);
    assert.equal(withHostOrders(v, () => undefined), v);
    // a custom sort without items means the host's order too, in its own direction (#1410)
    const reversed = norm({ ...v, sort: [{ field: "Product", by: "custom", order: "desc" }] });
    assert.deepEqual(withHostOrders(reversed, orderOf).sort, [{ field: "Product", by: "custom", order: "desc", items: ["B", "A"] }]);
    assert.equal(withHostOrders(reversed, () => undefined), reversed);
    // a grouping has items of its own
    const grouped = norm({ rows: ["Date (month)"], derived: [{ name: "Date (month)", field: "Date", by: "month" }] });
    assert.equal(withHostOrders(grouped, () => [1, 2]), grouped);
});

test("a field with the host's custom order is sorted in it when placed on an axis", () => {
    const order = ["West", "North"];
    let v = addField(empty, "Region", "rows", { type: "string", defaults: { order } });
    assert.deepEqual(norm(v).sort, [{ field: "Region", by: "custom", order: "asc", items: ["West", "North"] }]);
    assert.deepEqual(computePivot(data, v).rowRoot.children.map((n) => n.key), ["West", "North", "South"]);
    // moved to Columns, the field keeps its sort; a sort chosen in the view is not replaced
    v = addField(setSort(v, "Region", { by: "label", order: "desc" }), "Region", "cols", { type: "string", defaults: { order } });
    assert.deepEqual(norm(v).sort, [{ field: "Region", by: "label", order: "desc" }]);
    // a date placed grouped has items of its own
    const d = addField(empty, "Date", "rows", { type: "date", dateUnit: "yearMonth", groupName: "Date (Month)", defaults: { order: ["2026-01-05"] } });
    assert.deepEqual(d.sort, []);
});

test("sort by a chosen value and top N by a chosen value reach the engine", () => {
    const v0 = norm({ rows: ["Region"], values: [{ field: "Units", agg: "sum" }, { field: "Units", agg: "min" }] });
    const minUnits = { field: "Units", agg: "min" };
    const sorted = setSort(v0, "Region", { by: "value", order: "asc", value: minUnits });
    assert.deepEqual(normalize(sorted, data).view.sort, [{ field: "Region", by: "value", order: "asc", value: minUnits }]);
    const top = setTopFilter(v0, "Region", { count: 1, bottom: true, by: minUnits });
    assert.deepEqual(normalize(top, data).view.filters, [{ field: "Region", type: "top", count: 1, bottom: true, by: minUnits, ties: "first" }]);
    assert.deepEqual(computePivot(data, top).rowRoot.children.map((n) => n.key), ["West"]);
});

test("a table header sorts: a value's header the innermost row field by it, a row field's name by label (#55)", () => {
    const typeOf = (f) => data.schema.fields.find((x) => x.name === f)?.type;
    const headers = (v) => {
        const grid = toGrid(computePivot(data, v));
        return grid.rows[grid.headerRows - 1].filter(Boolean);
    };
    const units = { field: "Units", agg: "sum" };
    // one value, no column field: its header sorts the innermost row field (Product), the corner names sort themselves
    let v = norm({ rows: ["Region", "Product"], values: [{ field: "Units", agg: "sum" }] });
    const targets = headers(v).map((c) => headerSortTarget(v, c, typeOf));
    assert.deepEqual(targets, [{ field: "Region" }, { field: "Product" }, { field: "Product", ref: units }]);
    // with a column field and two values: each value's header sorts by it in its column (#70), the
    // grand total column's over the whole row
    v = norm({ rows: ["Region"], cols: ["Product"], values: [{ field: "Units", agg: "sum" }, { agg: "count" }] });
    const sortable = headers(v).map((c) => headerSortTarget(v, c, typeOf)).filter((t) => t?.ref);
    assert.deepEqual(sortable.filter((t) => !t.column), [{ field: "Region", ref: units }, { field: "Region", ref: { field: null, agg: "count" } }]);
    assert.ok(sortable.some((t) => t.column?.length === 1 && t.ref.agg === "count"));
    // no row field, a value that gives no number: nothing to sort
    assert.equal(headerSortTarget(norm({ values: [{ field: "Units", agg: "sum" }] }), { kind: "colHeader", valueIndex: 0, colPath: [] }, typeOf), null);
    const listed = norm({ rows: ["Region"], values: [{ field: "Product", agg: "listUnique" }] });
    assert.equal(headerSortTarget(listed, { kind: "colHeader", valueIndex: 0, colPath: [] }, typeOf), null);
    // a column field's name sorts that field (#70)
    assert.deepEqual(headerSortTarget(norm({ rows: ["Region"], cols: ["Product"] }), { kind: "corner", field: "Product" }, typeOf), { field: "Product" });
});

test("a click on a value's header: largest first, smallest first, the default order; on a row field's name: A to Z and Z to A (#55)", () => {
    const units = { field: "Units", agg: "sum" };
    const byValue = { field: "Region", ref: units };
    const click = (v, target, own = null) => setSort(v, target.field, nextHeaderSort(v, target, own));
    let v = norm({ rows: ["Region"], values: [{ field: "Units", agg: "sum" }] });
    assert.deepEqual(headerSortState(v, byValue), { order: null, chosen: false });
    v = click(v, byValue);
    assert.deepEqual(v.sort, [{ field: "Region", by: "value", order: "desc", value: units }]);
    assert.deepEqual(headerSortState(v, byValue), { order: "descending", chosen: true });
    v = click(v, byValue);
    assert.deepEqual(v.sort, [{ field: "Region", by: "value", order: "asc", value: units }]);
    assert.deepEqual(headerSortState(v, byValue), { order: "ascending", chosen: true });
    v = click(v, byValue);
    assert.deepEqual(v.sort, []);
    // the row field's name: the default A to Z (no entry, not chosen), then Z to A, then A to Z (the entry goes, as the chip menu's)
    const byLabel = { field: "Region" };
    assert.deepEqual(headerSortState(v, byLabel), { order: "ascending", chosen: false });
    v = click(v, byLabel);
    assert.deepEqual(v.sort, [{ field: "Region", by: "label", order: "desc" }]);
    assert.deepEqual(headerSortState(v, byLabel), { order: "descending", chosen: true });
    assert.deepEqual(click(v, byLabel).sort, []);
    // from a sort by a value the name goes to A to Z; the value's header to largest first
    v = click(click(v, byValue), byLabel);
    assert.deepEqual(v.sort, []);
    // a field with the host's order: A to Z stays an entry, and a value's sort turned off gives the field's default back
    const custom = setSort(v, "Region", { by: "custom", order: "asc", items: ["West"] });
    assert.deepEqual(headerSortState(custom, byLabel), { order: "other", chosen: false });
    assert.deepEqual(nextHeaderSort(custom, byLabel, "host"), { by: "label", order: "asc" });
    assert.deepEqual(nextHeaderSort(custom, byLabel, null), null);
    assert.deepEqual(headerSortState(custom, byValue), { order: null, chosen: false });
    // a field in calendar order without an entry (month names, #1297): "other", and a click gives A to Z as an entry
    assert.deepEqual(headerSortState(v, byLabel, "calendar"), { order: "other", chosen: false });
    assert.deepEqual(nextHeaderSort(v, byLabel, "calendar"), { by: "label", order: "asc" });
    assert.deepEqual(nextHeaderSort(click(v, byLabel, "calendar"), byLabel, "calendar"), { by: "label", order: "desc" });
});

test("a sort by a value shows on the field's name when no value's name can show it: an outer row field, a column field (#1087)", () => {
    const units = { field: "Units", agg: "sum" };
    // Region outside Product: a value's name sorts Product, so Region's name shows Region's sort, as
    // "other": its labels are not in that order
    let v = norm({ rows: ["Region", "Product"], cols: ["Date"], values: [units], sort: [{ field: "Region", by: "value", order: "desc" }] });
    assert.deepEqual(headerSortState(v, { field: "Region" }), { order: "other", chosen: true });
    assert.deepEqual(headerSortState(v, { field: "Product" }), { order: "ascending", chosen: false });
    assert.deepEqual(headerSortState(v, { field: "Product", ref: units }), { order: null, chosen: false });
    v = setSort(v, "Region", { by: "value", order: "asc" });
    assert.deepEqual(headerSortState(v, { field: "Region" }), { order: "other", chosen: true });
    // a column field sorted by a value: its name in the corner
    v = setSort(v, "Date", { by: "value", order: "desc" });
    assert.deepEqual(headerSortState(v, { field: "Date" }), { order: "other", chosen: true });
    // with Product sorted Z to A too, both names show a sort: Region "other", Product descending
    v = setSort(v, "Product", { by: "label", order: "desc" });
    assert.deepEqual([headerSortState(v, { field: "Region" }), headerSortState(v, { field: "Product" })], [{ order: "other", chosen: true }, { order: "descending", chosen: true }]);
});

test("the innermost row field's sort by a value shows on its name, also where no value's name shows it (#1219)", () => {
    const typeOf = (f) => data.schema.fields.find((x) => x.name === f)?.type;
    const units = { field: "Units", agg: "sum" };
    const count = { field: null, agg: "count" };
    // the sort each header of the table shows, by the header's text, for the headers that show one
    const shown = (view) => {
        const v = norm(view);
        const grid = toGrid(computePivot(data, v));
        const cells = grid.rows.slice(0, grid.headerRows).flat().filter(Boolean);
        return cells.flatMap((cell) => {
            const target = headerSortTarget(v, cell, typeOf);
            const state = target && headerSortState(v, target);
            return state?.chosen ? [[cell.text, state.order]] : [];
        });
    };
    const base = { rows: ["Region"], cols: ["Product"] };
    // one value: the field's name and the value's name over the whole row
    assert.deepEqual(shown({ ...base, values: [units], sort: [{ field: "Region", by: "value", order: "desc", value: units }] }), [["Region", "other"], ["Sum of Units", "descending"]]);
    // two values without the Grand Total column: no value's name spans the whole row
    const noTotal = { ...base, values: [units, { agg: "count" }], totals: { grandTotalColumn: false } };
    assert.deepEqual(shown({ ...noTotal, sort: [{ field: "Region", by: "value", order: "desc", value: count }] }), [["Region", "other"]]);
    // a sort by one column that a filter hides
    const hidden = { ...base, values: [units], filters: [{ field: "Product", type: "in", items: ["B"] }] };
    assert.deepEqual(shown({ ...hidden, sort: [{ field: "Region", by: "value", order: "asc", value: units, column: ["A"] }] }), [["Region", "other"]]);
    // a value that gives no number: no value's name sorts
    const first = { field: "Product", agg: "first" };
    assert.deepEqual(shown({ ...base, values: [first], sort: [{ field: "Region", by: "value", order: "desc", value: first }] }), [["Region", "other"]]);
});

test("sortEntry: A to Z is no entry unless the field has the host's order", () => {
    assert.equal(sortEntry({ by: "label", order: "asc" }), null);
    assert.deepEqual(sortEntry({ by: "label", order: "asc" }, "host"), { by: "label", order: "asc" });
    assert.deepEqual(sortEntry({ by: "label", order: "desc" }), { by: "label", order: "desc" });
});

test("sortText names a sort as the chip menu does", () => {
    const v = norm({ rows: ["Region"], values: [{ field: "Units", agg: "sum" }] });
    const en = LABELS.en;
    assert.equal(sortText(v, { by: "value", order: "desc", value: { field: "Units", agg: "sum" } }, en), "Largest Sum of Units first");
    assert.equal(sortText(v, { by: "label", order: "desc" }, en), "Z to A");
    assert.equal(sortText(v, { by: "custom", order: "asc" }, en), "Custom order");
    assert.equal(fill(LABELS.de.headerSorted, { field: "Region", order: sortText(v, { by: "label", order: "asc" }, LABELS.de) }), "Region sortiert: A bis Z");
});
