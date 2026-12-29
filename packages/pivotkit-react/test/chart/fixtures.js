// Sales by category, monthly revenue shared with pivotkit-core and a document for the tooltip.
import { computePivot, encode } from "pivotkit-core";
import { MONTH, MONTHLY } from "../../../../tests/pivot-fixtures.js";

export { MONTH, MONTHLY };

/** The same categories and values for a 100 % stack and the text alternative of its visible series. */
export function categorySales() {
    const SALES = encode([
        { Region: "North", Category: "Hardware", Revenue: 20 },
        { Region: "North", Category: "Services", Revenue: 10 },
        { Region: "North", Category: "Software", Revenue: 30 },
        { Region: "South", Category: "Hardware", Revenue: 15 },
        { Region: "South", Category: "Services", Revenue: 5 },
        { Region: "South", Category: "Software", Revenue: 25 }
    ]);
    const VIEW = { rows: ["Region"], cols: ["Category"], values: [{ field: "Revenue", agg: "sum" }], formatting: { locale: "en-US" } };
    return { SALES, VIEW };
}

/** The pivot of MONTHLY: months in Rows, products in Columns, the sum of revenue, with a chart's settings. */
export const linePivot = (chart, locale = "en-US") => computePivot(encode(MONTHLY), { derived: [MONTH], rows: ["Month"], cols: ["Product"], values: [{ field: "Revenue", agg: "sum" }], formatting: { locale }, chart });

/** A document with just what the tooltip's formatter uses: nodes with a style, a text and children. */
export function fakeDocument() {
    const node = () => ({ style: {}, textContent: "", children: [], append(...c) { this.children.push(...c); } });
    return /** @type {any} */ ({ createElement: () => node() });
}
