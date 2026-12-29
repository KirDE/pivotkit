// The Excel reader in the web component's file picker. Generate only synthetic data. Build
// pivotkit-element and pivotkit-xlsx first. Each size makes a pair of files, one browser at a time.
//   node bench/browser/xlsx.js 2 chromium             # quick check
//   node bench/browser/xlsx.js 50,100,200,300         # all three engines, in order
import { freemem } from "node:os";
import { statfsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "@playwright/test";
import { LIMITS } from "pivotkit-core";
import { tempDir } from "../../tests/temp-dir.js";
import { workbook } from "../../packages/pivotkit-xlsx/test/import-workbook.js";
import { memoryReserve, watchBrowser } from "./browser-rss.js";

const engines = { chromium, firefox, webkit };
const dir = tempDir("xlsx-preview");
const GiB = 1024 ** 3;
const sizes = (process.argv[2] ?? "2").split(",").map(Number);
const names = (process.argv[3] ?? "chromium,firefox,webkit").split(",");
if (sizes.some((n) => !Number.isInteger(n) || n < 1 || n > 300) || names.some((n) => !Object.hasOwn(engines, n))) {
    throw new Error("Expected comma-separated sizes (1 to 300 MB) and browser names");
}

// Keep extra headroom for the full series. The small smoke run needs only one browser and a few MB of files.
const large = sizes.some((n) => n >= 50);
const { start, keep } = memoryReserve(large, process.env.PIVOTKIT_BENCH_FREE_MIB);

function check() {
    if (freemem() < keep) throw new Error("Available memory fell below the benchmark reserve");
}

function room() {
    const disk = statfsSync(dir);
    const space = (large ? 3 : 1) * GiB;
    if (disk.bavail * disk.bsize < space) throw new Error("Not enough free disk space for the next run");
    if (freemem() < start) {
        throw new Error(`The next run needs ${start / 1024 ** 2} MiB free. Check memory pressure before changing PIVOTKIT_BENCH_FREE_MIB.`);
    }
}

async function setup(page, bytes) {
    await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== "http://bench.test") return route.abort();
        if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Excel preview</title><body></body>" });
        const path = /^\/(element|xlsx)\/((?:chunks\/)?[\w-]+\.js)$/.exec(url.pathname);
        if (!path) return route.abort();
        return route.fulfill({ contentType: "text/javascript", path: fileURLToPath(new URL(`../../packages/pivotkit-${path[1]}/dist/${path[2]}`, import.meta.url)) });
    });
    await page.goto("http://bench.test/");
    await page.evaluate(async (fileBytes) => {
        await import("/element/index.js");
        const { document } = globalThis;
        const report = document.createElement("pivot-report");
        report.allowImport = true;
        report.plugins = [(await import("/xlsx/index.js")).default];
        report.data = [{ Sample: 1 }];
        report.locale = "en-US";
        // Only this synthetic file may exceed the file limit. Keep every other guard.
        if (fileBytes) report.limits = { fileBytes };
        document.body.append(report);
    }, bytes > LIMITS.fileBytes ? bytes : null);
    await page.getByTestId("data").click();
    const input = page.getByTestId("file-input");
    await input.evaluate((el) => {
        const root = el.getRootNode();
        const { MutationObserver, requestAnimationFrame } = globalThis;
        el.addEventListener("change", () => {
            const start = performance.now();
            const before = performance.memory?.usedJSHeapSize ?? null;
            let peak = before;
            const sample = () => {
                if (before !== null) peak = Math.max(peak, performance.memory.usedJSHeapSize);
            };
            const timer = setInterval(sample, 25);
            // End at the first paint of the preview or refusal, independent of Playwright polling.
            globalThis.previewResult = new Promise((done) => {
                const observer = new MutationObserver(() => {
                    if (!root.querySelector('[data-testid="import-preview"], .pk-toast.pk-error')) return;
                    observer.disconnect();
                    requestAnimationFrame(() => requestAnimationFrame(() => {
                        clearInterval(timer);
                        sample();
                        done({ ms: Math.round(performance.now() - start), heapBefore: before, heapPeak: peak });
                    }));
                });
                observer.observe(root, { subtree: true, childList: true });
            });
        }, { capture: true, once: true });
    });
    return input;
}

async function measure(name, file, spec) {
    room();
    const server = await engines[name].launchServer({ headless: true, args: name === "chromium" ? ["--enable-precise-memory-info"] : [] });
    let stop;
    let low = false;
    let minFree = freemem();
    const guard = setInterval(() => {
        minFree = Math.min(minFree, freemem());
        if (!low && minFree < keep) {
            low = true;
            void server.kill();
        }
    }, 100);
    try {
        const browser = await engines[name].connect(server.wsEndpoint());
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const input = await setup(page, spec.bytes);
        stop = await watchBrowser(server.process().pid);
        await input.setInputFiles(file, { timeout: 180_000 });
        const preview = page.getByTestId("import-preview");
        // A refusal of the file itself closes the dialog and leaves a note on the report.
        const refused = page.locator(".pk-toast.pk-error");
        await preview.or(refused).waitFor({ timeout: 180_000 });
        const read = await page.evaluate(() => globalThis.previewResult);
        const finalSample = stop();
        stop = null;
        const rss = await finalSample;
        const error = await refused.count() ? await refused.innerText() : null;
        if (!error) {
            const meta = await page.getByTestId("import-meta").innerText();
            if (!meta.startsWith(spec.rows.toLocaleString("en-US") + " rows") || await preview.locator("thead th").count() !== 20 || !await preview.locator("tbody tr").count()) {
                throw new Error("Unexpected preview: " + meta);
            }
        }
        return { browser: name, version: browser.version(), ...read, rss, minFree, error };
    } catch (error) {
        if (low) throw new Error("Available memory fell below the benchmark reserve", { cause: error });
        throw error;
    } finally {
        clearInterval(guard);
        // If the page closed early there may be no final sample. Keep the original error.
        if (stop) await stop().catch(() => {});
        await server.close();
    }
}

for (const targetMB of sizes) {
    let rows;
    for (const formatted of [true, false]) {
        const file = join(dir, formatted ? "formatted.xlsx" : "plain.xlsx");
        room();
        const spec = workbook(file, { ...(formatted ? { targetMB } : { rows }), check });
        rows = spec.rows;
        for (const name of names) {
            const result = await measure(name, file, spec);
            console.log(JSON.stringify({ targetMB, formatted, ...spec, ...result }));
        }
        unlinkSync(file);
    }
}
