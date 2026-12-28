/**
 * How much of a line fits (use-fits.js and use-tabs-fit.js). Check before the first paint, then
 * whenever the box or one of its parts changes size. Measure the border box as the parts are
 * measured, so both scale alike under a host's transform. Allow half a pixel for rounding.
 * @param {Element} box
 * @param {(Element | null)[]} parts
 * @param {(room: number) => void} check
 */
export function observeFit(box, parts, check) {
    const measure = () => check(box.getBoundingClientRect().width + 0.5);
    measure();
    if (typeof ResizeObserver !== "function") {
        return undefined;
    }
    const ro = new ResizeObserver(measure);
    for (const part of [box, ...parts]) {
        if (part) {
            ro.observe(part);
        }
    }
    return () => ro.disconnect();
}
