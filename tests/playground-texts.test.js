// The playground's own texts are kept by hand in English and German (examples/playground/src/texts.js):
// both languages have the same entries with the same placeholders, and the help's text names the
// help's button as the report labels it in that language.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LABELS } from "pivotkit-react/labels";
import { TEXTS } from "../examples/playground/src/texts.js";

/** Every entry of a text table as "path: placeholders", in order. */
function parts(table, at = "") {
    return Object.entries(table).flatMap(([key, value]) => (typeof value === "string" ? [`${at}${key}: ${[...value.matchAll(/\{\w+\}/g)].join(" ")}`] : parts(value, `${at}${key}.`)));
}

test("the playground's texts: the same entries and placeholders in English and German", () => {
    assert.deepEqual(Object.keys(TEXTS), ["en", "de"]);
    assert.deepEqual(parts(TEXTS.de), parts(TEXTS.en));
});

test("the playground's help text names the report's help button in each language", () => {
    for (const lang of Object.keys(TEXTS)) {
        assert.ok(TEXTS[lang].help.includes(LABELS[lang].helpButton), `${lang}: ${TEXTS[lang].help} names no "${LABELS[lang].helpButton}"`);
    }
});
