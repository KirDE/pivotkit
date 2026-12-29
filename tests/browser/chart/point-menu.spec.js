// A click on a bar, slice or cell of the chart opens a small menu at it (#53): "Show the rows" first,
// then "Only …" and "Without …" for its category and its series. A filter is one step: the chip shows
// it and Undo takes it back. A double click opens the rows at once. The keys work in the menu.
import { TEXTS, expect, test, textOf } from "../fixtures.js";
import { HARDWARE, NORTH, ROWS, SOFTWARE, VIEW, barMiddle, cellMiddle, chartOf, hover, inChart, linePoint, mount, mountReport, pointOf, sliceMiddle, tooltipOf } from "./report.js";

const onlyName = (item, field) => `${textOf("pointOnly", { item })} ${field}`;
// textContent joins the two lines of each filter entry without the space in its accessible name.
const barFilters = [
    textOf("pointOnly", { item: "North" }) + "Region",
    textOf("pointWithout", { item: "North" }) + "Region",
    textOf("pointOnly", { item: "Software" }) + "Category",
    textOf("pointWithout", { item: "Software" }) + "Category"
];
const menu = (page) => page.getByRole("menu");
const lastView = (page) => page.evaluate(() => window.__views.at(-1));
const slices = (chartEl) => inChart(chartEl, (chart) => chart.getOption().series[0].data.map((d) => d.name));

// Small and large totals alternate. Merging the small ones moves the remaining slices (#1773).
async function crowdedDonut(page) {
    const rows = Array.from({ length: 20 }, (_, i) => ({ Region: "R" + String(i).padStart(2, "0"), Revenue: i % 2 === 0 ? i + 1 : 200 + i }));
    const chartEl = await mount(page, { type: "donut", valueLabels: "percent", legend: "off", hidden: ["R03"] }, { rows, view: { cols: [] } });
    const { names, members } = await inChart(chartEl, (chart) => {
        const series = chart.getModel().getSeriesByIndex(0);
        const data = series.getData();
        return { names: Array.from({ length: data.count() }, (_, i) => data.getName(i)), members: series.getDataParams(data.count() - 1).data.members.map((m) => m.name) };
    });
    expect(members).toContain("R00");
    expect([...names, ...members]).not.toContain("R03");
    expect(names.at(-1)).toBe(TEXTS.core.otherSlices.replace("{count}", String(members.length)));
    return { chartEl, names };
}

/** The categories the chart draws now, in order. */
const categories = (chartEl) =>
    chartEl.evaluate(async (el) => {
        const { getInstanceByDom } = await import("echarts/core");
        return getInstanceByDom(el).getOption().xAxis[0].data.map((d) => (typeof d === "string" ? d : d.value));
    });

test.describe("the menu at a clicked point of the chart", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto("pages/host.html");
    });

    test("a bar's menu sits at the bar: Show the rows first, then Only and Without its region and its category", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" }, { cellClicks: true });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page)).toBeVisible();
        await expect(menu(page)).toHaveAccessibleName(textOf("pointMenu", { name: "North, Software" }));
        // the point's names on top; each filter entry with its field's name under it
        await expect(menu(page)).toContainText("North, Software");
        await expect(menu(page).getByRole("menuitem")).toHaveText([TEXTS.pointRows, ...barFilters]);
        // at the bar: the menu's corner within a few pixels of the click
        const box = await menu(page).boundingBox();
        expect(Math.min(Math.abs(box.x - at.x), Math.abs(box.x + box.width - at.x))).toBeLessThan(40);
        expect(Math.min(Math.abs(box.y - at.y), Math.abs(box.y + box.height - at.y))).toBeLessThan(40);
        // nothing opened yet: no rows, no call
        expect(await page.evaluate(() => window.__cellClicks)).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await expect(page.getByTestId("drill-panel")).toHaveCount(0);
    });

    test("an entry's field name is part of its name: it says which field the entry filters (#966)", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        const only = menu(page).getByTestId("point-only-row");
        await expect(only).toHaveAccessibleName(onlyName("North", "Region"));
        await expect(only).toHaveAccessibleDescription("");
    });

    test("while a point's menu is open no tooltip shows over it, also when the pointer moves on to another bar", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page)).toBeVisible();
        // the tooltip of the click goes (ECharts hides it after a short delay)
        await expect.poll(() => tooltipOf(chartEl)).toEqual([]);
        await hover(page, await pointOf(chartEl, barMiddle, { series: HARDWARE, index: NORTH }));
        // a tooltip would show after the pointer rests; give it the time it takes
        await page.waitForTimeout(400);
        expect(await tooltipOf(chartEl)).toEqual([]);
        // closed: the tooltip works again
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await hover(page, await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH }));
        await expect.poll(() => tooltipOf(chartEl)).not.toEqual([]);
    });

    test("when neither field fits the item limit and rows are off, a click leaves tooltips working", async ({ page }) => {
        await mountReport(page, { id: "limited", rows: ROWS, view: { ...VIEW, chart: { type: "bar" } }, height: 560, props: { drillDown: false, limits: { items: 2 } } });
        const chartEl = await chartOf(page, "limited", "bar");
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        // The anchor moves when the click has waited out a possible double click.
        await expect(page.locator("#limited .pk-point-anchor")).toHaveAttribute("style", /left:/);
        const next = await pointOf(chartEl, barMiddle, { series: HARDWARE, index: NORTH });
        await expect.poll(async () => {
            await hover(page, next);
            return tooltipOf(chartEl);
        }).toEqual(["North", "Hardware 20"]);
        await expect(menu(page)).toHaveCount(0);
    });

    test("Only keeps the one region as a filter, and Undo takes it back", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" });
        const before = await categories(chartEl);
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await menu(page).getByRole("menuitem", { name: textOf("pointOnly", { item: "North" }) }).click();
        await expect(menu(page)).toHaveCount(0);
        await expect.poll(() => categories(chartEl)).toEqual(["North"]);
        // the field's pick, as the chip's filter writes it (its chip says "1 of 3")
        await expect.poll(async () => (await lastView(page)).filters.map((f) => [f.field, f.type])).toEqual([["Region", "in"]]);
        await page.keyboard.press("ControlOrMeta+z");
        await expect.poll(() => categories(chartEl)).toEqual(before);
    });

    test("Without leaves the category out of the series; the keys move through the menu", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" });
        const at = await pointOf(chartEl, barMiddle, { series: HARDWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page).getByRole("menuitem").first()).toBeFocused();
        // down to "Without Hardware", the fifth entry, and Enter
        for (let i = 0; i < 4; i++) {
            await page.keyboard.press("ArrowDown");
        }
        await expect(menu(page).getByRole("menuitem", { name: textOf("pointWithout", { item: "Hardware" }) })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect.poll(() => chartEl.evaluate(async (el) => {
            const { getInstanceByDom } = await import("echarts/core");
            return getInstanceByDom(el).getOption().series.map((s) => s.name);
        })).toEqual(["Services", "Software"]);
    });

    test("Show the rows opens the bar's rows; a double click opens them at once, without the menu", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar" }, { cellClicks: true });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page).getByRole("menuitem").first()).toBeFocused();
        await page.keyboard.press("Enter");
        const panel = page.getByTestId("drill-panel");
        await expect(panel).toBeVisible();
        expect(await page.evaluate(() => window.__cellClicks)).toEqual([{ row: ["North"], col: ["Software"], count: 1, value: 30 }]);
        await page.keyboard.press("Escape");
        await expect(panel).toHaveCount(0);
        await page.mouse.dblclick(at.x, at.y);
        await expect(panel).toBeVisible();
        await expect(menu(page)).toHaveCount(0);
    });

    test("drillDown off: no Show the rows without onCellClick; with it, Show the rows is the host's call (#705)", async ({ page }) => {
        let chartEl = await mount(page, { type: "bar" }, { drillDown: false });
        let at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page).getByRole("menuitem")).toHaveText(barFilters);
        await page.keyboard.press("Escape");
        // the host listens: the entry calls it, and no panel opens
        chartEl = await mount(page, { type: "bar" }, { drillDown: false, cellClicks: true });
        at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await page.mouse.click(at.x, at.y);
        await menu(page).getByRole("menuitem", { name: TEXTS.pointRows }).click();
        await expect.poll(() => page.evaluate(() => window.__cellClicks)).toEqual([{ row: ["North"], col: ["Software"], count: 1, value: 30 }]);
        await expect(page.getByTestId("drill-panel")).toHaveCount(0);
    });

    // The February point joins two sales. An automatic chart puts Month along the bottom
    // even when the table has Month in Columns (#698).
    const sales = [
        { Date: "2026-01-03", Region: "North", Revenue: 10 },
        { Date: "2026-02-04", Region: "North", Revenue: 12 },
        { Date: "2026-02-21", Region: "North", Revenue: 8 },
        { Date: "2026-03-05", Region: "North", Revenue: 15 },
        { Date: "2026-02-08", Region: "South", Revenue: 5 }
    ];
    const derived = [{ field: "Date", name: "Month", by: "yearMonth" }];

    test("an automatic chart swaps the axes for a date, but its point still opens the table's row and column", async ({ page }) => {
        const view = { derived, rows: ["Region"], cols: ["Month"] };
        const chartEl = await mount(page, {}, { rows: sales, view, cellClicks: true });
        const at = await pointOf(chartEl, linePoint, { index: 1, value: 20 });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page).getByTestId("point-only-row")).toHaveAccessibleName(onlyName("North", "Region"));
        await expect(menu(page).getByTestId("point-only-col")).toHaveAccessibleName(onlyName("Feb 2026", "Month"));
        await menu(page).getByTestId("point-rows").click();
        await expect.poll(() => page.evaluate(() => window.__cellClicks)).toEqual([{ row: ["North"], col: [202602], count: 2, value: 20 }]);
    });

    test("Only on a grouped date keeps the whole month", async ({ page }) => {
        const view = { derived, rows: ["Month"], cols: ["Region"] };
        const chartEl = await mount(page, { type: "bar" }, { rows: sales, view });
        const at = await pointOf(chartEl, barMiddle, { series: 0, index: 1 });
        await page.mouse.click(at.x, at.y);
        await menu(page).getByRole("menuitem", { name: onlyName("Feb 2026", "Month") }).click();
        await expect.poll(() => categories(chartEl)).toEqual(["Feb 2026"]);
        expect((await lastView(page)).filters.map((f) => [f.field, f.type])).toEqual([["Month", "in"]]);
    });

    test("Show the rows of a 100 % stack gives the host the original amount", async ({ page }) => {
        const chartEl = await mount(page, { type: "bar", stacked: true, stackPercent: true }, { cellClicks: true });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        await hover(page, at);
        await expect.poll(() => tooltipOf(chartEl)).toEqual(["North", "Software 30 50.0%", `${TEXTS.chartTotal} 60`]);
        await page.mouse.click(at.x, at.y);
        await menu(page).getByTestId("point-rows").click();
        await expect.poll(() => page.evaluate(() => window.__cellClicks)).toEqual([{ row: ["North"], col: ["Software"], count: 1, value: 30 }]);
    });

    test("a heatmap's cell: its row's and its column's items; Only keeps the column", async ({ page }) => {
        const chartEl = await mount(page, { type: "heatmap" });
        const at = await pointOf(chartEl, cellMiddle, { x: SOFTWARE, y: NORTH });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page)).toContainText("North, Software");
        await menu(page).getByRole("menuitem", { name: new RegExp(`^${RegExp.escape(textOf("pointOnly", { item: "Software" }))}`) }).click();
        await expect.poll(async () => (await lastView(page)).filters.map((f) => [f.field, f.type])).toEqual([["Category", "in"]]);
    });

    test("a pie skips empty and non-positive totals but filters the month clicked (#1773)", async ({ page }) => {
        const rows = [null, 0, -1, 20, 30].map((Revenue, i) => ({ Date: `2026-0${i + 1}-03`, Revenue }));
        const chartEl = await mount(page, { type: "pie" }, { rows, view: { derived, rows: ["Month"], cols: [] } });
        expect(await slices(chartEl)).toEqual(["Apr 2026", "May 2026"]);
        const at = await pointOf(chartEl, sliceMiddle, { index: 0 });
        await page.mouse.click(at.x, at.y);
        await menu(page).getByRole("menuitem", { name: onlyName("Apr 2026", "Month") }).click();
        await expect.poll(() => slices(chartEl)).toEqual(["Apr 2026"]);
    });

    test("after small slices merge, Only keeps the visible slice that was clicked (#1773)", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const { chartEl, names } = await crowdedDonut(page);
        const at = await pointOf(chartEl, sliceMiddle, { index: 0 });
        await page.mouse.click(at.x, at.y);
        await menu(page).getByRole("menuitem", { name: onlyName(names[0], "Region") }).click();
        await expect.poll(() => slices(chartEl)).toEqual([names[0]]);
    });

    test("a slice adds up every column: Only and Without, no rows of its own", async ({ page }) => {
        const chartEl = await mount(page, { type: "pie" }, { view: { cols: [] } });
        const at = await pointOf(chartEl, sliceMiddle, { index: 0 });
        await page.mouse.click(at.x, at.y);
        await expect(menu(page)).toBeVisible();
        const items = await menu(page).getByRole("menuitem").allTextContents();
        expect(items).toHaveLength(2);
        expect(items[0]).toMatch(new RegExp(`^${RegExp.escape(textOf("pointOnly", { item: "" }))}`));
        expect(items[1]).toMatch(new RegExp(`^${RegExp.escape(textOf("pointWithout", { item: "" }))}`));
    });
});

test.describe("a touch screen", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false });

    test("Other keeps its tooltip and has no single category to filter (#1773)", async ({ page }) => {
        await page.goto("pages/host.html");
        const { chartEl, names } = await crowdedDonut(page);
        const at = await pointOf(chartEl, sliceMiddle, { index: names.length - 1 });
        await page.touchscreen.tap(at.x, at.y);
        await expect.poll(() => tooltipOf(chartEl)).toContainEqual(expect.stringContaining(names.at(-1)));
        await page.touchscreen.tap(at.x, at.y);
        // The next tap can still reach a real slice and show its tooltip.
        const first = await pointOf(chartEl, sliceMiddle, { index: 0 });
        await page.touchscreen.tap(first.x, first.y);
        await expect.poll(() => tooltipOf(chartEl)).toContainEqual(expect.stringContaining(names[0]));
        await expect(menu(page)).toHaveCount(0);
    });

    test("on a phone the menu is a sheet at the bottom, and its entries are big enough to tap", async ({ page }) => {
        await page.goto("pages/host.html");
        const chartEl = await mount(page, { type: "bar" });
        const at = await pointOf(chartEl, barMiddle, { series: SOFTWARE, index: NORTH });
        // the first tap shows the tooltip, the second opens the menu
        await page.touchscreen.tap(at.x, at.y);
        // a person's pace between the taps, no double tap
        await page.waitForTimeout(400);
        await page.touchscreen.tap(at.x, at.y);
        await expect(menu(page)).toBeVisible();
        // the click a phone sends after the tap does not close it
        await page.waitForTimeout(400);
        await expect(menu(page)).toBeVisible();
        const heights = await menu(page).getByRole("menuitem").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        expect(heights.every((h) => h >= 44)).toBe(true);
        await menu(page).getByRole("menuitem", { name: textOf("pointOnly", { item: "North" }) }).tap();
        await expect.poll(() => categories(chartEl)).toEqual(["North"]);
    });
});
