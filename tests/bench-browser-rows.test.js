// The browser benchmark's check of the row counts (bench/browser/check-rows.js), with the report's own words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { wrongRows } from "../bench/browser/check-rows.js";

test("the benchmark accepts the report's count, with and without a filter (#1786)", () => {
    assert.equal(wrongRows("100,000 rows", 100_000), undefined);
    assert.equal(wrongRows("80,000 of 100,000 rows", 100_000, 80_000), undefined);
});

test("the benchmark names a count that is wrong", () => {
    assert.match(wrongRows("99,999 rows", 100_000) ?? "", /99,999.*100,000/);
    // the count of the rows left is right, the total is not
    assert.match(wrongRows("80,000 of 90,000 rows", 100_000, 80_000) ?? "", /90,000.*100,000/);
    // a report that did not filter
    assert.match(wrongRows("100,000 rows", 100_000, 80_000) ?? "", /80,000/);
});
