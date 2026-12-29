// Files the report writes (files.js), from safe names to a PNG on the clipboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BIDI_CONTROLS as exportControls } from "pivotkit-core/internal";
import { BIDI_CONTROLS, copyImage, dataUrlToBlob, fileNameWith, safeFileName } from "../src/files.js";
import { cpuClock } from "../../../tests/cpu-time.js";

test("file names: no path, no reserved characters or names", () => {
    assert.equal(safeFileName("report"), "report");
    assert.equal(safeFileName(" .report. . "), "report");
    // trailing dots and spaces are trimmed in linear time (a regex for them backtracked quadratically)
    const cpu = cpuClock();
    assert.equal(safeFileName(`a${". ".repeat(200_000)}x`), `a${". ".repeat(200_000)}x`.slice(0, 120).replace(/[\s.]+$/, ""));
    assert.equal(safeFileName(`a${". ".repeat(200_000)}`), "a");
    assert.ok(cpu() < 200, `${Math.round(cpu())} ms of CPU`);
    assert.equal(safeFileName("../../etc/passwd"), "etc-passwd");
    assert.equal(safeFileName("C:\\\\temp\\\\x"), "C-temp-x");
    assert.equal(safeFileName('a<b>c:"d|e?*'), "a-b-c-d-e-");
    assert.equal(safeFileName("CON"), "pivot");
    // Windows reserves a device name before any extension: "aux.x" + ".csv" is AUX as well
    assert.equal(safeFileName("aux.x"), "pivot");
    assert.equal(safeFileName("Nul.tar"), "pivot");
    assert.equal(safeFileName("COM¹"), "pivot");
    assert.equal(safeFileName("console"), "console");
    // no character that turns the direction of text, before the checks of the name's start
    assert.equal(safeFileName("sales\u202Evsc.exe"), "salesvsc.exe");
    assert.equal(safeFileName("\u061c\u200e\u200f\u202a\u2066.x\u2069"), "x");
    assert.equal(safeFileName("N\u200eUL"), "pivot");
    assert.equal(safeFileName("N\u206a\u206b\u206c\u206d\u206e\u206fUL"), "pivot");
    assert.equal(safeFileName("com1-sales"), "com1-sales");
    assert.equal(safeFileName(""), "pivot");
    assert.equal(safeFileName(42), "pivot");
    assert.equal(safeFileName("x".repeat(300)).length, 120);
});

test("pivotkit-react's bidi controls are pivotkit-core's export set", () => {
    assert.equal(String(BIDI_CONTROLS), String(exportControls));
});

test("a file's name gets its format's extension once, in any case of the name (#1420)", () => {
    assert.equal(fileNameWith("sales", "csv"), "sales.csv");
    assert.equal(fileNameWith("sales.csv", "csv"), "sales.csv");
    assert.equal(fileNameWith("SALES.CSV", "csv"), "SALES.csv");
    // another format's extension is part of the name
    assert.equal(fileNameWith("sales.csv", "xlsx"), "sales.csv.xlsx");
    assert.equal(fileNameWith("csv", "csv"), "csv.csv");
});

test("an export name keeps whole characters at the cut, then trims the end (#1625)", () => {
    const prefix = "a".repeat(118);
    assert.equal(fileNameWith(safeFileName(prefix + "b😀more"), "csv"), prefix + "b.csv");
    assert.equal(safeFileName(prefix + "😀more"), prefix + "😀");
    assert.equal(safeFileName(prefix + ".😀more"), prefix);
    assert.equal(safeFileName(prefix + " 😀more"), prefix);
});

test("a data: URL becomes a Blob without fetch()", async () => {
    const png = dataUrlToBlob("data:image/png;base64,iVBORw0KGgo=");
    assert.equal(png.type, "image/png");
    assert.deepEqual([...new Uint8Array(await png.arrayBuffer())].slice(1, 4).map((c) => String.fromCharCode(c)).join(""), "PNG");
    assert.equal(await dataUrlToBlob("data:text/plain,a%20b").text(), "a b");
    assert.throws(() => dataUrlToBlob("https://example.com/x.png"), TypeError);
});

test("the chart image on the clipboard: a PNG item; false without the clipboard or when it is refused", async () => {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    const written = [];
    class Item {
        constructor(parts) {
            this.parts = parts;
        }
    }
    const clipboard = { write: async (items) => written.push(...items) };
    assert.equal(await copyImage(blob, { clipboard, ClipboardItem: Item }), true);
    assert.deepEqual(Object.keys(written[0].parts), ["image/png"]);
    assert.equal(await copyImage(blob, { clipboard: undefined, ClipboardItem: Item }), false);
    assert.equal(await copyImage(blob, { clipboard, ClipboardItem: undefined }), false);
    assert.equal(await copyImage(blob, { clipboard: { write: async () => { throw new Error("NotAllowedError"); } }, ClipboardItem: Item }), false);
});
