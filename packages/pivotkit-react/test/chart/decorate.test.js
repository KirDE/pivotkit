// How a chart fits a narrow screen (chart-decorate.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePivot, encode, toEChartsOption } from "pivotkit-core";
import { BOTTOM_LEGEND_ROOM, pieLabelRoom } from "pivotkit-core/chart";
import { decorate } from "../../src/chart-decorate.js";

test("a donut on a phone: a right legend moves to the bottom, numbers that do not fit the ring go outside", () => {
    const rows = ["Central", "East", "North", "South", "West"].map((R, i) => ({ R, V: [32, 11, 17, 18, 22][i] }));
    const r = computePivot(encode(rows), { rows: ["R"], values: [{ field: "V", agg: "sum" }], display: "chart", chart: { type: "donut", legend: "right", labelPosition: "inside" } });
    const option = toEChartsOption(r);
    const style = /** @type {any} */ ({ getPropertyValue: () => "" });
    // wide: the legend stays on the right, the numbers inside the ring
    const wide = decorate(option, style, 480, undefined, 1280);
    assert.equal(wide.legend.orient, "vertical");
    assert.equal(wide.series[0].label.position, "inside");
    assert.equal(wide.series[0].right, option.series[0].right);
    // 390 px: the legend at the bottom with its room, the pie given back the width the legend took
    const phone = decorate(option, style, 480, undefined, 358);
    assert.equal(phone.legend.orient, undefined);
    assert.equal(phone.legend.right, undefined);
    assert.equal(phone.legend.bottom, 0);
    assert.equal(phone.series[0].right, undefined);
    assert.equal(phone.series[0].bottom, BOTTOM_LEGEND_ROOM + pieLabelRoom(480));
    assert.equal(phone.series[0].label.position, "inside");
    // so low that the ring is too thin for the numbers: they are written outside, on a line, in the text colour
    const low = decorate(option, /** @type {any} */ ({ getPropertyValue: (n) => (n === "--pk-text" ? "#eee" : "") }), 150, undefined, 358);
    assert.equal(low.series[0].label.position, undefined);
    assert.equal(low.series[0].label.color, "#eee");
    assert.deepEqual(low.series[0].labelLine, { show: true });
    assert.equal(low.series[0].label.formatter, option.series[0].label.formatter);
    // a bar chart's plot gets the width back too
    const bars = toEChartsOption(computePivot(encode(rows.map((x) => ({ ...x, C: "a" }))), { rows: ["R"], cols: ["C"], values: [{ field: "V", agg: "sum" }], chart: { type: "bar", legend: "right" } }));
    const narrowBars = decorate(bars, style, 480, undefined, 358);
    assert.equal(narrowBars.grid.right, 24);
    assert.equal(narrowBars.grid.bottom, BOTTOM_LEGEND_ROOM + 8);
});
