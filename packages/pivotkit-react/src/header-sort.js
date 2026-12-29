/* The field or value a table header sorts, the order it shows and what the next click does. */
import { axisOf, numericResult, sameRef, shownSort, sortEntry, sortOf } from "./view-ops.js";

/** @typedef {{ field: string, ref?: { field: string | null, agg: string }, column?: any[] }} HeaderSortTarget */

/**
 * What a click on a header of the table sorts: a field's name in the corner sorts that field by label
 * (a row field or a column field); a value's name sorts the innermost row field by that value, over
 * the whole row (an empty column path: the one value header over all columns, the values without
 * column fields, the grand total column) or in its column (#70: the column's path; with several values a
 * subtotal column's too). With one value, the innermost column's own label stands for its column; a
 * subtotal column's has no value name to click and does not sort. Only a value that gives
 * a number (numericResult). Null for every other header.
 * @param {any} view
 * @param {{ kind: string, field?: string, valueIndex?: number, colPath?: any[], total?: number }} cell  a header cell of the grid
 * @param {(field: string) => string | undefined} typeOf  the column type of a field
 * @returns {HeaderSortTarget | null}
 */
export function headerSortTarget(view, cell, typeOf) {
    if (cell.kind === "corner") {
        return cell.field && axisOf(view, cell.field) ? { field: cell.field } : null;
    }
    if (cell.kind !== "colHeader") {
        return null;
    }
    // a value's name: over all columns (no path), or in one column (#70); with one value, the
    // innermost column's own label stands for its column
    const single = view.values.length === 1;
    const column = cell.valueIndex !== undefined ? cell.colPath ?? [] : single && cell.colPath?.length === view.cols.length ? cell.colPath : null;
    if (!column) {
        return null;
    }
    const spec = view.values[cell.valueIndex ?? 0];
    if (!spec || !view.rows.length || !numericResult(spec, spec.field ? typeOf(spec.field) ?? "string" : "number")) {
        return null;
    }
    const target = { field: view.rows.at(-1), ref: { field: spec.field ?? null, agg: spec.agg } };
    return column.length ? { ...target, column } : target;
}

/** A value header matches both the measure and its column path. An empty path means the whole row. */
const sortsColumn = (sort, target) =>
    sort?.by === "value" && sameRef(sort.value, target.ref) && JSON.stringify(sort.column ?? []) === JSON.stringify(target.column ?? []);

/**
 * The sort a header shows (aria-sort): "ascending", "descending", "other" (a custom order, or a
 * field's name sorted by a value), or null when the rows are not in its order; `chosen` when a sort
 * entry of the view puts them in it (the default A to Z of a field without an entry is not chosen).
 * A field's name shows its sort by label and its sort by a value, as "other": its labels are not in
 * that order (#1087). The innermost field in Rows shows it too. Its value's name shows it as well,
 * but only while that name is on screen: not with several values and no Grand Total column (#1219).
 * A field in its calendar order without an entry shows "other", as a custom order does.
 * @param {any} view
 * @param {HeaderSortTarget} target
 * @param {import("./view-ops.js").OwnOrder} [own]  the field's own order (ownOrderOf)
 * @returns {{ order: "ascending" | "descending" | "other" | null, chosen: boolean }}
 */
export function headerSortState(view, target, own) {
    const s = target.ref ? sortOf(view, target.field) : shownSort(view, target.field, own);
    const word = (order) => (order === "desc" ? "descending" : "ascending");
    if (target.ref) {
        return sortsColumn(s, target) ? { order: word(s.order), chosen: true } : { order: null, chosen: false };
    }
    if (!s) {
        return { order: "ascending", chosen: false };
    }
    if (s.by === "label") {
        return { order: word(s.order), chosen: true };
    }
    // a sort by a value or a custom order: "other"; a custom order is not counted as chosen here
    return { order: "other", chosen: s.by === "value" };
}

/**
 * The field's sort entry after a click on a header (setSort's argument): a value's header goes from
 * largest first to smallest first to no sort by it (the field's default order); a row field's name
 * from A to Z to Z to A and back, and to A to Z from a sort by a value or a custom order.
 * @param {any} view
 * @param {HeaderSortTarget} target
 * @param {import("./view-ops.js").OwnOrder} [own]  the field's own order (ownOrderOf)
 */
export function nextHeaderSort(view, target, own) {
    const s = sortOf(view, target.field);
    if (target.ref) {
        const mine = sortsColumn(s, target);
        const next = { by: "value", order: mine ? "asc" : "desc", value: mine ? s.value : target.ref };
        return mine && s.order === "asc" ? null : target.column ? { ...next, column: target.column } : next;
    }
    // from a field's own order (a custom one, or the calendar without an entry) to A to Z first
    const desc = (!s && !own) || (s?.by === "label" && s.order === "asc");
    return sortEntry({ by: "label", order: desc ? "desc" : "asc" }, own);
}
