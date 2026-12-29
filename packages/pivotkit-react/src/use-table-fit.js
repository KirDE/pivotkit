/*
 * The pivot table's measurements before paint. Fit the labels in the scroll box, then measure
 * the sticky header and label offsets and the row height that virtual scrolling uses.
 */

import { useEffect, useState } from "react";
import { useIsoLayoutEffect } from "./iso.js";
import { longestLabels } from "./virtual.js";
import { commonCap } from "./label-room.js";

/** The labels of a row label column a virtual table measures for its width: the longest by characters. */
const MEASURED_LABELS = 50;
/** The widest a row label column of a virtual table gets, in em: a longer label ends in "…" (its title is whole). */
const LABEL_MAX_EM = 28;

/** Pixels added to the widest label: the layout rounds, a font's hinting differs by a pixel. */
const LABEL_SLACK = 2;

/**
 * The width of each row label column of a virtual table, in px: its longest labels (by characters)
 * measured in the table itself (a hidden span next to a label, so its font, weight, figures and size
 * are the table's; a total's label bold, as drawn), with a group's toggle where a label has one, at
 * most LABEL_MAX_EM. Measured per grid and again when the font changes (see the effect), so the
 * column keeps its width while the rows on screen change (#110, #121).
 * @param {import("pivotkit-core").Grid} grid
 * @param {HTMLTableElement} table
 * @returns {number[] | null}
 */
function labelWidths(grid, table) {
    const text = table.querySelector("tbody th.pk-rowHeader .pk-th-text");
    const content = text?.parentElement;
    if (!text || !content) {
        return null;
    }
    const probe = table.ownerDocument.createElement("span");
    probe.className = "pk-th-text";
    probe.setAttribute("aria-hidden", "true");
    Object.assign(probe.style, { position: "absolute", visibility: "hidden", whiteSpace: "pre", width: "auto", minWidth: "0", maxWidth: "none", overflow: "visible" });
    content.append(probe);
    try {
        const widthOf = (/** @type {{ text: string, total: boolean }} */ l) => {
            probe.style.fontWeight = l.total ? "var(--pk-weight-bold)" : "";
            probe.textContent = l.text;
            return probe.getBoundingClientRect().width;
        };
        const em = parseFloat(getComputedStyle(text).fontSize) || 14;
        const toggle = table.querySelector(".pk-toggle");
        const gap = parseFloat(getComputedStyle(content).columnGap) || 0;
        const toggleWidth = (toggle ? toggle.getBoundingClientRect().width : em * 1.7) + gap;
        const widths = [];
        for (let c = 0; c < grid.rowHeaderColumns; c++) {
            const most = Math.max(0, ...longestLabels(grid, c, MEASURED_LABELS).map((l) => widthOf(l) + (l.toggle ? toggleWidth : 0)));
            widths.push(Math.min(Math.ceil(most) + LABEL_SLACK, LABEL_MAX_EM * em));
        }
        return widths;
    } finally {
        probe.remove();
    }
}

/** The width of an element's box, in px. */
const widthOf = (/** @type {Element} */ el) => el.getBoundingClientRect().width;

/**
 * How much room the row labels, the field names and the value names take (#584, styles.css). The
 * first that keeps the table inside its box wins:
 * - "natural": each at its natural width, on one line;
 * - "share": the table as wide as its box, every label and name wraps between words as needed;
 * - no attribute: the caps, with --pk-row-room the widest a row label may be for the table to fit
 *   beside its value columns;
 * - the caps with data-pk-tight (labelRoom, #1223): when the caps' least width pushes the first value
 *   column out of the box, up to two label columns share what that column leaves, the room still
 *   free beside it included;
 * - with the caps, data-pk-words keeps each row label's words whole (#1088) while the first value
 *   column still fits beside the labels; without it a word longer than its cap breaks.
 * Each step is measured from the same start, so the outcome never depends on the last one: the
 * states cannot take turns. Set on the element, not rendered, before the first paint. The box keeps
 * its scroll bar's gutter (styles.css), so its width does not change with the state.
 * @param {HTMLTableElement} table
 * @param {HTMLElement} box the table's scroll box
 * @param {number} columns the row label columns
 * @param {boolean} virtual
 */
function fitLabels(table, box, columns, virtual) {
    if (box.clientWidth === 0) {
        return;
    }
    table.removeAttribute("data-pk-tight");
    const over = () => box.scrollWidth - box.clientWidth;
    table.setAttribute("data-pk-labels", "natural");
    table.removeAttribute("data-pk-words");
    table.style.removeProperty("--pk-row-room");
    const head = table.tHead?.rows;
    const last = head?.[head.length - 1];
    const overflow = over();
    if (overflow <= 0 || !last) {
        return;
    }
    // each label column's natural width, without the cell's padding, border and drag grip
    const cells = [...last.cells].slice(0, columns);
    const extras = cells.map((cell) => {
        const s = getComputedStyle(cell);
        const grip = cell.querySelector(":scope > .pk-th-grip");
        return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth) + (grip ? widthOf(grip) + parseFloat(getComputedStyle(grip).marginLeft) : 0);
    });
    const widths = cells.map((cell, c) => widthOf(cell) - extras[c]);
    // wrapping can give back at most the width of what may wrap: the value names, and the row labels
    // unless a virtual table fixes them. Beyond that the layout pass of "share" is spared.
    const names = [...last.querySelectorAll("th.pk-colHeader .pk-th-content")].reduce((sum, el) => sum + widthOf(el), 0);
    const pliable = names + (virtual ? 0 : widths.reduce((a, b) => a + b, 0));
    if (overflow < pliable) {
        table.setAttribute("data-pk-labels", "share");
        if (over() <= 0) {
            return;
        }
    }
    // the caps; the value columns' width with their names capped too: what they leave the labels
    table.removeAttribute("data-pk-labels");
    const values = widthOf(table) - cells.reduce((sum, cell) => sum + widthOf(cell), 0);
    labelRoom(table, box, widths, extras.reduce((a, b) => a + b, 0), values);
    // whole words while the first value column still fits; a virtual table cuts its labels instead
    if (!virtual) {
        table.setAttribute("data-pk-words", "");
        table.toggleAttribute("data-pk-words", valueInView(table, box));
    }
}

/**
 * Sets --pk-row-room, the widest a row label may be: the labels share `room` (commonCap). Infinity,
 * every label fits at its natural width: that width, not rounded, makes the table fit by
 * construction, as the labels take at most the room they were given.
 * @param {HTMLTableElement} table
 * @param {number[]} widths each label column's natural width
 * @param {number} room what the label columns may take together
 * @returns {number} the width set, in px; Infinity when every label keeps its natural width
 */
function rowRoom(table, widths, room) {
    const cap = commonCap(widths, room);
    const px = Number.isFinite(cap) ? Math.floor(cap) : Math.max(0, ...widths);
    table.style.setProperty("--pk-row-room", `${px}px`);
    return Number.isFinite(cap) ? px : Infinity;
}

/** The levels of row labels a phone still shows values beside (docs/reference/react-layout.md, #584). */
const TIGHT_LEVELS = 2;
/** The least room, in em of the table's text, that labels give up their least width for (#1223). */
const TIGHT_LEAST_EM = 2;

/**
 * The room of the capped row labels: what the value columns leave. When the labels' least width
 * (styles.css) pushes the first value column out of the box, as in a host's narrow card (#1223), up
 * to TIGHT_LEVELS label columns give it up (data-pk-tight) and share what that column leaves. The
 * room counts each column's header padding and grip, more than a row label's cell takes: a second
 * step gives the labels what is still free beside the first value column, no more. If that room is
 * under TIGHT_LEAST_EM or the column still does not fit, the labels keep their least width.
 * A virtual table may be tight too: its labels are cut with "…" and shown whole in the cell's title
 * and the status line, so a value in view is worth the narrower cut.
 * @param {HTMLTableElement} table
 * @param {HTMLElement} box the table's scroll box
 * @param {number[]} widths each label column's natural width
 * @param {number} extra the label columns' header padding, borders and grips together
 * @param {number} values the value columns' width
 */
function labelRoom(table, box, widths, extra, values) {
    const capped = () => rowRoom(table, widths, box.clientWidth - values - extra);
    capped();
    const first = table.tBodies[0]?.querySelector("td");
    if (!first || widths.length === 0 || widths.length > TIGHT_LEVELS || valueInView(table, box)) {
        return;
    }
    // first the attribute: a value's name then wraps under its icon (styles.css), and the first value
    // column is measured at that width. Its width is taken not to change with the labels' room:
    // valueInView below checks that it fits
    table.setAttribute("data-pk-tight", "");
    let room = rowRoom(table, widths, box.clientWidth - widthOf(first) - extra);
    const free = box.clientWidth - (first.getBoundingClientRect().right - table.getBoundingClientRect().left);
    if (Number.isFinite(room) && free >= 1) {
        room = rowRoom(table, widths, widths.reduce((sum, w) => sum + Math.min(w, room), 0) + free);
    }
    if (room < TIGHT_LEAST_EM * parseFloat(getComputedStyle(first).fontSize) || !valueInView(table, box)) {
        table.removeAttribute("data-pk-tight");
        capped();
    }
}

/**
 * Whether the first value column shows whole beside the row labels while the box is scrolled to its
 * start; for a table of labels alone, whether it fits its box.
 * @param {HTMLTableElement} table
 * @param {HTMLElement} box the table's scroll box
 */
function valueInView(table, box) {
    const end = (table.tBodies[0]?.querySelector("td") ?? table).getBoundingClientRect().right;
    return end - table.getBoundingClientRect().left <= box.clientWidth + 0.5;
}

/** What the labels' width depends on besides the grid: the table's font and size. */
const fontOf = (/** @type {HTMLTableElement} */ table) => {
    const s = getComputedStyle(table);
    return `${s.fontFamily}|${s.fontSize}|${s.fontWeight}`;
};

/**
 * Web fonts that finished loading (document.fonts), counted: the table's labels are measured again.
 * @param {React.RefObject<HTMLTableElement | null>} table
 */
function useFontsLoaded(table) {
    const [fontsLoaded, setFontsLoaded] = useState(0);
    useEffect(() => {
        const fonts = table.current?.ownerDocument.fonts;
        if (!fonts) {
            return undefined;
        }
        let live = true;
        const loaded = () => live && setFontsLoaded((n) => n + 1);
        fonts.addEventListener?.("loadingdone", loaded);
        // a font still loading when the table was first measured
        if (fonts.status === "loading") {
            fonts.ready.then(loaded, () => undefined);
        }
        return () => {
            live = false;
            fonts.removeEventListener?.("loadingdone", loaded);
        };
    }, [table]);
    return fontsLoaded;
}

/**
 * Keep the same offsets while the measurements only differ by rounding.
 * @param {number[]} next
 * @param {number} tolerance
 */
function offsets(next, tolerance) {
    return (/** @type {number[]} */ old) => (old.length === next.length && old.every((v, i) => Math.abs(v - next[i]) < tolerance) ? old : next);
}

/**
 * The dimensions PivotTable uses to lay out its cells.
 * @param {React.RefObject<HTMLDivElement | null>} wrap
 * @param {React.RefObject<HTMLTableElement | null>} table
 * @param {import("pivotkit-core").Grid} grid
 * @param {unknown} version
 * @param {boolean} virtual
 * @param {(scroll: { top: number, height: number }) => void} setScroll
 */
export function useTableFit(wrap, table, grid, version, virtual, setScroll) {
    const [rowHeight, setRowHeight] = useState(34);
    const [lefts, setLefts] = useState(/** @type {number[]} */ ([]));
    const [tops, setTops] = useState(/** @type {number[]} */ ([]));
    const [headHeight, setHeadHeight] = useState(0);
    // the width of the table's box, measured: the sticky offsets of the label columns follow it
    const [width, setWidth] = useState(0);
    // a virtual table's row label columns: one width each, measured once per grid (labelWidths)
    const [labelsWide, setLabelsWide] = useState(/** @type {{ grid: unknown, font: string, fonts: number, widths: number[] } | null} */ (null));
    const fontsLoaded = useFontsLoaded(table);
    // the table's font (fontOf), read when it resizes
    const [font, setFont] = useState("");
    const fixedWidths = virtual && labelsWide?.grid === grid ? labelsWide.widths : null;

    // a virtual table measures its row labels before the first paint of a grid, and again when the
    // table's font or size changed (a host's --pk-font-size, a theme) or a web font arrived; never
    // because other rows came into view
    useIsoLayoutEffect(() => {
        const t = table.current;
        if (!virtual || !t) {
            return;
        }
        const font = fontOf(t);
        if (labelsWide?.grid !== grid || labelsWide.font !== font || labelsWide.fonts !== fontsLoaded) {
            const widths = labelWidths(grid, t);
            if (widths) {
                setLabelsWide({ grid, font, fonts: fontsLoaded, widths });
            }
        }
    });

    // Fit before measuring the sticky offsets. A new version alone only needs the second pass.
    useIsoLayoutEffect(() => {
        if (table.current && wrap.current) {
            fitLabels(table.current, wrap.current, grid.rowHeaderColumns, virtual);
        }
    }, [wrap, table, grid, virtual, width, font, fixedWidths, fontsLoaded]);

    // the measured height of a body row and the widths of the row label columns (sticky offsets)
    useIsoLayoutEffect(() => {
        const t = table.current;
        if (!t) {
            return;
        }
        const height = t.tBodies[0]?.querySelector("tr[data-r]")?.getBoundingClientRect().height ?? 0;
        if (height > 0) {
            setRowHeight(height);
        }
        const headRows = [...(t.tHead?.rows ?? [])];
        setHeadHeight(t.tHead?.offsetHeight ?? 0);
        // fractional: offsetTop rounds, and a row 36.8 px high left a 0.2 px gap under the first header
        // row through which the body showed while it scrolled (#9)
        const top = t.tHead?.getBoundingClientRect().top ?? 0;
        const ys = headRows.map((tr) => tr.getBoundingClientRect().top - top);
        setTops(offsets(ys, 0.01));
        const last = headRows.at(-1);
        if (last) {
            const xs = [];
            let x = 0;
            for (let c = 0; c < grid.rowHeaderColumns && c < last.cells.length; c++) {
                xs.push(x);
                x += widthOf(last.cells[c]);
            }
            setLefts(offsets(xs, 0.5));
        }
        // width and fonts: whether the table fits, and the labels' cap, follow the report and its font
    }, [table, grid, version, width, font, fixedWidths, fontsLoaded]);

    useEffect(() => {
        const el = wrap.current;
        if (!el) {
            return undefined;
        }
        const update = () => {
            setScroll({ top: el.scrollTop, height: el.clientHeight });
            setWidth(el.clientWidth);
            // a host's --pk-font-size or a theme resizes the table alone: its labels fit again
            if (table.current) {
                setFont(fontOf(table.current));
            }
        };
        update();
        const ro = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
        ro?.observe(el);
        // the table itself too: a new font or size changes it, and its labels are measured again
        if (table.current) {
            ro?.observe(table.current);
        }
        return () => ro?.disconnect();
    }, [wrap, table, setScroll]);

    const head = headHeight || rowHeight * grid.headerRows;
    return { rowHeight, head, lefts, tops, fixedWidths };
}
