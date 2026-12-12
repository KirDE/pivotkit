// Styles set from code in the packages that draw the report take colours, font weights, corner radii,
// font sizes and font families from the --pk-* tokens (docs/reference/theming.md), as pivotkit-react's
// stylesheet does (its test/tokens.test.js): a host that sets the tokens changes the chart, its
// tooltip, the table's probe and the HTML report too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

/**
 * What a line of code sets as a literal: a colour, a font weight, a corner radius (other than a shape),
 * a font size (an option's, a default parameter's, a code-built stylesheet's, a text width estimated
 * at a fixed size) or a font family.
 * @param {string} line
 */
function codeLiteral(line) {
    return (
        /fontWeight\s*[:=]\s*["'`]?(\d|bold|bolder|lighter)/.test(line) ||
        /font-weight:\s*\d/.test(line) ||
        /["'`][^"'`]*(#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\()/.test(line) ||
        /(borderRadius\s*[:=]|border-radius:)\s*[[("'`]*\s*(?!0\b|50%|999px)\d/.test(line) ||
        /fontSize\s*[:=]\s*["'`]?\d|fontSize\s*([:=][^,;]*)?(\?\?|\|\|)\s*\d/.test(line) ||
        /(font-size|\bfont):\s*\d/.test(line) ||
        /String\([^)]*\)\.length\s*\*\s*\d|\b\d+\s*\*\s*(0\.55|CHAR_WIDTH)\b/.test(line) ||
        /setProperty\(\s*["'`](border(-[a-z]+)*-radius|font-size|font-family|outline(-width|-offset)?)["'`]\s*,\s*["'`][\w"']/.test(line) ||
        /font-family:\s*(?!var\(|inherit|\$)[\w"']/.test(line)
    );
}

test("the code check finds colours, weights, radii, font sizes and font families written as literals", () => {
    const bad = [
        'extraCssText: "border-radius: 8px;"',
        "itemStyle: { borderRadius: 4 }",
        "itemStyle: { borderRadius: [4, 4, 0, 0] }",
        "textStyle: { fontSize: 16 }",
        'tip.style.fontSize = "12px"',
        "function columnLabelLayout(names, width, fontSize = 12) {",
        "body{margin:0;font:14px/1.45 ${font}}",
        ".pk-report h1{font-size:20px}",
        "body{font-size:10pt}",
        "const labelWidth = (text) => String(text).length * 7;",
        "const longest = names.length * 12 * 0.55;",
        "axisLabel: { fontSize: theme.textSize ?? 12 }",
        "const size = fontSize || 12;",
        'textStyle: { fontSize: "16px" }',
        'el.style.setProperty("border-radius", "8px")',
        'css: "font-family: Menlo, monospace"',
        "fontWeight: 600",
        'color: "#fff"'
    ];
    const good = [
        'marker.style.borderRadius = "50%"', "borderRadius: s.stack ? 0 : r", "fontSize: theme.titleSize", 'css: "font-family: var(--pk-font-mono)"', "border-radius:var(--pk-radius-card)",
        "function columnLabelLayout(names, width, fontSize = DEFAULT_THEME.textSize) {", ".pk-report h1{font-size:var(--pk-report-title-size)}", "body{font:var(--pk-font-size)/1.45 ${font}}",
        "const longest = names.length * fontSize * CHAR_WIDTH;", "const bits = bytes.length * 8;", "fontSize: theme.textSize ?? DEFAULT_THEME.textSize"
    ];
    assert.deepEqual(bad.filter((l) => !codeLiteral(l)), []);
    assert.deepEqual(good.filter(codeLiteral), []);
});

test("styles set from code take colours, weights, radii and sizes from tokens too (the chart, its tooltip, the table's probe, the HTML report)", () => {
    const found = [];
    // pivotkit-report's tokens.js is its token block, a kept copy of pivotkit-react's stylesheet's;
    // pivotkit-core has no tokens: its DEFAULT_THEME (defaults.js) is what a host without a stylesheet
    // gets, kept in step with the tokens by pivotkit-report's tokens.test.js, and its chartThemeFrom
    // reads the tokens
    const kept = new Set(["pivotkit-report/src/tokens.js", "pivotkit-core/src/defaults.js"]);
    for (const pkg of ["pivotkit-react", "pivotkit-element", "pivotkit-report", "pivotkit-core"]) {
        const dir = `packages/${pkg}/src/`;
        const url = new URL(`../${dir}`, import.meta.url);
        for (const name of readdirSync(url).filter((n) => /\.jsx?$/.test(n) && !kept.has(`${pkg}/src/${n}`))) {
            // without comments: they name issues (#136) and colours in words
            const code = readFileSync(new URL(name, url), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
            code.split("\n").forEach((line, i) => {
                if (codeLiteral(line)) {
                    found.push(`${dir}${name}:${i + 1}: ${line.trim()}`);
                }
            });
        }
    }
    assert.deepEqual(found, [], `use a --pk-* token (var(--pk-...) or theme.js) instead of:\n${found.join("\n")}`);
});
