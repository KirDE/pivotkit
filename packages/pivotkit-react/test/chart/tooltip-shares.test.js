// Shares of a category, a series, a stack or a pie in the tooltip (#54).
import { test } from "node:test";
import assert from "node:assert/strict";
import { tooltipContent } from "../../src/chart-tooltip.js";

const fmt = (v) => String(v);
const share = (v) => `${v.toFixed(1)}%`;
/** ECharts' parameters of an axis tooltip at North: Hardware 20, Services 10, Software 30. */
const NORTH = [20, 10, 30].map((value, seriesIndex) => ({ seriesIndex, dataIndex: 0, seriesName: ["Hardware", "Services", "Software"][seriesIndex], name: "North", axisValueLabel: "North", value, color: "#123456" }));
const additive = [0, 1, 2].map(() => ({ type: "bar", additive: true }));

test("the share in the tooltip: of the category's total across series, of the series' total with one series, of the pie (#54)", () => {
    const options = { valueFormatter: fmt, shareFormatter: share, share: true, series: additive };
    // the element under the pointer: its share of the category's 60
    const one = tooltipContent(NORTH, { ...options, hover: { seriesIndex: 2, dataIndex: 0 } });
    assert.deepEqual(one.lines, [{ color: "#123456", name: "Software", value: "30", share: "50.0%" }]);
    // every series: each one's share
    const all = tooltipContent(NORTH, { ...options, mode: "axis" });
    assert.deepEqual(all.lines.map((l) => l.share), ["33.3%", "16.7%", "50.0%"]);
    // one series: its share of the series' total over the categories (seriesTotals)
    const single = tooltipContent([NORTH[0]], { ...options, series: [additive[0]], seriesTotals: [80] });
    assert.equal(single.lines[0].share, "25.0%");
    // a pie: ECharts' own percent of the slices shown
    const pie = tooltipContent({ seriesType: "pie", seriesName: "Sum of Revenue", name: "North", value: 60, percent: 37.5, color: "#abc" }, options);
    assert.equal(pie.lines[0].share, "37.5%");
    // no share: the setting off, a value that does not add up, a part below zero, a heatmap
    assert.equal(tooltipContent(NORTH, { ...options, share: false, mode: "axis" }).lines[0].share, undefined);
    assert.equal(tooltipContent(NORTH, { ...options, mode: "axis", series: additive.map((s) => ({ ...s, additive: false })) }).lines[0].share, undefined);
    assert.equal(tooltipContent([NORTH[0], { ...NORTH[1], value: -10 }], { ...options, mode: "axis" }).lines[0].share, undefined);
    assert.equal(tooltipContent({ seriesType: "heatmap", seriesName: "x", value: [0, 0, 5] }, { ...options, xNames: ["a"], yNames: ["b"] }).lines[0].share, undefined);
});

test("the share's basis follows the chart's series: several share the category's total, and one part left has none (#54 review)", () => {
    const options = { valueFormatter: fmt, shareFormatter: share, share: true, series: additive, seriesTotals: [80, 40, 100], mode: "axis" };
    // a null in Services: Hardware and Software share their 50
    const withNull = tooltipContent([NORTH[0], { ...NORTH[1], value: null }, NORTH[2]], options);
    assert.deepEqual(withNull.lines.map((l) => l.share), ["40.0%", "60.0%"]);
    // only Hardware has a value at the category: no share, not its share of the series' 80
    const one = tooltipContent([NORTH[0], { ...NORTH[1], value: null }, { ...NORTH[2], value: null }], options);
    assert.deepEqual(one.lines.map((l) => l.share), [undefined]);
    // two series hidden in the legend: ECharts hands the one left; still no share
    const hidden = tooltipContent([NORTH[0]], options);
    assert.equal(hidden.lines[0].share, undefined);
    // a chart of one series: its own total
    assert.equal(tooltipContent([NORTH[0]], { ...options, series: [additive[0]], seriesTotals: [80] }).lines[0].share, "25.0%");
});

test("on a 100 % stack the share is computed from each part's value, once; without the setting the stack's own share shows (#36, #54)", () => {
    // ECharts' parameters of a 100 % stack: the share drawn as the value, the part's value as raw
    const parts = [20, 10, 30].map((raw, seriesIndex) => ({ seriesIndex, dataIndex: 0, seriesName: ["Hardware", "Services", "Software"][seriesIndex], name: "North", axisValueLabel: "North", value: (raw / 60) * 100, data: { value: (raw / 60) * 100, raw }, color: "#123456" }));
    const options = { valueFormatter: fmt, shareFormatter: share, series: additive.map((x) => ({ ...x, stack: "total" })), mode: "axis" };
    const on = tooltipContent(parts, { ...options, share: true });
    assert.deepEqual(on.lines.map((l) => [l.value, l.share]), [["20", "33.3%"], ["10", "16.7%"], ["30", "50.0%"]]);
    assert.deepEqual(on.total, { name: "Total", value: "60" });
    const off = tooltipContent(parts, options);
    assert.deepEqual(off.lines.map((l) => [l.value, l.share]), [["20", "33.3%"], ["10", "16.7%"], ["30", "50.0%"]]);
});

test("a pie's share only for values that add up (#54 review)", () => {
    const slice = { seriesType: "pie", seriesIndex: 0, seriesName: "Average of Revenue", name: "North", value: 20, percent: 37.5, color: "#abc" };
    const options = { valueFormatter: fmt, shareFormatter: share, share: true };
    assert.equal(tooltipContent(slice, { ...options, series: [{ type: "pie", additive: true }] }).lines[0].share, "37.5%");
    assert.equal(tooltipContent(slice, { ...options, series: [{ type: "pie", additive: false }] }).lines[0].share, undefined);
});
