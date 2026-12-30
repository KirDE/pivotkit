/*
 * The report's least height. With grow (the default without a height from the host), the report
 * can grow past the host's box. At a fixed height the result scrolls inside the box. In both
 * cases use-report-size.js uses the measurement to decide when to fold the zones.
 */

import { useRef } from "react";
import { useIsoLayoutEffect } from "./iso.js";

/**
 * @typedef {{ need: number, open: number, folded: { need: number, open: number } | null, size?: string | null }} FitState
 *   `folded`: what the column and the open zones needed when the zones folded (null while open);
 *   `size`: the width class `open` was measured at
 */

/**
 * The least height of the report's root (its inline min-height): what its toolbar, zones,
 * tips, the result's own least height (CSS min-height) and the status line need. A host box that is
 * higher changes nothing; a lower one lets the report grow past it, so the page scrolls. Measured
 * when a render changes the column or how it folds, and on resize. Without ResizeObserver it is
 * measured after every render. The ref holds the last value (`need`, 0: none) and what the report
 * needs with its zones open (`open`), so a box too low for the open zones folds them (use-report-size.js)
 * instead of growing. They stay folded until the box has room.
 * `checkLow.current` runs when `open` changed: the zones can need more while the report's box
 * keeps its size (longer texts in another language, a font or stylesheet that loads late), and no
 * resize of the report says so (#93).
 * @param {React.RefObject<HTMLElement | null>} root
 * @param {React.RefObject<HTMLElement | null>} main  the column with the toolbar, the zones and the result
 * @param {boolean} grow  the report may grow past its box (else only `open` is measured, for folding)
 * @param {React.MutableRefObject<() => void>} checkLow
 * @returns {React.MutableRefObject<FitState>}
 */
export function useFitHeight(root, main, grow, checkLow) {
    const fit = useRef(/** @type {FitState} */ ({ need: 0, open: 0, folded: null, size: null }));
    const refresh = () => {
        if (measureFit(root.current, main.current, fit.current, grow)) {
            checkLow.current();
        }
    };
    const watch = useRef(/** @type {{ ro: ResizeObserver, seen: unknown[] } | null} */ (null));
    useIsoLayoutEffect(() => {
        if (typeof ResizeObserver !== "function") {
            return undefined;
        }
        // In the next frame: a style set in the observer's callback would resize what it observes
        // in the same frame (a "ResizeObserver loop" error in WebKit).
        let frame = 0;
        const ro = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(refresh);
        });
        watch.current = { ro, seen: [] };
        return () => {
            cancelAnimationFrame(frame);
            ro.disconnect();
            watch.current = null;
        };
    }, [root, main, checkLow, grow]);
    useIsoLayoutEffect(() => {
        const el = root.current;
        const m = main.current;
        if (!el || !m) {
            return;
        }
        const w = watch.current;
        if (w) {
            // The column itself can shrink for a bar above it, even with its parts at their minima.
            // The span tracks the CSS minimum even in a taller result. A render can replace any of
            // these nodes, or change the fold without a resize. Compare them without reading layout.
            const parts = [el, m, ...m.children, m.querySelector(".pk-least")];
            if (!grow) parts.push(m.querySelector("thead"), m.querySelector("[data-kind=tip]"));
            const next = [...parts, el.dataset.pkSize, el.dataset.pkLayout, el.dataset.pkEnlarged];
            if (w.seen.length === next.length && w.seen.every((v, i) => v === next[i])) {
                return;
            }
            w.seen = next;
            w.ro.disconnect();
            for (const part of parts) {
                if (part) {
                    w.ro.observe(part);
                }
            }
        }
        refresh();
    });
    return fit;
}

/** What rounded heights can differ by in fitResult (px). */
const ROUNDING = 2;

/**
 * A report at a fixed height needs room for a header and one row, or for a chart: at its least height
 * with half of that left for the open zones, in a wide report at half its least height. Give the
 * result a tip's place first (a notice stays), then offer to fold the zones. Count the room the button
 * and tip take now so a resize can bring them back in reverse order.
 * @param {HTMLElement} main
 * @param {HTMLElement} result
 * @param {number} least  the result's least height
 * @param {string | undefined} size  the width class
 * @param {boolean} grow  the report may grow past its box
 */
function fitResult(main, result, least, size, grow) {
    const button = /** @type {HTMLElement | null} */ (main.querySelector(".pk-show-result"));
    const head = result.querySelector("thead");
    const tip = /** @type {HTMLElement | null} */ (main.querySelector("[data-kind=tip]:only-child"));
    let spare = Infinity;
    // A low report can still need the tip's place for its first row after the zones fold.
    if (button || (tip && !grow)) {
        const back = button?.offsetHeight ? button.offsetHeight + parseFloat(getComputedStyle(main).rowGap) : 0;
        const room = result.clientHeight + back + (tip?.parentElement?.clientHeight ?? 0);
        if (head) {
            spare = room - head.offsetHeight - (result.querySelector("tr[data-r]")?.clientHeight ?? 0);
        } else if (result.querySelector(".pk-chart")) {
            const zones = main.querySelector(".pk-zones")?.clientHeight ?? 0;
            // a wide chart shrinks before its zones scroll (narrow.css)
            if (size === "wide") spare = room - least / 2;
            else spare = button ? room + zones - 1.5 * least : room - least;
        }
    }
    // The heights above are rounded, so the same room can measure 1 px more once the button or the tip
    // is away. What stepped aside comes back only with room beyond that, or it would come and go forever.
    const slack = (/** @type {string} */ mark) => (main.hasAttribute(mark) ? ROUNDING : 0);
    main.toggleAttribute("data-pk-cramped", button !== null && spare < slack("data-pk-cramped"));
    main.toggleAttribute("data-pk-defer", tip !== null && spare < tip.offsetHeight + slack("data-pk-defer"));
}

/**
 * Measures the least height (see useFitHeight) and sets it when it changed.
 * @param {HTMLElement | null} el
 * @param {HTMLElement | null} m
 * @param {FitState} f
 * @param {boolean} grow
 * @returns {boolean}  what the open zones need changed
 */
function measureFit(el, m, f, grow) {
    const result = m?.querySelector(".pk-least")?.parentElement;
    if (!el || !m || !result) {
        return false;
    }
    // Read the CSS value rather than the span's offsetHeight: a fraction of a pixel rounds up.
    const least = parseFloat(getComputedStyle(result).getPropertyValue("--pk-result-least")) || 0;
    const size = el.dataset.pkSize;
    fitResult(m, result, least, size, grow);
    // the content of the column with the result at its least height; the rest of the root around it
    const needMain = m.scrollHeight - result.offsetHeight + Math.ceil(least);
    const need = el.offsetHeight - m.clientHeight + needMain;
    // the same without the bars above the column (a load's, a failed reading's): they come and go, and
    // the zones would fold and open with them
    const own = el.offsetHeight - el.clientHeight + needMain;
    // what the open layout needs: measured while the zones are open and shown (not folded, not
    // enlarged); while they are folded, what they needed when they folded, less what the rest of the
    // column gave up since (a warning folded, a tip gone), so they open again once they fit. Only a
    // change of the rest moves it, so the folded layout's own parts (one tip at most) flip nothing.
    // Another width class lays the zones out anew: what they needed at the old one says nothing, so
    // the next open layout measures it again
    let changed = false;
    if (size !== f.size) {
        changed = f.open > 0;
        f.size = size;
        f.folded = null;
        f.open = 0;
    }
    let open = f.open;
    if (el.dataset.pkEnlarged !== undefined) {
        f.folded = null;
    } else if (el.dataset.pkLayout === undefined) {
        f.folded = null;
        open = own;
    } else if (f.open > 0) {
        f.folded ??= { need: own, open: f.open };
        open = f.folded.open - (f.folded.need - own);
    }
    if (Math.abs(open - f.open) > 1) {
        f.open = open;
        changed = true;
    }
    if (!grow) {
        f.need = 0;
        el.style.minHeight = "";
    } else if (Math.abs(need - f.need) > 1) {
        f.need = need;
        // inline, so no rule of the page (a card's min-height: 0) squeezes the report below it
        el.style.minHeight = `${need}px`;
    }
    return changed;
}
