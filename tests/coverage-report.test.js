// The per-file report uses the counts Node writes, including the zero-branch case (#915).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageSummary } from "../scripts/coverage-report.js";
import { tempDir } from "./temp-dir.js";

const one = "TN:\nSF:src/data.js\nBRF:3\nBRH:2\nDA:1,5\nLH:7\nLF:8\nend_of_record\n";
const two = "SF:src\\chart\\layout.js\r\nBRF:0\r\nBRH:0\r\nLH:0\r\nLF:6\r\nend_of_record\r\n";

test("the summary keeps each file's line and branch counts separate, with either path separator and line ending", () => {
    assert.equal(packageSummary("sample", one + two), `<details><summary>sample</summary>

| File | Lines | Branches |
| --- | ---: | ---: |
| src/data.js | 87.50% | 66.67% |
| src/chart/layout.js | 0.00% | 100.00% |

</details>
`);
});

test("incomplete reports and missing or impossible counts fail with the package named", () => {
    const invalid = [
        "", one + "SF:next.js", one.replace("end_of_record", "") + two,
        one.replace("SF:src/data.js", ""), one.replace("BRH:2", ""),
        one.replace("LH:7", "LH:9"), one.replace("LF:8", "LF:x")
    ];
    for (const lcov of invalid) {
        assert.throws(() => packageSummary("sample", lcov), /sample/);
    }
});

test("a failed coverage run returns its exit code and leaves no previous report to read", () => {
    const cwd = tempDir("coverage");
    const npm = join(cwd, "npm.cjs");
    writeFileSync(npm, 'process.exit(process.argv.slice(2).join(" ") === "run coverage" ? 7 : 8);');
    mkdirSync(join(cwd, "sample", "coverage"), { recursive: true });
    mkdirSync(join(cwd, "coverage"));
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ workspaces: ["sample"] }));
    writeFileSync(join(cwd, "sample", "package.json"), JSON.stringify({ name: "sample", scripts: { coverage: "node --test" } }));
    const paths = [join(cwd, "coverage", "summary.md"), join(cwd, "sample", "coverage", "lcov.info")];
    for (const path of paths) writeFileSync(path, "old");
    const script = fileURLToPath(new URL("../scripts/coverage-report.js", import.meta.url));
    const result = spawnSync(process.execPath, [script], { cwd, env: { ...process.env, npm_execpath: npm }, encoding: "utf8" });
    assert.equal(result.status, 7, result.stderr);
    for (const path of paths) assert.equal(existsSync(path), false, path);
});
