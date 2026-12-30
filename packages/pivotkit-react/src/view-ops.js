/*
 * The changes the first load makes to a view, as pure functions: (view, ...) -> new view.
 * Placing, moving and the tips' actions are here, sort order is in view-order.js and the result's
 * display in view-display.js. The changes only the menus make, such as filters, are in menu-ops.js,
 * loaded with them. The input is a normalized view (pivotkit-core's normalize()); the output is a
 * plain view object that the core normalizes again before it computes, so a function here never has
 * to validate names itself.
 *
 * Zones: "rows" and "cols" are the axes, "values" the value list, "filters" the fields that filter the
 * report without being on an axis. A field in the Filters zone is a filter entry; one that filters
 * nothing yet is emptyPick(): { type: "in", items: [], not: true, blanks: "include" }.
 */

import { LIMITS, aggregatorsFor, isFormat, swapAxes } from "pivotkit-core";
import { clone, same } from "./view-fields.js";
import { emptyPick } from "./view-filters.js";
import { isHostOrder } from "./view-order.js";

/** @typedef {import("./view-order.js").OwnOrder} OwnOrder */
export { clone, same, emptyPick, isHostOrder };
export { groupingOf, sourceOf, itemKey, numericResult, sameRef } from "./view-fields.js";
export { ruleOp, hiddenNot, opOf, pickFilter, isEmptyPick, filtersOf, selectedItems, isFiltered } from "./view-filters.js";
export { setSort, withHostOrders, sortOf, ownOrderOf, ownSort, shownSort, sortEntry } from "./view-order.js";
export { numberRange, dateSpan } from "./field-ranges.js";
export { toggleCollapsed, rowFolding, setCollapsed, setTotal, setDisplay, setChart, setChartDisplay, hiddenAfter } from "./view-display.js";

/** @typedef {"rows" | "cols" | "values" | "filters"} Zone */
export const ZONES = Object.freeze(/** @type {Zone[]} */ (["filters", "cols", "rows", "values"]));

const clamp = (i, n) => (Number.isInteger(i) ? Math.max(0, Math.min(i, n)) : n);

/** The fields shown in the Filters zone: filtered fields that are on no axis, once each. */
export function filterZoneFields(view) {
    const seen = new Set();
    const out = [];
    for (const f of view.filters) {
        const key = f.field.toLowerCase();
        if (!seen.has(key) && !view.rows.some((r) => same(r, f.field)) && !view.cols.some((c) => same(c, f.field))) {
            seen.add(key);
            out.push(f.field);
        }
    }
    return out;
}

/** The axis a field is on, or null. */
export function axisOf(view, field) {
    if (view.rows.some((r) => same(r, field))) {
        return "rows";
    }
    if (view.cols.some((c) => same(c, field))) {
        return "cols";
    }
    return null;
}

/**
 * The aggregator a new value of a field gets: the host's choice for the field when it fits the type
 * (fieldDefaults), else sum for numbers and count for anything else.
 * @param {string | undefined} type
 * @param {string} [wanted]
 */
export function defaultAgg(type, wanted) {
    if (typeof wanted === "string" && aggregatorsFor(type ?? "string").includes(wanted)) {
        return wanted;
    }
    return type === "number" && aggregatorsFor(type).includes("sum") ? "sum" : "count";
}

/** Drops derived fields nothing refers to any more, and sort, collapsed and filter entries of fields
 *  that left the report. */
function tidy(view) {
    const used = new Set([...view.rows, ...view.cols, ...view.values.map((v) => v.field), ...view.filters.map((f) => f.field)].filter(Boolean).map((n) => n.toLowerCase()));
    view.derived = view.derived.filter((d) => used.has(d.name.toLowerCase()));
    view.sort = view.sort.filter((s) => used.has(s.field.toLowerCase()));
    // a field's own name goes with the field (#158): a field taken out, or regrouped under another name
    if (view.fieldLabels) {
        const kept = Object.entries(view.fieldLabels).filter(([field]) => used.has(field.toLowerCase()));
        if (kept.length) {
            view.fieldLabels = Object.fromEntries(kept);
        } else {
            delete view.fieldLabels;
        }
    }
    return view;
}

function dropFromAxes(view, field) {
    view.rows = view.rows.filter((r) => !same(r, field));
    view.cols = view.cols.filter((c) => !same(c, field));
}

/** Collapsed paths belong to the fields of an axis; a change of the axis fields makes them meaningless. */
function resetCollapsed(view, before) {
    for (const axis of ["rows", "cols"]) {
        if (JSON.stringify(before[axis]) !== JSON.stringify(view[axis])) {
            view.collapsed[axis] = [];
        }
    }
}

/**
 * @typedef {object} AddOptions
 * @property {number} [index]  position in the zone, default the end
 * @property {string} [type]  the field's column type, for the aggregator
 * @property {{ agg?: string, format?: string, order?: unknown[] }} [defaults]  the host's settings for
 *   the field: a new value's aggregator and format, the custom order of its items on an axis
 * @property {string | null} [dateUnit]  a date grouping to place instead of the raw date (rows, columns, filters)
 * @property {string} [groupName]  the name of that grouping's derived field
 */

/**
 * The first zone of a view with more entries than pivotkit-core keeps (Rows and Columns:
 * `limits.axisFields`, Values: `limits.values`), with that maximum; null when every zone fits.
 * normalize() would drop the rest without a word, so the UI refuses such a step or says what it left
 * out.
 * @param {any} view
 * @param {Partial<import("pivotkit-core").Limits> | undefined} limits  the host's, over LIMITS
 * @returns {{ zone: "rows" | "cols" | "values", max: number } | null}
 */
export function zoneOverLimit(view, limits) {
    for (const zone of /** @type {const} */ (["rows", "cols", "values"])) {
        const list = view && Array.isArray(view[zone]) ? view[zone] : [];
        const max = /** @type {number} */ (zoneMax(zone, limits));
        if (list.length > max) {
            return { zone, max };
        }
    }
    return null;
}

/**
 * The most entries a zone holds (pivotkit-core's `axisFields` for Rows and Columns, `values` for
 * Values), by the host's limits over the defaults; null for Filters, which has no such limit.
 * @param {string} zone
 * @param {Partial<import("pivotkit-core").Limits> | undefined} limits
 * @returns {number | null}
 */
export function zoneMax(zone, limits) {
    const name = zone === "values" ? "values" : zone === "rows" || zone === "cols" ? "axisFields" : null;
    if (!name) {
        return null;
    }
    const own = limits?.[name];
    return typeof own === "number" && Number.isInteger(own) && own > 0 ? own : LIMITS[name];
}

/**
 * Places a field in a zone at an index (default the end). On an axis the field leaves the other axis
 * (a field is on one axis only); in Values it is added as a new value, so a field can be summed and
 * averaged at once; in Filters it gets an empty filter unless it has one. With `dateUnit` a date is
 * placed grouped (by month, say), as its derived field.
 * @param {any} view
 * @param {string} field
 * @param {Zone} zone
 * @param {AddOptions} [options]
 */
export function addField(view, field, zone, options = {}) {
    if (options.dateUnit && zone !== "values") {
        const name = options.groupName ?? `${field} (${options.dateUnit})`;
        // the grouping moves when it is placed again, like any field
        // (a grouping has items of its own: the host's order of the date does not apply)
        const placed = addField(removeField(view, name), field, zone, { ...options, dateUnit: null, defaults: undefined });
        return groupField(placed, field, options.dateUnit, { name }).view;
    }
    const next = clone(view);
    if (zone === "rows" || zone === "cols") {
        dropFromAxes(next, field);
        next[zone].splice(clamp(options.index, next[zone].length), 0, field);
        const order = options.defaults?.order;
        if (isHostOrder(order) && !next.sort.some((s) => same(s.field, field))) {
            next.sort.push({ field, by: "custom", order: "asc", items: [...order] });
        }
    } else if (zone === "values") {
        const wanted = options.defaults ?? {};
        const format = typeof wanted.format === "string" && isFormat(wanted.format) ? wanted.format : null;
        next.values.splice(clamp(options.index, next.values.length), 0, { field, agg: defaultAgg(options.type, wanted.agg), format, label: null, showAs: null, conditional: null });
    } else if (zone === "filters") {
        dropFromAxes(next, field);
        if (!next.filters.some((f) => same(f.field, field))) {
            next.filters.push(emptyPick(field));
        }
    }
    resetCollapsed(next, view);
    return tidy(next);
}

/**
 * Removes the entry at `index` of a zone. A field leaving an axis or the Filters zone takes its
 * filters and its sort with it, as in Excel; a value leaves only that value.
 */
export function removeAt(view, zone, index) {
    const next = clone(view);
    if (zone === "values") {
        next.values.splice(index, 1);
    } else {
        const list = zone === "filters" ? filterZoneFields(view) : view[zone];
        const field = list[index];
        if (field === undefined) {
            return view;
        }
        dropFromAxes(next, field);
        next.filters = next.filters.filter((f) => !same(f.field, field));
    }
    resetCollapsed(next, view);
    return tidy(next);
}

/** Takes a field off the axes and out of the Filters zone (its filters go with it). */
function removeField(view, field) {
    if (!axisOf(view, field) && !filterZoneFields(view).some((f) => same(f, field))) {
        return view;
    }
    const next = clone(view);
    dropFromAxes(next, field);
    next.filters = next.filters.filter((f) => !same(f.field, field));
    resetCollapsed(next, view);
    return tidy(next);
}

/** The field name of the entry at `index` of a zone. */
export function fieldAt(view, zone, index) {
    if (zone === "values") {
        return view.values[index] ? view.values[index].field : undefined;
    }
    return (zone === "filters" ? filterZoneFields(view) : view[zone])[index];
}

/**
 * Moves an entry from one zone to another (or within one zone) to an index of the target zone. A value
 * moved to an axis or Filters places its field there; an axis field moved to Values adds a value and
 * leaves the axis.
 * @param {any} view
 * @param {Zone} from
 * @param {number} fromIndex
 * @param {Zone} to
 * @param {number | undefined} toIndex
 * @param {AddOptions} [options]
 */
export function moveField(view, from, fromIndex, to, toIndex, options = {}) {
    if (from === to) {
        return reorder(view, from, fromIndex, toIndex);
    }
    const field = fieldAt(view, from, fromIndex);
    if (field === undefined || field === null) {
        return view;
    }
    let next = clone(view);
    if (from === "values") {
        next.values.splice(fromIndex, 1);
    } else if (to !== "filters") {
        // the field keeps its filters when it moves between the axes and the Filters zone
        dropFromAxes(next, field);
        if (to === "values") {
            next.filters = next.filters.filter((f) => !same(f.field, field));
        }
    }
    next = addField(next, field, to, { ...options, index: toIndex });
    resetCollapsed(next, view);
    return tidy(next);
}

/** Moves an entry within a zone. */
export function reorder(view, zone, from, to) {
    const list = zone === "filters" ? null : zone === "values" ? view.values : view[zone];
    if (!list || from === to || from < 0 || from >= list.length) {
        return view;
    }
    const next = clone(view);
    const target = next[zone];
    const [item] = target.splice(from, 1);
    target.splice(clamp(to, target.length), 0, item);
    resetCollapsed(next, view);
    return next;
}

/**
 * The derived field a grouping makes of a field on an axis: replaces it in place. `unit` null removes
 * the grouping (back to the source field). Returns the view and the new field's name.
 * @param {any} view
 * @param {string} field  the field on the axis (a source field or a derived one)
 * @param {string | null} unit  a DERIVED unit of pivotkit-core ("year", "month", "bin", ...)
 * @param {{ size?: number, origin?: number, name?: string }} [options]  bins: size and origin (the
 *   start of the ranges; without one a range field keeps its own, else 0); name: the derived field's name
 */
export function groupField(view, field, unit, options = {}) {
    const spec = view.derived.find((d) => same(d.name, field));
    const source = spec ? spec.field : field;
    const axis = axisOf(view, field);
    const next = clone(view);
    let name = source;
    if (unit) {
        name = options.name ?? `${source} (${unit})`;
        const existing = next.derived.find((d) => same(d.name, name));
        const origin = options.origin ?? (spec?.by === "bin" ? spec.origin ?? 0 : 0);
        const wanted = unit === "bin" ? { name, field: source, by: unit, size: options.size, origin } : { name, field: source, by: unit };
        if (existing) {
            Object.assign(existing, wanted);
        } else {
            next.derived.push(wanted);
        }
    }
    if (axis) {
        const other = axis === "rows" ? "cols" : "rows";
        if (!same(name, field) && next[other].some((f) => same(f, name))) {
            // the grouping is on the other axis already: it stays there only
            next[axis] = next[axis].filter((f) => !same(f, field));
        } else {
            const seen = new Set();
            next[axis] = next[axis].map((f) => (same(f, field) ? name : f)).filter((f) => !seen.has(f.toLowerCase()) && seen.add(f.toLowerCase()));
        }
    }
    if (!same(name, field)) {
        // the old field's filters name values the new grouping does not have; in Filters the
        // grouping takes the field's place, with an empty pick; a grouping that is in the report
        // already (on Rows, Columns or in Filters) stays where it is, alone
        const inFilterZone = !axis && filterZoneFields(view).some((f) => same(f, field));
        const placed = [...view.rows, ...view.cols, ...filterZoneFields(view)].some((f) => same(f, name));
        const place = next.filters.findIndex((f) => same(f.field, field));
        next.filters = next.filters.filter((f) => !same(f.field, field));
        if (inFilterZone && !placed) {
            next.filters.splice(place, 0, emptyPick(name));
        }
    }
    next.sort = next.sort.map((s) => (same(s.field, field) ? { ...s, field: name } : s));
    resetCollapsed(next, view);
    return { view: tidy(next), field: name };
}

/** Rows and Columns swapped (pivotkit-core's swapAxes): the chart's swap, the zones' Swap button. */
export { swapAxes };

/** True when nothing is placed: the UI shows its first steps. */
export function isEmptyView(view) {
    return view.rows.length === 0 && view.cols.length === 0 && view.values.length === 0;
}
