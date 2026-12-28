// The data of the chart tests, shared with the browser's chart specs (tests/browser/chart/report.js).

/**
 * Revenue per region and category. East sells no hardware: a series without a value at a category.
 * Stacked, North is 60 (20 + 10 + 30), South 45, East 52.
 */
export const REVENUE = Object.freeze([
    { Region: "North", Category: "Hardware", Revenue: 20 },
    { Region: "North", Category: "Services", Revenue: 10 },
    { Region: "North", Category: "Software", Revenue: 30 },
    { Region: "South", Category: "Hardware", Revenue: 15 },
    { Region: "South", Category: "Services", Revenue: 5 },
    { Region: "South", Category: "Software", Revenue: 25 },
    { Region: "East", Category: "Services", Revenue: 12 },
    { Region: "East", Category: "Software", Revenue: 40 }
]);

export { MONTH, MONTHLY } from "../../../../tests/pivot-fixtures.js";
