// The playground's controls replace the address before a new report reads its start view.
import { toViewFile } from "pivotkit-core";
import { encodeViewLink } from "pivotkit-core/link";
import { chips, expect, test, textOf } from "./fixtures.js";

test("changing the row count, start or data keeps the route and replaces the view", async ({ page }) => {
    const route = "#/reports/a?tab=2";
    await page.goto(`?data=sales&theme=light${route}`);
    const length = await page.evaluate(() => history.length);
    const edit = async (field) => {
        await page.getByRole("button", { name: textOf("removeField", { field }) }).click();
        await expect.poll(() => page.url()).toContain("&pivot-playground=");
    };
    const check = async (query, fields) => {
        await expect.poll(() => chips(page, "rows")).toEqual(fields);
        await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ theme: "light", ...query });
        expect(new URL(page.url()).hash).toBe(route);
        expect(await page.evaluate(() => history.length)).toBe(length);
    };

    await edit("Country");
    await page.getByTestId("pg-size").selectOption("2000");
    await check({ data: "sales", rows: "2000", start: "revenue-by-region-and-category" }, ["Region", "Country"]);
    await edit("Country");
    await page.getByTestId("pg-preset").selectOption("2");
    await check({ data: "sales", rows: "2000", start: "top-3-products-per-region" }, ["Region", "Product"]);
    await edit("Product");
    await page.getByTestId("pg-dataset").selectOption("tickets");
    await check({ data: "tickets", start: "tickets-per-team-and-priority" }, ["Team"]);
    await page.getByTestId("pg-preset").selectOption("-1");
    await check({ data: "tickets", start: "empty" }, []);
    await expect(page.getByTestId("empty-state")).toBeVisible();
});

test("after a switch to a link's data, changing the row count keeps its view and choosing a start replaces it", async ({ page }) => {
    const view = { rows: ["Product"], values: [{ field: "Units", agg: "sum" }] };
    const link = encodeViewLink(toViewFile(view, { source: { id: "sales" } }, { link: true }));
    await page.goto(`?data=tickets&rows=2000#pivot-playground=${link}`);
    await page.getByTestId("link-check").getByTestId("load-switch").click();
    await expect.poll(() => chips(page, "rows")).toEqual(["Product"]);
    await expect(page.getByTestId("pg-preset")).toHaveValue("-1");
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ data: "sales", start: "empty" });
    expect(new URL(page.url()).hash).toBe("");
    await page.getByTestId("pg-size").selectOption("4000");
    await expect.poll(() => new URL(page.url()).searchParams.get("rows")).toBe("4000");
    await expect.poll(() => chips(page, "rows")).toEqual(["Product"]);
    await page.getByTestId("pg-preset").selectOption("0");
    await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country"]);
});
