// The same public reader contract for the example and the workbook plugin (#122).
// Each small fixture contains Country and Sales, in that order, with the same three rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encode } from "pivotkit-core";
import { readFile, retype, validatePlugin } from "pivotkit-core/import";
import xlsxReader from "pivotkit-xlsx";
import jsonLinesReader from "../examples/reader-plugin/src/index.js";
import { makeXlsx } from "../packages/pivotkit-xlsx/test/make-xlsx.js";

const rows = [["Peru", 1], ["Italy", 2], ["India", 3]];
const text = rows.map(([Country, Sales]) => JSON.stringify({ Country, Sales })).join("\n");
const workbook = (values) => makeXlsx({ sheets: [{ name: "Sales", rows: [["Country", "Sales"], ...values] }] });

// Enough rows for both readers to report progress at least twice between the first and last row.
checkReader(jsonLinesReader, {
    file: new File([text], "sales.jsonl"),
    broken: new File(['{"Country":'], "broken.jsonl"),
    large: () => new File([(text + "\n").repeat(18_000)], "large.jsonl")
});
checkReader(xlsxReader, {
    file: new File([workbook(rows)], "sales.xlsx"),
    broken: new File(["no workbook"], "broken.xlsx"),
    sheet: "Sales",
    large: () => {
        const many = Array.from({ length: 900 }, (_, i) => rows[i % rows.length]);
        return new File([workbook(many)], "large.xlsx");
    }
});

function checkReader(plugin, { file, broken, large, sheet }) {
    const name = plugin.name;
    test(`${name}: the descriptor loads the reader and lists the sheets when the format has them`, async () => {
        const reader = await validatePlugin(plugin).load();
        assert.equal(typeof reader.read, "function");
        if (sheet) assert.deepEqual((await reader.sheets(file)).map((s) => s.name), [sheet]);
    });

    test(`${name}: read locally with progress, encode the table and change a column's type`, async (t) => {
        const calls = watchGlobals(t);
        const progress = [];
        const table = await readFile(file, { plugins: [plugin], onProgress: (p) => progress.push({ ...p }) });
        assert.deepEqual(calls, []);
        assert.ok(progress.length > 0);
        for (const { phase, done, total } of progress) {
            assert.ok(["read", "unpack", "parse", "type"].includes(phase), phase);
            assert.ok(Number.isFinite(done) && Number.isFinite(total) && 0 <= done && done <= total, phase);
        }
        assert.deepEqual(table.columns, ["Country", "Sales"]);
        assert.deepEqual(table.types, ["string", "number"]);
        assert.deepEqual(table.data, [["Peru", "Italy", "India"], [1, 2, 3]]);
        assert.equal(encode(table).length, rows.length);
        assert.deepEqual(retype(table, { Sales: "string" }).data[1], ["1", "2", "3"]);
    });

    // Call the module itself: readFile already checks fileBytes before calling a plugin.
    test(`${name}: refuse a file over fileBytes before reading it and name each limit and the file`, async (t) => {
        const reader = await plugin.load();
        const bytes = t.mock.method(file, "arrayBuffer");
        const limits = { fileBytes: file.size - 1, rows: 1, columns: 1, importCells: 2 };
        for (const [limit, value] of Object.entries(limits)) {
            await assert.rejects(reader.read(file, { limits: { [limit]: value } }), (e) =>
                e.code === "LIMIT_EXCEEDED" && e.details.limit === limit && e.details.file === file.name);
            if (limit === "fileBytes") assert.equal(bytes.mock.callCount(), 0);
        }
    });

    test(`${name}: a broken file has a reason and a file name`, async () => {
        const reader = await plugin.load();
        await assert.rejects(reader.read(broken), (e) =>
            e.code === "INVALID_FILE" && e.details.file === broken.name && typeof e.details.reason === "string" && e.details.reason.length > 0);
    });

    test(`${name}: abort before reading and from the first progress report`, async () => {
        const reader = await plugin.load();
        await assert.rejects(reader.read(file, { signal: AbortSignal.abort() }), { name: "AbortError" });
        const controller = new AbortController();
        await assert.rejects(reader.read(file, { signal: controller.signal, onProgress: () => controller.abort() }), { name: "AbortError" });
        assert.ok(controller.signal.aborted);
    });

    test(`${name}: stop during parsing after the file has been read`, async () => {
        const reader = await plugin.load();
        const controller = new AbortController();
        // Check the fixture against this reader's actual reporting interval. Stopping at its only
        // parse report would also pass if the reader finished parsing before noticing the abort.
        const input = large();
        const steps = [];
        await reader.read(input, { onProgress: ({ phase, done, total }) => {
            if (phase === "parse" && done > 0 && done < total) steps.push(done);
        } });
        assert.ok(steps.length >= 2 && steps[1] > steps[0], "two distinct checkpoints during parsing");
        const after = [];
        const onProgress = ({ phase, done, total }) => {
            if (controller.signal.aborted) after.push({ phase, done });
            else if (phase === "parse" && done > 0 && done < total) controller.abort();
        };
        await assert.rejects(reader.read(input, { onProgress, signal: controller.signal }), { name: "AbortError" });
        assert.ok(controller.signal.aborted);
        // a reader that parses the rest before it looks at the signal reports again
        assert.deepEqual(after, []);
    });
}

// A reader runs on the page. Record attempts even when the reader catches the error.
function watchGlobals(t) {
    const calls = [];
    for (const name of ["Worker", "fetch", "XMLHttpRequest"]) {
        const before = Object.getOwnPropertyDescriptor(globalThis, name);
        function called() {
            calls.push(name);
            throw new Error(`The reader used ${name}`);
        }
        Object.defineProperty(globalThis, name, { value: called, configurable: true, writable: true });
        t.after(() => {
            if (before) Object.defineProperty(globalThis, name, before);
            else delete globalThis[name];
        });
    }
    return calls;
}
