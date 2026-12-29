import assert from "node:assert/strict";
import { posix, win32 } from "node:path";
import { test } from "node:test";
import { filePath } from "../bench/browser/file-path.js";

for (const path of [win32, posix]) {
    const platform = path === win32 ? "Windows" : "POSIX";

    test(`${platform}: the benchmark opens index.html at the root (#1785)`, () => {
        assert.equal(filePath("/", path.normalize), "index.html");
        assert.equal(filePath("/?view=1", path.normalize), "index.html");
    });

    test(`${platform}: the benchmark serves the built files by relative path`, () => {
        assert.equal(filePath("/page.js", path.normalize), "page.js");
        assert.equal(filePath("/chunks/part%201.js?v=3", path.normalize), path.join("chunks", "part 1.js"));
    });
}
