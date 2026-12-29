// The packages whose files include all of types/ can carry declarations from a previous build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { removeOldDeclarations } from "../scripts/finish-pack.js";
import { tempDir } from "./temp-dir.js";

test("prepack drops declarations of removed modules, keeping the matching sources' own paths", () => {
    const dir = tempDir("pack");
    const write = (file) => {
        const path = join(dir, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file);
    };
    for (const source of ["src/index.js", "src/chart/item.jsx", "src/chart/name.de.js", "src/custom.d.ts"]) write(source);
    const keep = ["chart/item.d.ts", "chart/name.de.d.ts", "custom.d.ts", "index.d.ts", "notes.txt"];
    for (const file of [...keep, "item.d.ts", "chart/index.d.ts", "old/entry.d.ts"]) write("types/" + file);
    removeOldDeclarations(dir);
    const types = join(dir, "types");
    const files = readdirSync(types, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
    assert.deepEqual(files.map((f) => relative(types, join(f.parentPath, f.name)).split(sep).join("/")).sort(), keep);
    for (const file of keep) assert.equal(readFileSync(join(types, file), "utf8"), "types/" + file);
});
