// The names, state and actions for folding the groups of Rows in the Table and Chart settings.
import { fieldLabel } from "pivotkit-core";
import { fill } from "./labels.js";

/**
 * The words of folding the groups of Rows (Expand all and Collapse all), from the fields: Collapse all
 * keeps the first field's groups ("Show Region only"), Expand all shows every item of the last field
 * ("Show each Country"). With fewer than two fields in Rows there is nothing to name: the plain words
 * ("Show details", "Show group totals only"), `named` false.
 * @param {any} view
 * @param {any} labels  with the menus' texts
 * @returns {{ expand: string, collapse: string, named: boolean }}
 */
export function rowFoldTexts(view, labels) {
    if (view.rows.length < 2) {
        return { expand: labels.chartShowDetails, collapse: labels.chartShowTotals, named: false };
    }
    const name = (/** @type {string} */ f) => fieldLabel(f, labels.core);
    return { expand: fill(labels.chartShowEach, { field: name(view.rows.at(-1)) }), collapse: fill(labels.chartShowOnly, { field: name(view.rows[0]) }), named: true };
}

/**
 * How the groups of Rows show, in short, for a row's state: every item of the last field ("Each
 * Country", the default), the first field's groups only ("Region only"), or some groups collapsed.
 * @param {any} view  with two or more fields in Rows
 * @param {{ canCollapse: boolean, collapsed: number }} folding  rowFolding() of view-ops.js
 * @param {any} labels
 * @returns {{ text: string, changed: boolean }}
 */
export function foldState(view, folding, labels) {
    const name = (/** @type {string} */ f) => fieldLabel(f, labels.core);
    if (!folding.collapsed) {
        return { text: fill(labels.chartFoldEach, { field: name(view.rows.at(-1)) }), changed: false };
    }
    return { text: folding.canCollapse ? labels.chartFoldSome : fill(labels.chartFoldOnly, { field: name(view.rows[0]) }), changed: true };
}

/**
 * Expand all and Collapse all as choices: each closes the menu, and says why while it does nothing.
 * @param {{ canExpand: boolean, canCollapse: boolean, why: { expand?: string | null, collapse?: string | null } }} folding  rowFolding() of view-ops.js
 * @param {any} labels
 * @param {{ expand: () => void, collapse: () => void }} act
 * @param {{ expand: string, collapse: string, hint?: string }} words
 * @param {[string, string]} ids
 * @returns {import("./menu-topics.js").Choice[]}
 */
export function foldChoices(folding, labels, act, words, ids) {
    const why = (/** @type {string | null | undefined} */ key) => (key && Object.hasOwn(labels, key) ? labels[key] : undefined);
    return [
        { id: ids[0], text: words.expand, icon: "plus", closes: true, disabled: !folding.canExpand, reason: why(folding.why.expand), run: act.expand },
        { id: ids[1], text: words.collapse, icon: "chevronRight", hint: words.hint, closes: true, disabled: !folding.canCollapse, reason: why(folding.why.collapse), run: act.collapse }
    ];
}
