// npm run coverage:report adds a second Node reporter to the ordinary workspace coverage run.
// Each package writes coverage/lcov.info in its own directory. The repository's coverage/summary.md
// groups the line and branch percentages by package, ready to read or append to a job summary.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMain } from "./is-main.js";
import { testRun } from "./test-run.js";

/** Node's spec reporter shows 100% when there are no branches. */
function percent(hit, found, where) {
    if (!/^\d+$/.test(hit) || !/^\d+$/.test(found) || Number(hit) > Number(found)) {
        throw new Error(`Invalid coverage counts for ${where}`);
    }
    return (Number(found) ? (Number(hit) / Number(found)) * 100 : 100).toFixed(2) + "%";
}

/** One table from the summary fields in Node's LCOV output. Reject missing or unfinished records. */
export function packageSummary(name, lcov) {
    const records = lcov.trim().split(/^end_of_record\r?$/m);
    if (records.pop() || !records.length) throw new Error(`Incomplete coverage for ${name}`);
    const rows = records.map((record) => {
        const fields = {};
        for (const [, key, value] of record.matchAll(/^(SF|LH|LF|BRH|BRF):(.+)$/gm)) {
            if (Object.hasOwn(fields, key)) throw new Error(`Repeated ${key} in coverage for ${name}`);
            fields[key] = value;
        }
        const { SF, LH, LF, BRH, BRF } = fields;
        if (!SF) throw new Error(`Missing coverage file name for ${name}`);
        const path = SF.replaceAll("\\", "/");
        const where = `${name}/${path}`;
        return `| ${path} | ${percent(LH, LF, where)} | ${percent(BRH, BRF, where)} |`;
    });
    return [`<details><summary>${name}</summary>`, "", "| File | Lines | Branches |", "| --- | ---: | ---: |", ...rows, "", "</details>", ""].join("\n");
}

function packages() {
    const manifest = (dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    return manifest(".").workspaces.flatMap((dir) => {
        const { name, scripts } = manifest(dir);
        return scripts?.coverage ? [{ name, dir: join(dir, "coverage") }] : [];
    });
}

if (isMain(import.meta.url)) {
    const targets = packages();
    const summary = "coverage/summary.md";
    // A previous run's output must not mask a missing report or survive a failed test run.
    rmSync(summary, { force: true });
    for (const { dir } of targets) {
        mkdirSync(dir, { recursive: true });
        rmSync(join(dir, "lcov.info"), { force: true });
    }
    // Passing the flags after the workspace's test file patterns makes Node treat them as test arguments.
    const options = "--test-reporter=spec --test-reporter-destination=stdout --test-reporter=lcov --test-reporter-destination=coverage/lcov.info";
    process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, options].filter(Boolean).join(" ");
    process.exitCode = await testRun(["npm", "run", "coverage"]);
    if (process.exitCode === 0) {
        const tables = targets.map(({ name, dir }) => packageSummary(name, readFileSync(join(dir, "lcov.info"), "utf8")));
        mkdirSync("coverage", { recursive: true });
        writeFileSync(summary, tables.join("\n"));
        console.log(`Coverage for ${tables.length} packages written to ${summary}`);
    }
}
