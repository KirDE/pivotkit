// The preview benchmark must compare the same values. Only the presentation changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { read } from "pivotkit-xlsx/reader";
import { tempDir } from "../../../tests/temp-dir.js";
import { workbook } from "./import-workbook.js";
import { memoryReserve } from "../../../bench/browser/browser-rss.js";

test("the preview benchmark keeps a memory reserve during the run, including with an override", () => {
    const GiB = 1024 ** 3;
    assert.deepEqual(memoryReserve(false), { start: 2 * GiB, keep: GiB });
    assert.deepEqual(memoryReserve(true), { start: 13 * GiB, keep: 10 * GiB });
    assert.deepEqual(memoryReserve(false, "256"), { start: GiB / 2, keep: GiB / 4 });
    for (const value of ["", "0", "-1", "1.5", "NaN", "1GiB", "999999999999"]) {
        assert.throws(() => memoryReserve(true, value), /PIVOTKIT_BENCH_FREE_MIB/);
    }
});

test("the browser benchmark colours each cell, freezes the header and filters the same rows", async () => {
    const dir = tempDir("xlsx-pair");
    const make = async (name, spec) => {
        const path = join(dir, name);
        const info = workbook(path, spec);
        const bytes = readFileSync(path);
        assert.equal(bytes.length, info.bytes);
        const parts = unzipSync(bytes);
        assert.equal(Object.values(parts).reduce((n, part) => n + part.length, 0), info.unpacked);
        const table = await read(bytes);
        assert.equal(table.rowCount, info.rows);
        assert.equal(table.columns.length, 20);
        return { table, sheet: strFromU8(parts["xl/worksheets/sheet1.xml"]), styles: strFromU8(parts["xl/styles.xml"]) };
    };
    const formatted = await make("formatted.xlsx", { targetMB: 0.1 });
    const rows = formatted.table.rowCount;
    const plain = await make("plain.xlsx", { rows });
    assert.deepEqual(plain.table.data, formatted.table.data);
    assert.deepEqual(plain.table.types, formatted.table.types);
    assert.deepEqual(plain.table.columns, formatted.table.columns);
    assert.equal((formatted.sheet.match(/<c [^>]+ s="/g) ?? []).length, (rows + 1) * 20);
    assert.equal((formatted.styles.match(/patternType="solid"/g) ?? []).length, 256);
    assert.match(formatted.sheet, /<pane [^>]+state="frozen"/);
    assert.ok(formatted.sheet.includes(`<autoFilter ref="A1:T${rows + 1}"/>`));
    assert.doesNotMatch(plain.sheet, /<pane |<autoFilter |<c [^>]+ s="/);
});
