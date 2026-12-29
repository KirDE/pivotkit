/*
 * Whether the row beside the tabs Table and Chart takes its next shorter form (view-tabs.jsx, #706,
 * #943). On a report that is not narrow, the buttons take their short form ("Settings" and the icons
 * of Enlarge and Full screen, as in the narrow layout) when the row has no room for their whole
 * names. On a narrow report, the tabs drop their icons when the row has no room for them and would
 * fit without them.
 *
 * When a narrow row crosses a container query, the tabs' padding can change while their icons
 * are hidden. If the width the bare row needs changes, show the icons again to measure both
 * thresholds with the new padding. Switching forms itself can change the width by a fraction
 * more or less than expected, so only compare measurements made in the same form.
 */

import { useRef, useState } from "react";
import { useIsoLayoutEffect } from "./iso.js";
import { observeFit } from "./observe-fit.js";

// Widths, gaps and minimums all in layout pixels, even under a host's transform.
const width = (/** @type {Element} */ el) => parseFloat(getComputedStyle(el).width);

/** The gap (px) between the items of a flex box. */
const gap = (/** @type {Element} */ el) => parseFloat(getComputedStyle(el).columnGap) || 0;

/**
 * The width (px) the row needs for the tabs and every button beside them on one line, as they show
 * now.
 * @param {HTMLElement} row  the row, `.pk-result-head`
 */
function oneLine(row) {
    const [tabs, actions] = row.children;
    if (!tabs || !actions) {
        return 0;
    }
    const between = gap(actions);
    return [...actions.children].reduce((sum, button, i) => sum + width(button) + (i ? between : gap(row)), width(tabs));
}

/**
 * The width (px) the tabs' icons take, each with the gap to its tab's name: what the row saves
 * without them.
 * @param {HTMLElement} row  the row, `.pk-result-head`
 */
function tabIcons(row) {
    return [...row.querySelectorAll(".pk-tab > .pk-icon")].reduce((sum, icon) => {
        const tab = /** @type {HTMLElement} */ (icon.parentElement);
        const minimum = parseFloat(getComputedStyle(tab).minWidth) || 0;
        return sum + Math.min(width(icon) + gap(tab), width(tab) - minimum);
    }, 0);
}

/**
 * @param {React.RefObject<HTMLElement | null>} row  the row, `.pk-result-head`
 * @param {boolean} narrow  shorten the tabs on a phone, the buttons elsewhere
 * @param {string} contents  the layout and what the row holds, measured anew when either changes
 * @returns {boolean} whether the row takes the shorter form
 */
export function useTabsFit(row, narrow, contents) {
    const [shortened, setShortened] = useState("");
    const short = shortened === contents;
    const full = useRef(0);
    const bare = useRef(0);
    useIsoLayoutEffect(() => {
        const el = row.current;
        if (!el || typeof ResizeObserver !== "function") return undefined;
        const before = narrow && short && oneLine(el);
        return observeFit(el, [...el.children], () => {
            const room = width(el) + 0.5;
            if (!short) {
                full.current = oneLine(el);
                bare.current = narrow ? full.current - tabIcons(el) : 0;
            }
            setShortened(full.current > room && bare.current <= room && (!before || oneLine(el) === before) ? contents : "");
        });
    }, [row, narrow, contents, short]);
    return short;
}
