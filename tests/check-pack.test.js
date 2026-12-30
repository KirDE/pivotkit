// scripts/check-pack.js (npm run pack:check): which workspaces it checks, and every file path an
// exports map names, also under nested conditions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp-dir.js";
import { exportPaths, workspacesToCheck } from "../scripts/check-pack.js";

test("pack:check uses the npm that started it, even with spaces in its path (#1864)", () => {
    const cwd = tempDir("check-pack");
    const npm = join(cwd, "npm cli.cjs");
    const pkg = { name: "pivotkit-core", version: "1.2.3", filename: "core.tgz", files: [] };
    const args = ["pack", "--dry-run", "--json", "--workspace", pkg.name];
    writeFileSync(npm, `require("node:assert/strict").deepEqual(process.argv.slice(2), ${JSON.stringify(args)});
        console.log(JSON.stringify([${JSON.stringify(pkg)}], null, 2));`);
    const script = fileURLToPath(new URL("../scripts/check-pack.js", import.meta.url));
    const result = spawnSync(process.execPath, [script, pkg.name], { cwd, env: { ...process.env, npm_execpath: npm }, encoding: "utf8" });
    // The empty package must reach the check and fail for its missing files.
    assert.equal(result.status, 1);
    assert.match(result.stderr, /pivotkit-core: missing: LICENSE/);
});

test("check-pack checks the workspaces named, or every one of the root package.json", () => {
    assert.deepEqual(workspacesToCheck(["pivotkit-core"]), ["pivotkit-core"]);
    assert.ok(workspacesToCheck([]).includes("pivotkit-mcp"));
});

test("exportPaths finds every path of an exports map, under nested conditions too", () => {
    assert.deepEqual(exportPaths("./dist/index.js"), ["./dist/index.js"]);
    const exports = {
        ".": { types: "./types/index.d.ts", default: "./src/index.js" },
        "./styles.css": "./dist/styles.css",
        "./nested": { import: { types: "./types/nested.d.ts", default: "./src/nested.js" }, require: null }
    };
    assert.deepEqual(exportPaths(exports), ["./types/index.d.ts", "./src/index.js", "./dist/styles.css", "./types/nested.d.ts", "./src/nested.js"]);
    assert.deepEqual(exportPaths(undefined), []);
});
