// The packages whose files include all of types/ can carry declarations from a previous build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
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

for (const name of ["types", "src"]) {
    test(`prepack refuses a linked ${name} directory`, () => {
        const dir = tempDir("pack");
        mkdirSync(join(dir, name === "types" ? "src" : "types"));
        symlinkSync(tempDir("linked"), join(dir, name), "junction");
        assert.throws(() => removeOldDeclarations(dir), /Expected src and types directories/);
    });
}

test("prepack leaves a linked directory inside types alone", () => {
    const dir = tempDir("pack");
    const other = tempDir("linked");
    mkdirSync(join(dir, "src"));
    const nested = join(dir, "types", "charts");
    mkdirSync(nested, { recursive: true });
    symlinkSync(other, join(nested, "shared"), "junction");
    writeFileSync(join(other, "keep.d.ts"), "other package");
    writeFileSync(join(nested, "old.d.ts"), "obsolete");
    removeOldDeclarations(dir);
    assert.deepEqual(readdirSync(nested), ["shared"]);
    assert.equal(readFileSync(join(other, "keep.d.ts"), "utf8"), "other package");
});
