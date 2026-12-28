/*
 * Whether a line of text fits its box whole: the zones' folded summary shows its list of fields where
 * it fits, else a count (zones.jsx). The text's own width is measured while it shows whole, before the
 * first paint and whenever it changes (a font that loads); a resize of the box compares that width
 * with the width the box has now.
 */

import { useRef, useState } from "react";
import { useIsoLayoutEffect } from "./iso.js";
import { observeFit } from "./observe-fit.js";

/**
 * @param {React.RefObject<HTMLElement | null>} box  the line: one line high, as wide as its place
 *   gives it (so its own widths say nothing about the text)
 * @param {React.RefObject<HTMLElement | null>} text  the whole text inside it, inline, as wide as the
 *   text; there while the text shows
 * @param {string} key  the text: a new one is shown and measured whole first
 * @returns {boolean}  true while the whole text fits
 */
export function useFits(box, text, key) {
    const [state, setState] = useState({ key, fits: true });
    // the width the whole text needs, measured while it showed
    const need = useRef(0);
    const fits = state.key === key ? state.fits : true;
    useIsoLayoutEffect(() => {
        const el = box.current;
        if (!el) {
            return undefined;
        }
        // shown whole but nothing to measure (a line that never turns into a count): it always fits
        if (fits && !text.current) {
            need.current = 0;
        }
        return observeFit(el, [text.current], (room) => {
            if (text.current) {
                need.current = text.current.getBoundingClientRect().width;
            }
            const now = need.current <= room;
            setState((old) => (old.key === key && old.fits === now ? old : { key, fits: now }));
        });
    }, [key, fits]);
    return fits;
}
