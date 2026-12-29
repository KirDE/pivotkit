// Long item names in menus, folded groups and chart legends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePivot, encode, normalize, toSeries } from "pivotkit-core";
import { itemTotals, totalRange, setItemFilter } from "../src/menu-ops.js";
import { colorsDrawn, legendEntries } from "../src/chart-entries.js";
import { shownOnly } from "../src/chart-legend.js";
import { chartTopics } from "../src/menu-topics.js";
import { rowFolding } from "../src/view-ops.js";
import { MENU } from "./helpers.js";
import { longKeys, longTexts } from "../../../tests/long-keys.js";
import { data } from "./filter-data.js";

test("menus, the legend and folded groups find long items of one length fast", async () => {
    const texts = longTexts(60);
    const data = encode(texts.map((Text, i) => ({ Text, n: i })));
    const v = normalize({ rows: ["Text"], values: [{ field: "n", agg: "sum" }] }, data).view;
    const series = texts.map((name) => ({ name, storedName: name }));
    const entries = texts.map((name) => ({ name, stored: name }));
    const chart = (type) => ({ getOption: () => ({ color: ["#111111", "#222222"], series: type === "pie" ? [{ type, data: series }] : series.map(({ name }) => ({ type, name })) }) });
    for (const [name, work] of Object.entries({
        setItemFilter: () => setItemFilter(v, "Text", texts.slice(1), texts),
        itemTotals: () => itemTotals(data, v, "Text", { field: "n", agg: "sum" }, []),
        shownOnly: () => shownOnly(toSeries(computePivot(data, { ...v, rows: [], cols: ["Text"] })), [texts[0]], false),
        rowFolding: () => rowFolding({ rows: ["Text", "n"], collapsed: { rows: [] } }, texts.map((text) => [text])),
        legendEntries: () => legendEntries("bar", { categories: [], storedCategories: [], series }),
        "the colours a chart draws": () => colorsDrawn(chart("bar")),
        "the colours of slices": () => colorsDrawn(chart("pie")),
        "Chart settings: Entries": () => chartTopics({ view: v, drawn: "bar", labels: MENU.en, entries, act: { display() {} }, drawnColors: new Map() })
    })) {
        const { keys, ofOneLength } = await longKeys(work);
        assert.ok(keys >= 59 && ofOneLength <= 4, `${name}: ${ofOneLength} of ${keys} keys of one length`);
    }
});

test("the items with the lowest and the highest total are named, long ones too", () => {
    const [low, high] = longTexts(2);
    const totals = (rows) => {
        const encoded = encode(rows);
        return itemTotals(encoded, normalize({ rows: ["Text"], values: [{ field: "n", agg: "sum" }] }, encoded).view, "Text", { field: "n", agg: "sum" }, []).totals;
    };
    assert.deepEqual(totalRange(totals([{ Text: "b", n: 5 }, { Text: high, n: 9 }, { Text: low, n: 1 }])), [{ item: low, total: 1 }, { item: high, total: 9 }]);
    assert.equal(totalRange(new Map([["b", { item: "b", total: null }]])), null);
    assert.equal(totalRange(new Map()), null);
});

test("the colour beside an entry is the one its chart draws, also for a long name", () => {
    const [name] = longTexts(1);
    const v = normalize({ rows: ["Region"], values: [{ field: "Units", agg: "sum" }] }, data).view;
    const drawnColors = colorsDrawn({ getOption: () => ({ color: ["#123456"], series: [{ type: "bar", name }] }) });
    const topic = chartTopics({ view: v, drawn: "bar", labels: MENU.en, entries: [{ name, stored: name }], act: { display() {} }, drawnColors }).find((t) => t.id === "series");
    assert.equal(topic.groups[0].choices[0].color.value, "#123456");
});
