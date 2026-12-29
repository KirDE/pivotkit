// The docs' screenshots (docs/assets/screenshots): every picture is shown somewhere, comes as a light
// and a dark one, loads lazily on the site and has alt text. The fragment picks the one to show
// for the theme (#only-light, #only-dark, docs/AGENTS.md, "Pages and screenshots").
// On phones the start page shows a smaller WebP and links to the original for zoom.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { phonePreview } from "../scripts/docs-previews.js";
import { REPORT_SHOTS, SHOTS } from "../scripts/docs-shots.js";
import { sitePages } from "./markdown-files.js";

const root = new URL("../", import.meta.url);
const DIR = "docs/assets/screenshots";
const entries = readdirSync(new URL(`${DIR}/`, root), { withFileTypes: true });
const IMAGE = /\.(png|webp|jpe?g|gif|svg|avif)$/i;
const files = entries.filter((e) => e.isFile() && IMAGE.test(e.name)).map((e) => e.name);

test("the folder holds screenshots only, no subfolders and no other files", () => {
    // a file the other checks skip could be shown nowhere or lack its partner unseen
    assert.deepEqual(entries.filter((e) => !e.isFile() || !IMAGE.test(e.name)).map((e) => e.name), []);
});
/** Every Markdown image of the docs and the READMEs that shows a screenshot: [file, alt, fragment, attrs, page]. */
const shown = [...sitePages().map((p) => `docs/${p}`), "README.md", ...readdirSync(new URL("packages/", root)).map((p) => `packages/${p}/README.md`)]
    .filter((page) => existsSync(new URL(page, root)))
    .flatMap((page) => [...readFileSync(new URL(page, root), "utf8").matchAll(/!\[([^\]]*)\]\(([^)\s]*assets\/screenshots\/([^)#\s]+))(#[\w-]+)?\)(\{[^}\n]*\})?/g)].map((m) => ({ file: m[3], alt: m[1], fragment: m[4] ?? "", attrs: m[5] ?? "", page })));

test("every screenshot is shown on a page", () => {
    const used = new Set(shown.map((s) => s.file));
    // the README's hero is a <picture> with srcset, not a Markdown image
    const readme = readFileSync(new URL("README.md", root), "utf8");
    assert.deepEqual(files.filter((f) => !used.has(f) && !readme.includes(f)), []);
});

test("every screenshot comes as a light and a dark one", () => {
    const pairs = new Map();
    for (const f of files) {
        const m = /^(.+)-(light|dark)\.\w+$/i.exec(f);
        assert.ok(m, `${f}: named <name>-light or <name>-dark`);
        pairs.set(m[1], [...(pairs.get(m[1]) ?? []), m[2]]);
    }
    assert.deepEqual([...pairs].filter(([, themes]) => themes.length !== 2).map(([name]) => name), []);
});

test("a shown screenshot exists, has alt text and on the docs site the fragment of its theme", () => {
    const wrong = shown
        .filter((s) => !existsSync(new URL(`${DIR}/${s.file}`, root)) || s.alt.trim() === "" || (s.page.startsWith("docs/") && s.fragment !== `#only-${/-(light|dark)\.\w+$/.exec(s.file)?.[1]}`))
        .map((s) => `${s.page}: ${s.file}${s.fragment}`);
    assert.deepEqual(wrong, []);
});

test("the docs let the browser defer screenshots outside the viewport or in the other theme", () => {
    const eager = shown.filter((s) => s.page.startsWith("docs/") && !/[{\s]loading=(?:"lazy"|'lazy'|lazy)[}\s]/.test(s.attrs));
    assert.deepEqual(eager.map((s) => `${s.page}: ${s.file}`), []);
});

test("the start page offers smaller screenshots on phones and opens the original on zoom", async () => {
    const home = readFileSync(new URL("docs/index.md", root), "utf8");
    const pictures = [...home.matchAll(/<a href="assets\/screenshots\/([^"]+)">\s*<picture>([\s\S]*?)<\/picture>\s*<\/a>/g)];
    const previews = new URL("docs/assets/previews/", root);
    const originals = shown.filter((s) => s.page === "docs/index.md").map((s) => s.file);
    assert.ok(originals.length > 0);
    assert.deepEqual(pictures.map((m) => m[1]), originals);
    assert.deepEqual(readdirSync(previews).sort(), originals.map((file) => file.replace(/\.png$/, ".webp")).sort());
    for (const [, file, picture] of pictures) {
        const preview = file.replace(/\.png$/, ".webp");
        const source = picture.match(/<source\b[^>]*>/)?.[0];
        assert.ok(source?.includes(`srcset="assets/previews/${preview}"`), file);
        assert.match(source, /type="image\/webp"/);
        assert.match(source, /media="\(max-width: 720px\)"/);
        assert.ok(picture.includes(`](assets/screenshots/${file}#only-`), file);
        const small = readFileSync(new URL(preview, previews));
        const full = readFileSync(new URL(`${DIR}/${file}`, root));
        const { format, width, height } = await sharp(small).metadata();
        const original = await sharp(full).metadata();
        // The size in the page reserves the space even before the browser renders the preview.
        assert.ok(picture.includes(`width="${original.width}"`), file);
        assert.ok(picture.includes(`height="${original.height}"`), file);
        assert.equal(format, "webp");
        assert.equal(width, 720);
        assert.equal(height, Math.round(width * original.height / original.width));
        assert.ok(small.length < full.length, preview);
        assert.ok(small.equals(await phonePreview(full).toBuffer()), `${preview} is stale. Run node scripts/docs-previews.js`);
    }
});

// scripts/screenshot-changes.js plans each picture's shot by its name ("chart-tooltip-dark.png" is the
// shot "chart-tooltip"): a picture no shot takes would be planned and never taken. The pictures taken
// by hand are listed here, with the place that says how
const HAND_MADE = ["xlsx-result"]; // scripts/docs-screenshots.js, header
test("every screenshot is taken by a shot of docs-screenshots.js or is a listed picture taken by hand", () => {
    const script = readFileSync(new URL("scripts/docs-screenshots.js", root), "utf8");
    const shots = new Set();
    for (const { name } of [...SHOTS, ...REPORT_SHOTS]) {
        assert.match(name, /^[a-z0-9-]+$/);
        assert.ok(!shots.has(name), `duplicate shot: ${name}`);
        shots.add(name);
    }
    assert.ok(shots.size > 50, `only ${shots.size} shots found in SHOTS and REPORT_SHOTS`);
    for (const name of HAND_MADE) assert.match(script, new RegExp(`${name}-light\\.png`), `${name} is no longer described as taken by hand`);
    const names = files.map((f) => f.replace(/-(light|dark)\.\w+$/i, ""));
    assert.deepEqual([...new Set(names.filter((n) => !shots.has(n) && !HAND_MADE.includes(n)))], []);
});
