// After tsc (npm run types): tsc 7 drops the @deprecated tag of a @typedef from the declaration it
// writes (#703), so editors would not strike `ViewInput` through. This puts src/index.js's tag back
// above the alias in types/index.d.ts, and fails when either one is not found.
import { readFile, writeFile } from "node:fs/promises";

const here = new URL(".", import.meta.url);
const source = await readFile(new URL("src/index.js", here), "utf8");
const tag = /@typedef \{PivotView\} ViewInput\n \* (@deprecated [^]*?)\n \*\//.exec(source)?.[1].replace(/\n \*\s+/g, " ");
const file = new URL("types/index.d.ts", here);
const text = await readFile(file, "utf8");
const alias = "export type ViewInput = PivotView;";
if (!tag || !text.includes(alias)) {
    throw new Error(`types.js: ${tag ? `no "${alias}" in types/index.d.ts` : "no @deprecated tag of ViewInput in src/index.js"}`);
}
const doc = `/** ${tag} */\n`;
if (!text.includes(doc + alias)) {
    await writeFile(file, text.replace(alias, doc + alias));
}
