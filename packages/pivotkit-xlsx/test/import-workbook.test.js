// The preview benchmark must compare the same values. Only the presentation changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { read } from "pivotkit-xlsx/reader";
import { tempDir } from "../../../tests/temp-dir.js";
import { workbook } from "./import-workbook.js";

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
