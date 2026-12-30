// The table's folded groups and totals, which results are shown and how the chart is drawn.
import { CHART_TYPES } from "./chart-types.js";
import { clone, itemKey } from "./view-fields.js";

/** Collapses or expands one group of an axis. */
export function toggleCollapsed(view, axis, path) {
    const next = clone(view);
    const key = JSON.stringify(path);
    const list = next.collapsed[axis];
    const at = list.findIndex((p) => JSON.stringify(p) === key);
    if (at === -1) {
        list.push(path);
    } else {
        list.splice(at, 1);
    }
    return next;
}

/**
 * What "Expand all" and "Collapse all" would do for the rows: each is offered only when it changes
 * something. `outer` are the groups that can collapse (every level but the last, from the pivot's
 * tree); `why` names the reason when one of them would change nothing.
 * @param {any} view
 * @param {Array<Array<unknown>>} outer
 * @returns {{ canExpand: boolean, canCollapse: boolean, collapsed: number, open: number, why: { expand: string | null, collapse: string | null } }}
 */
export function rowFolding(view, outer) {
    const keys = new Set(view.collapsed.rows.map(itemKey));
    const collapsed = outer.filter((p) => keys.has(itemKey(p))).length;
    const open = view.rows.length < 2 ? 0 : outer.length - collapsed;
    const canExpand = view.collapsed.rows.length > 0;
    const canCollapse = open > 0;
    return {
        canExpand,
        canCollapse,
        collapsed: view.collapsed.rows.length,
        open,
        // keys of the menus' texts (menu-labels.js): Table settings and Chart settings show them
        why: {
            expand: canExpand ? null : view.rows.length < 2 ? "collapseNeedsRows" : "expandNothing",
            collapse: canCollapse ? null : view.rows.length < 2 ? "collapseNeedsRows" : "collapseAllDone"
        }
    };
}

/**
 * Collapses every group of the outer levels of an axis (paths from the pivot's tree), or expands all.
 * @param {any} view
 * @param {"rows" | "cols"} axis
 * @param {Array<Array<unknown>> | null} paths  the paths to collapse; null expands everything
 */
export function setCollapsed(view, axis, paths) {
    const next = clone(view);
    next.collapsed[axis] = paths ? paths : [];
    return next;
}

/** Turns one of the totals on or off. */
export function setTotal(view, key, on) {
    const next = clone(view);
    next.totals[key] = Boolean(on);
    return next;
}

/** Table or chart. */
export function setDisplay(view, display) {
    const next = clone(view);
    next.display = display;
    return next;
}

/**
 * Switches to the chart with a picker entry's settings (chart-types.js); its display settings stay.
 * The table and the chart side by side (#51) stay side by side.
 */
export function setChart(view, name) {
    const next = clone(view);
    next.chart = { ...next.chart, ...CHART_TYPES[name].chart };
    next.display = next.display === "both" ? "both" : "chart";
    return next;
}

/**
 * Changes how the chart is drawn: { valueLabels, legend, title, smooth, ... } (pivotkit-core's chart
 * settings); the chart type stays.
 * @param {any} view
 * @param {Partial<import("pivotkit-core").View["chart"]>} patch
 */
export function setChartDisplay(view, patch) {
    const next = clone(view);
    next.chart = { ...next.chart, ...patch };
    return next;
}

/**
 * The chart's hidden legend entries (chart.hidden) after `name` is shown or hidden: a click on the
 * legend, or a checkbox of the Display settings.
 * @param {readonly string[] | undefined} hidden
 * @param {string} name
 * @param {boolean} shown
 * @param {string} [stored]  its name in a view, where a number is "1.5" whatever the language (pivotkit-core's toSeries)
 */
export function hiddenAfter(hidden, name, shown, stored = name) {
    const rest = (hidden ?? []).filter((n) => n !== name && n !== stored);
    return shown ? rest : [...rest, stored];
}
