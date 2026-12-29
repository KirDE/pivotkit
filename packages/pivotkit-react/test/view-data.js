// Sales by region and product for view changes, sorting and filtering.
import { encode, normalize } from "pivotkit-core";

export const data = encode([
    { Region: "North", Product: "A", Units: 3, Date: "2026-01-05" },
    { Region: "South", Product: "B", Units: 7, Date: "2026-02-14" },
    { Region: "West", Product: "A", Units: 1, Date: "2026-02-20" }
]);
export const norm = (v) => normalize(v, data).view;
export const empty = norm({});
