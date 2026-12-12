// The declaration of a deprecated type carries its tag, so editors strike it through: types.js puts
// back what TypeScript 7 leaves out (#703). Reads the declarations `npm run types` writes; CI writes
// them before the tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const declarations = new URL("../types/index.d.ts", import.meta.url);

test("ViewInput's declaration carries its @deprecated tag (PK-DEP-0001, #703)", (t) => {
    if (!existsSync(declarations)) {
        t.skip("no types/index.d.ts: npm run types writes it");
        return;
    }
    assert.match(readFileSync(declarations, "utf8"), /\/\*\* @deprecated PK-DEP-0001: [^\n]*\*\/\nexport type ViewInput = PivotView;/);
});
