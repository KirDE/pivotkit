// The host's colour map by theme and the colours the browser can draw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { colorMapFor } from "../../src/chart-colors.js";
import { screenColor } from "../../src/chart-decorate.js";

test("the host's colorMap: one colour, or one for light and one for dark; anything else is left out", () => {
    const map = { Failed: "#e3000f", Success: ["#287233", "#4caf50"], Odd: 3, Three: ["#111", "#222", "#333"] };
    assert.deepEqual(colorMapFor(map, "light"), { Failed: "#e3000f", Success: "#287233" });
    assert.deepEqual(colorMapFor(map, "dark"), { Failed: "#e3000f", Success: "#4caf50" });
    assert.equal(colorMapFor(null, "light"), undefined);
    assert.equal(colorMapFor(["#fff"], "light"), undefined);
    // a name like a prototype's is a name like any other
    assert.deepEqual(colorMapFor(JSON.parse('{"__proto__":"#abc"}'), "light"), JSON.parse('{"__proto__":"#abc"}'));
});

test("screenColor: a colour ECharts reads as it is, another as the canvas draws it, null for one the canvas does not take (#386)", () => {
    // a 2D context as a browser's: fillStyle keeps its colour when it is given one it does not take,
    // and a pixel is what the last fillStyle it took paints
    const DRAWN = { transparent: [0, 0, 0, 0], "oklch(0.96 0.02 250)": [232, 243, 255, 255], "rgb(178 34 34)": [178, 34, 34, 255] };
    const SHOWN = { transparent: "rgba(0, 0, 0, 0)", "oklch(0.96 0.02 250)": "oklch(0.96 0.02 250)", "rgb(178 34 34)": "#b22222" };
    let style = "#000000";
    const ctx = {
        get fillStyle() {
            return Object.hasOwn(SHOWN, style) ? SHOWN[style] : style;
        },
        set fillStyle(v) {
            if (Object.hasOwn(DRAWN, v)) style = v;
        },
        clearRect() {},
        fillRect() {},
        getImageData: () => ({ data: Uint8ClampedArray.from(DRAWN[style]) })
    };
    const doc = { createElement: () => ({ getContext: () => ctx }) };
    const hexOnly = (c) => /^#[\da-f]{6}$/i.test(c);
    const kept = globalThis.CSS;
    // CSS.supports takes all of these, light-dark() and an unresolved var() included
    globalThis.CSS = { supports: () => true };
    try {
        const read = screenColor(/** @type {any} */ (doc), hexOnly);
        assert.equal(read("#003366"), "#003366");
        assert.equal(read("oklch(0.96 0.02 250)"), "#e8f3ff");
        assert.equal(read("rgb(178 34 34)"), "#b22222");
        // the canvas does not take them: fillStyle stays the sentinel, never the colour drawn before
        assert.equal(read("light-dark(#fff, #000)"), null);
        assert.equal(read("var(--pk-missing)"), null);
    } finally {
        globalThis.CSS = kept;
    }
    // without CSS.supports (no browser) nothing is drawn
    assert.equal(screenColor(/** @type {any} */ (doc), hexOnly)("oklch(0.5 0.1 200)"), null);
});
