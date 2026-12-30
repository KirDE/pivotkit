// The bare imports of dist/, as a page without a bundler maps them in its import map: a name that is
// missing there leaves the page empty. docs/getting-started/react.md lists them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { build } from "esbuild";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { tempDir } from "../../../tests/temp-dir.js";
import { packEntries } from "../../../scripts/npm-pack.js";
import { buildOnce, options } from "../build.js";

/** The names in code font between the heading "Bundlers and import maps" and the next one, without files and prose. */
function documentedImports() {
    const page = readFileSync(new URL("../../../docs/getting-started/react.md", import.meta.url), "utf8");
    const section = page.split("## Bundlers and import maps\n")[1].split("\nAny bundler")[0];
    const names = [...section.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]);
    return new Set(names.filter((name) => /^(@[a-z-]+\/)?[a-z][a-z-]*(\/[a-z-]+)?$/.test(name) && !/^dist\//.test(name)));
}

test("the one-off build leaves only the current chunks for npm pack", async () => {
    const dir = tempDir("react");
    const chunks = join(dir, "dist", "chunks");
    mkdirSync(chunks, { recursive: true });
    writeFileSync(join(chunks, "chunk-OLD12345.js"), "export const previous = true;");
    writeFileSync(join(chunks, "notes.js"), "export const keep = true;");
    await buildOnce(dir);
    const names = readdirSync(chunks);
    assert.ok(!names.includes("chunk-OLD12345.js"));
    assert.ok(names.includes("notes.js"));
    const entry = readFileSync(join(dir, "dist", "menu-texts-de.js"), "utf8");
    const imports = [...entry.matchAll(/"\.\/chunks\/([^"]+)"/g)];
    assert.ok(imports.length > 0);
    for (const [, name] of imports) assert.ok(names.includes(name), name);
});

test("npm pack includes exactly the current build under dist even in a reused directory", async () => {
    const dir = tempDir("react-pack");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: pkg.name, version: pkg.version, files: pkg.files }));
    await buildOnce(dir);
    const pack = () => {
        const out = execSync("npm pack --dry-run --ignore-scripts --json", { cwd: dir, encoding: "utf8" });
        return packEntries(out)[0].files.map(({ path }) => path).filter((path) => path.startsWith("dist/")).sort();
    };
    const clean = readdirSync(join(dir, "dist"), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && file.name !== ".npmignore")
        .map((file) => relative(dir, join(file.parentPath, file.name)).split(sep).join("/")).sort();
    assert.deepEqual(pack(), clean);
    mkdirSync(join(dir, "dist", "old"));
    for (const file of ["retired.js", "old.css", "chunks/notes.js", "chunks/old.map", "old/retired.js"]) {
        writeFileSync(join(dir, "dist", file), file);
    }
    await buildOnce(dir);
    assert.deepEqual(pack(), clean);
    assert.equal(readFileSync(join(dir, "dist", "chunks", "notes.js"), "utf8"), "chunks/notes.js");
});

test("every bare import of a file in dist/ is in the documented list, and the list names no other", async () => {
    // from a build of its own: dist/ may still hold chunks of an earlier one
    const { metafile } = await build({ ...options, write: false, metafile: true, logLevel: "silent" });
    const files = Object.entries(metafile.outputs).filter(([file]) => file.endsWith(".js"));
    assert.ok(files.length > 10, "the build writes its files");
    const names = files.flatMap(([, { imports }]) => imports.filter((i) => i.external && !i.path.startsWith(".")).map((i) => i.path));
    assert.deepEqual([...new Set(names)].sort(), [...documentedImports()].sort());
});
