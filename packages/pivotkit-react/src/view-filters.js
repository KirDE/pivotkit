/*
 * Filters are pivotkit-core's view version 2: { field, type, ..., not, blanks }. The menus keep their
 * own words for a negated rule ("is not", "does not contain", "does not begin with", "is not between"): ruleOp() reads a
 * filter's operator in those words, opOf() writes one back as version 2's operator with `not`; the
 * picks of a field (its `in` filter) are the values not ticked, read by selectedItems() and written by
 * pickFilter().
 */
import { itemKey, same } from "./view-fields.js";

/** The negated operators the menus offer, by the version-2 operator they negate. */
const NEGATED = Object.freeze({ "=": "!=", between: "notBetween", equals: "notEquals", contains: "notContains", beginsWith: "notBeginsWith", endsWith: "notEndsWith" });

/**
 * A filter's operator as the menus name it: its own, or with `not` its negation ("!=", "notBetween",
 * "notContains", "notBeginsWith"). A `not` the menus have no word for (a loaded view's "not greater
 * than") is hiddenNot().
 * @param {{ op?: string, not?: boolean }} f
 */
export const ruleOp = (f) => (f.not && typeof f.op === "string" && Object.hasOwn(NEGATED, f.op) ? NEGATED[f.op] : String(f.op));

/** Whether a filter's `not` has no word in the menus (ruleOp gives the operator without it). */
export const hiddenNot = (f) => Boolean(f.not) && !(typeof f.op === "string" && Object.hasOwn(NEGATED, f.op));

/**
 * A menu's operator as version 2 writes it: `{ op, not }` ("notBetween" is between with not).
 * @param {string} menuOp
 */
export function opOf(menuOp) {
    const positive = Object.keys(NEGATED).find((op) => NEGATED[op] === menuOp);
    return positive ? { op: positive, not: true } : { op: menuOp, not: false };
}

/**
 * The pick of a field: the values not ticked dropped (null is the blank), so values that appear in
 * newer data are shown, as in Excel.
 * @param {string} field
 * @param {unknown[]} excluded
 */
export const pickFilter = (field, excluded) => ({ field, type: "in", items: excluded.filter((v) => v !== null), not: true, blanks: excluded.includes(null) ? "exclude" : "include" });

/** The pick of a field that drops nothing: a field in the Filters zone without a filter holds it. */
export const emptyPick = (field) => pickFilter(field, []);

/** Whether a filter is a field's pick (an item list, ticked in the menus). */
const isPick = (f) => f.type === "in";

/** Whether a pick drops nothing (emptyPick). */
const isEmptyPick = (f) => isPick(f) && f.not === true && f.items.length === 0 && f.blanks === "include";

/** Filters of one type of a field. */
export function filtersOf(view, field, types) {
    return view.filters.filter((f) => same(f.field, field) && (!types || types.includes(f.type)));
}

/** The values a field's picks let through, from the field's values (null is the blank); all of them without a pick. */
export function selectedItems(view, field, all) {
    let selected = all;
    for (const f of filtersOf(view, field, ["in"])) {
        const listed = new Set(f.items.map(itemKey));
        const blank = f.blanks !== "exclude";
        selected = selected.filter((v) => (v === null ? blank : f.blanks !== "only" && listed.has(itemKey(v)) !== f.not));
    }
    return selected;
}

/**
 * True when a field has a filter that removes something.
 * @param {any} view
 * @param {string} field
 * @param {string[]} [types]  only count filters of these types
 */
export function isFiltered(view, field, types) {
    return filtersOf(view, field, types).some((f) => !isEmptyPick(f));
}
