// The values a reader plugin hands to the shared table, before and after a type override.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/index.js";
import { createTable, dateToIso, retype } from "../src/import.js";

function column(values, hints) {
    const table = createTable({ file: "records.dat", limits: LIMITS, hints });
    // A row with no value in any column would be left out.
    table.header(["Value", "Row"]);
    for (const [i, value] of values.entries()) table.row([value, i + 1]);
    return table.finish();
}

test("a plugin's large integer stays exact on both sides of the safe integer range", () => {
    const table = column([9_007_199_254_740_991n, 9_007_199_254_740_993n, -9_007_199_254_740_991n, -9_007_199_254_740_993n]);
    assert.deepEqual(table.raw[0], [Number.MAX_SAFE_INTEGER, "9007199254740993", Number.MIN_SAFE_INTEGER, "-9007199254740993"]);
    assert.equal(table.types[0], "string");
    assert.deepEqual(table.data[0], ["9007199254740991", "9007199254740993", "-9007199254740991", "-9007199254740993"]);
});

test("retyping a date column counts only dates with a value that does not convert", () => {
    const invalid = new Date(NaN);
    assert.equal(dateToIso(invalid), null);
    const table = column([invalid, new Date("2026-01-05T00:00:00Z"), null, new Date("2026-03-07T08:30:00Z")]);
    assert.equal(table.types[0], "date");
    assert.deepEqual(table.data[0], [null, "2026-01-05", null, "2026-03-07T08:30:00"]);
    const numbers = retype(table, { Value: "number" });
    assert.equal(numbers.types[0], "number");
    assert.deepEqual(numbers.data[0], [null, null, null, null]);
    assert.deepEqual(numbers.notes.map(({ code, params }) => [code, params]), [
        ["VALUES_NOT_CONVERTED", { column: "Value", type: "number", count: 2 }]
    ]);
});

test("dotted dates and dates with slashes refuse a day or time that would roll over", () => {
    const table = column([
        "29.02.2024 23:59:59", "02/29/2024", "29.02.1900", "04/31/2024", "0.12.2024", "13/01/2024", "1.0.2024",
        "29.02.2024 24:00", "02/29/2024 23:60", "29.02.2024 23:59:60", "29.02.2000"
    ], { dateOrder: "mdy" });
    const dates = retype(table, { Value: "date" });
    assert.equal(dates.types[0], "date");
    assert.deepEqual(dates.data[0], ["2024-02-29T23:59:59", "2024-02-29", null, null, null, null, null, null, null, null, "2000-02-29"]);
    assert.deepEqual(dates.notes.map(({ code, params }) => [code, params]), [
        ["VALUES_NOT_CONVERTED", { column: "Value", type: "date", count: 8 }]
    ]);
});

test("dates at the ends of the year keep four year digits and every non-midnight time", () => {
    const table = column(["1.1.0001 00:00:00", "1.1.0099 00:00:01", "31.12.2000 00:01:00", "31.12.2024 01:00:00"]);
    assert.equal(table.types[0], "date");
    assert.deepEqual(table.data[0], ["0001-01-01", "0099-01-01T00:00:01", "2000-12-31T00:01:00", "2024-12-31T01:00:00"]);
});
