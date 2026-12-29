import { fieldLabel } from "pivotkit-core";
import { fill } from "./labels.js";
import { itemsOf } from "./limits-context.js";
import { setItemFilter } from "./menu-ops.js";
import { selectedItems } from "./view-ops.js";

/** @typedef {{ id: string, text: string, field?: string, change?: () => { view: any, note: any } }} PointAction */

/**
 * A click on a bar, point or slice offers "Only …" and "Without …" for its category and series
 * (#53). Only keeps that item. Without drops it from the current pick. Neither appears when the
 * field has just one item left. "Show the rows" comes first where the rows can open. A slice
 * adds up every column and has no rows of its own.
 * @param {any} view
 * @param {{ rowPath: any[], colPath: any[], valueIndex: number, value: unknown, slice?: boolean }} point
 * @param {import("pivotkit-core").Encoded} encoded
 * @param {any} labels
 * @param {string} locale
 * @param {{ showRows?: boolean, limits?: Partial<import("pivotkit-core").Limits> }} [options]
 *   `limits` comes from the host (LimitsContext). `showRows` says whether the drill-down panel or
 *   the host's onCellClick can show a value's rows (default true).
 * @returns {PointAction[]}
 */
export function pointActions(view, point, encoded, labels, locale, { showRows = true, limits } = {}) {
    /** @type {PointAction[]} */
    const out = point.slice || !showRows ? [] : [{ id: "rows", text: labels.pointRows }];
    const add = (axis, fields, path) => {
        if (!path.length || path.length > fields.length) {
            return;
        }
        // A group can be folded, so the path can end before the last field.
        const field = fields[path.length - 1];
        const info = itemsOf(encoded, field, { view, locale, labels: labels.core, limits });
        // Both picks exclude values from the full list. An unseen item would stay in the chart.
        if (!info || info.truncated) {
            return;
        }
        const all = info.items.map((i) => i.value);
        const shown = selectedItems(view, field, all);
        if (shown.length < 2) {
            return;
        }
        const key = path.at(-1);
        const item = info.items.find((i) => i.value === key)?.label ?? String(key);
        const name = fieldLabel(field, labels.core);
        const note = { step: "filter", field: name };
        // A pick filters the whole field. “Only Software” applies to Category in every region.
        out.push({ id: `only-${axis}`, text: fill(labels.pointOnly, { item }), field: name, change: () => ({ view: setItemFilter(view, field, [key], all), note }) });
        out.push({ id: `without-${axis}`, text: fill(labels.pointWithout, { item }), field: name, change: () => ({ view: setItemFilter(view, field, shown.filter((v) => v !== key), all), note }) });
    };
    add("row", view.rows, point.rowPath);
    add("col", view.cols, point.colPath);
    return out;
}
