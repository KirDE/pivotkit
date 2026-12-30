// The identity of fields, values and items shared by the operations on a view.
import { textKey } from "pivotkit-core";

export const clone = (view) => JSON.parse(JSON.stringify(view));

export const same = (a, b) => typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();

/** The grouping of a field: its derived spec, or null for a plain field. */
export function groupingOf(view, field) {
    return view.derived.find((d) => same(d.name, field)) ?? null;
}

/** The source field of a field: itself, or the field a derived field groups. */
export function sourceOf(view, field) {
    const spec = groupingOf(view, field);
    return spec ? spec.field : field;
}

/** An item of a field, or the path of a group, as the key of a Set or Map. Nothing reads it back: a long one is no JSON. */
export const itemKey = (value) => textKey(JSON.stringify(value));

/**
 * True when a value gives a number for each cell, so it can be shown as a share, formatted, highlighted,
 * sorted by and filtered by: not a list of distinct values, not the first or last entry of a text,
 * not an average, median, minimum or maximum of dates.
 * @param {{ agg: string }} spec
 * @param {string} type  the column type of the value's field ("number" for a row count)
 */
export function numericResult(spec, type) {
    return spec.agg !== "listUnique" && !(["first", "last"].includes(spec.agg) && type !== "number") && !(type === "date" && ["average", "median", "min", "max"].includes(spec.agg));
}

/** True when two value references ({ field, agg }) name the same measure. */
export function sameRef(a, b) {
    return Boolean(a && b) && a.agg === b.agg && (a.field === null || b.field === null ? a.field === b.field : same(a.field, b.field));
}
