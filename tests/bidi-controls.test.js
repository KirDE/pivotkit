// No source file holds a raw bidirectional control character ("Trojan source", CVE-2021-42574): an
// editor or a review shows such a line in another order than the one that runs. A test that needs
// one writes it as a \u escape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { root, sourceFiles } from "./source-files.js";

/** The embeddings and overrides (U+202A to U+202E) and the isolates (U+2066 to U+2069). */
const BIDI_CONTROL = /[\u202a-\u202e\u2066-\u2069]/u;

/** "path:line" of each line of `files` with a raw bidi control. */
function bidiLines(files) {
    return files.flatMap((file) => readFileSync(file, "utf8").split("\n").flatMap((line, i) => (BIDI_CONTROL.test(line) ? [`${relative(root, file).replaceAll("\\", "/")}:${i + 1}`] : [])));
}

test("no source file holds a raw bidi control character", () => {
    const found = bidiLines(sourceFiles());
    assert.deepEqual(found, [], `write these as \\u escapes:\n${found.join("\n")}`);
});

test("the check finds every bidi control and leaves its escape alone", () => {
    for (const code of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
        assert.ok(BIDI_CONTROL.test(`"a${String.fromCodePoint(code)}b"`), code.toString(16));
    }
    assert.ok(!BIDI_CONTROL.test(String.raw`"a\u202eb"`));
    assert.ok(!BIDI_CONTROL.test("‏؜"), "the marks are not controls of this kind");
});
