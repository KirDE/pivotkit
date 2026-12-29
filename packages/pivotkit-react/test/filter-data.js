// Releases across three years for filter rules, date choices and long item names.
import { encode, normalize } from "pivotkit-core";
import { groupField } from "../src/view-ops.js";

export const data = encode([
    { Region: "North", Units: 3, Price: 10, Released: "2019-05-01" },
    { Region: "South", Units: 7, Price: 20, Released: "2022-02-14" },
    { Region: "West", Units: 1, Price: 30, Released: "2025-12-20" }
]);
export const norm = (v) => normalize(v, data).view;
export const types = new Map([["region", "string"], ["units", "number"], ["price", "number"], ["released", "date"]]);
export const YEAR = "Released (Year)";
export const byYear = norm(groupField(norm({ rows: ["Released"] }), "Released", "year", { name: YEAR }).view);
