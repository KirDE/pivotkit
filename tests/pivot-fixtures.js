// Rows shared by pivotkit-core and pivotkit-react. Keep the large invalid views in issue-cases.js
// separate so the chart tests only load these small tables.

// Made-up sales rows shared by the tests. Region "West" has no product B; one row has a blank region.
export const SALES = [
    { Region: "North", Product: "A", Units: 3, Price: 10, Date: "2026-01-05", Rep: "Ann" },
    { Region: "North", Product: "A", Units: 5, Price: 12, Date: "2026-01-20", Rep: "Bob" },
    { Region: "North", Product: "B", Units: 2, Price: 20, Date: "2026-02-03", Rep: "Ann" },
    { Region: "South", Product: "A", Units: 7, Price: 10, Date: "2026-02-14", Rep: "Cid" },
    { Region: "South", Product: "B", Units: 1, Price: 25, Date: "2026-03-01", Rep: "Cid" },
    { Region: "South", Product: "B", Units: null, Price: 30, Date: "2026-03-09", Rep: "Dee" },
    { Region: "West", Product: "A", Units: 4, Price: 11, Date: "2026-04-30", Rep: "Eve" },
    { Region: null, Product: "A", Units: 6, Price: 9, Date: "2025-12-31", Rep: "Ann" }
];

/**
 * Revenue per month and product. A climbs by 10 a month (10, 20, 30, 40: average 25), B stays near 5
 * (5, 5, 7, 3: average 5, trend from 5.6 to 4.4). Stacked, the months are 15, 25, 37, 43: average 30,
 * trend from 15.6 to 44.4.
 */
export const MONTHLY = Object.freeze([
    { Date: "2026-01-15", Region: "North", Product: "A", Revenue: 10 },
    { Date: "2026-01-15", Region: "South", Product: "B", Revenue: 5 },
    { Date: "2026-02-15", Region: "North", Product: "A", Revenue: 20 },
    { Date: "2026-02-15", Region: "South", Product: "B", Revenue: 5 },
    { Date: "2026-03-15", Region: "South", Product: "A", Revenue: 30 },
    { Date: "2026-03-15", Region: "North", Product: "B", Revenue: 7 },
    { Date: "2026-04-15", Region: "South", Product: "A", Revenue: 40 },
    { Date: "2026-04-15", Region: "North", Product: "B", Revenue: 3 }
]);

/** The month of MONTHLY's date, as a derived field. */
export const MONTH = Object.freeze({ name: "Month", field: "Date", by: "yearMonth" });
