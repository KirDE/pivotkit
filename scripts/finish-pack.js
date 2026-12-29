// The last step of prepack for the packages that ship the whole generated types/ directory.
// tsc writes the declarations of the current sources and leaves those of deleted files behind.
import { copyFileSync, existsSync, lstatSync, readFileSync, readdirSync, realpathSync, unlinkSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.js";

/** Only generated declarations with no source left in the same place under src/. */
export function removeOldDeclarations(dir) {
    const types = join(dir, "types");
    const src = join(dir, "src");
    if (!lstatSync(types).isDirectory() || !lstatSync(src).isDirectory()) throw new Error("Expected src and types directories");
    for (const entry of readdirSync(types, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".d.ts")) continue;
        const path = join(entry.parentPath, entry.name);
        const base = join(src, relative(types, path).slice(0, -".d.ts".length));
        if (![".js", ".jsx", ".ts", ".tsx", ".d.ts"].some((suffix) => existsSync(base + suffix))) unlinkSync(path);
    }
}

if (isMain(import.meta.url)) {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const { workspaces } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const dir = realpathSync(".");
    if (!workspaces.includes(relative(realpathSync(root), dir).split(sep).join("/"))) throw new Error("Run prepack from a workspace");
    removeOldDeclarations(dir);
    copyFileSync(join(root, "LICENSE"), join(dir, "LICENSE"));
}
