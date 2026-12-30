// pivotkit-react as hosts load it: its own dist file with React from the page (import map), the
// React version of the CI job, a host that renders again all the time, and a shadow root.
import { TEXTS, chipMenu, chips, drag, expect, openZones, test, textOf, toolbar, DE as de } from "./fixtures.js";
import { mountReport } from "./chart/report.js";
import { fill } from "../../packages/pivotkit-react/src/labels.js";
import { HISTORY_LIMIT } from "../../packages/pivotkit-react/src/view-history.js";

const undoneRemoval = (field) => textOf("toastUndone", { step: fill(TEXTS.steps.removed, { field }) });

const wanted = process.env.PIVOTKIT_REACT === "19" ? /^19\./ : /^18\./;

test("the playground runs on the React of this job", async ({ page }) => {
    await page.goto("?data=sales");
    await expect(page.locator(".pk-root")).toBeVisible();
    expect(await page.evaluate(() => window.__pivotkitReact)).toMatch(wanted);
});

test.describe("a host with props outside JSON (#848)", () => {
    test.use({ ignoreConsole: [/^pivotkit: (labels|fieldDefaults|limits|importLimits) is not JSON$/] });

    test("the report stays visible and names each unreadable prop once, without the value", async ({ page }) => {
        const warnings = [];
        page.on("console", (m) => {
            if (m.type() === "warning" && m.text().startsWith("pivotkit:")) warnings.push(m.text());
        });
        await page.goto("pages/host.html");
        await page.evaluate(async () => {
            const React = await import("react");
            const { createRoot } = await import("react-dom/client");
            const { PivotReport } = await import("pivotkit-react");
            const el = document.createElement("section");
            el.id = "host-props";
            document.body.prepend(el);
            const root = createRoot(el);
            const cycle = {};
            cycle.self = cycle;
            const data = [{ Region: "North", Units: 12 }];
            const view = { rows: ["Region"], values: [{ field: "Units", agg: "sum" }] };
            const bad = { labels: { report: 1n }, fieldDefaults: { Region: { label: cycle } }, limits: { rows: 1n }, importLimits: { rows: cycle } };
            window.showHost = (loading) => root.render(React.createElement(PivotReport, { data, view, loading, ...bad }));
            window.showHost(true);
        });
        await expect.poll(() => warnings).toEqual(["pivotkit: labels is not JSON"]);
        await page.evaluate(() => window.showHost(false));
        const table = page.locator("#host-props").getByTestId("pivot-table");
        await expect(table).toContainText("12");
        const expected = ["fieldDefaults", "importLimits", "labels", "limits"].map((name) => `pivotkit: ${name} is not JSON`);
        await expect.poll(() => [...warnings].sort()).toEqual(expected);
        await page.evaluate(() => window.showHost(true));
        await expect(table).toHaveCount(0);
        await page.evaluate(() => window.showHost(false));
        await expect(table).toContainText("12");
        expect([...warnings].sort()).toEqual(expected);
    });
});

test.describe("a host page that provides React", () => {
    test("pivotkit-react loads as its own file on the page's React, and every package comes from the import map", async ({ page }) => {
        const loaded = [];
        page.on("request", (r) => loaded.push(new URL(r.url()).pathname));
        await page.goto("pages/host.html");
        await expect(page.locator(".pk-root")).toBeVisible();
        expect(await page.evaluate(() => window.__pivotkitReact)).toMatch(wanted);
        for (const file of ["pivotkit-react.js", "vendor/react.js", "vendor/react-dom-client.js", "vendor/pivotkit-core.js"]) {
            expect(loaded.some((p) => p.endsWith(`/pages/${file}`)), file).toBe(true);
        }
        // drag and drop's library: on the pointer over a field, not before
        const dnd = () => loaded.some((p) => p.endsWith("/pages/vendor/dnd-kit-dom.js"));
        // not with the first render, also a moment later
        await page.waitForTimeout(300);
        expect(dnd(), "vendor/dnd-kit-dom.js before a sign of a drag").toBe(false);
        await page.locator('.pk-field[data-field="Channel"]').hover();
        await expect.poll(dnd, "vendor/dnd-kit-dom.js").toBe(true);
        await page.getByTestId("show-chart").click();
        await expect(page.locator('[data-testid="pivot-chart"] canvas')).toBeVisible();
    });

    test("a press on a field before drag and drop's library is there carries on as a drag once it is", async ({ page }) => {
        let release = () => undefined;
        const held = new Promise((done) => (release = done));
        let asked = false;
        await page.route("**/pages/vendor/dnd-kit-dom.js", async (route) => {
            asked = true;
            await held;
            await route.continue();
        });
        await page.goto("pages/host.html");
        await expect(page.locator(".pk-root")).toBeVisible();
        const field = await page.locator('.pk-field[data-field="Channel"]').boundingBox();
        const from = { x: field.x + Math.min(40, field.width / 2), y: field.y + field.height / 2 };
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await expect.poll(() => asked).toBe(true);
        // the file arrives while the button is down
        release();
        await expect.poll(() => page.evaluate(() => performance.getEntriesByType("resource").some((e) => e.name.endsWith("/vendor/dnd-kit-dom.js")))).toBe(true);
        const rows = await page.locator('[data-zone="rows"]').boundingBox();
        const to = { x: rows.x + rows.width - 8, y: rows.y + rows.height / 2 };
        await expect(async () => {
            await page.mouse.move(from.x + 12, from.y + 12, { steps: 4 });
            await expect(page.locator(".pk-overlay")).toHaveCount(1, { timeout: 500 });
        }).toPass();
        await page.mouse.move(to.x, to.y, { steps: 16 });
        await expect(page.locator('[data-zone="rows"]')).toHaveClass(/\bpk-over\b/);
        await page.mouse.up();
        await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country", "Channel"]);
    });

    test("touch: a long press on a field before drag and drop's library is there drags it once it is", async ({ page, browserName }) => {
        // touch events through the DevTools protocol, which only Chromium has here
        test.skip(browserName !== "chromium", "touch sequence through CDP");
        let release = () => undefined;
        const held = new Promise((done) => (release = done));
        let asked = false;
        await page.route("**/pages/vendor/dnd-kit-dom.js", async (route) => {
            asked = true;
            await held;
            await route.continue();
        });
        await page.goto("pages/host.html");
        await expect(page.locator(".pk-root")).toBeVisible();
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
        const field = await page.locator('.pk-field[data-field="Channel"]').boundingBox();
        const from = { x: field.x + Math.min(40, field.width / 2), y: field.y + field.height / 2 };
        const filters = await page.locator('[data-zone="filters"]').boundingBox();
        const to = { x: filters.x + filters.width / 2, y: filters.y + filters.height / 2 };
        await touch("touchStart", from);
        await expect.poll(() => asked).toBe(true);
        release();
        await expect.poll(() => page.evaluate(() => performance.getEntriesByType("resource").some((e) => e.name.endsWith("/vendor/dnd-kit-dom.js")))).toBe(true);
        // the finger rests past the touch sensor's delay, counted from when the library took the press
        await page.waitForTimeout(400);
        for (let i = 1; i <= 12; i++) {
            await touch("touchMove", { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 });
        }
        await expect(page.locator('[data-zone="filters"]')).toHaveClass(/\bpk-over\b/);
        await touch("touchEnd");
        await expect.poll(() => chips(page, "filters")).toEqual(["Channel"]);
    });

    test("after a drag and a remount, the first Space on a field's grip lifts the field", async ({ page }) => {
        await page.goto("pages/host.html?remount");
        const status = page.locator('[data-testid="drag-status"]');
        const grip = page.locator('.pk-field[data-field="Channel"] .pk-handle');
        await grip.focus();
        await page.keyboard.press("Space");
        await expect(status).toHaveText(textOf("dragOverNone", { field: "Channel" }));
        // a lost Space depended on when React ran the new report's effects: several remounts catch it
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press("Escape");
            await expect(status).toHaveText(textOf("dragCancel", { field: "Channel" }));
            // the host mounts the report again; drag and drop's library is loaded already
            const old = await page.locator(".pk-root").elementHandle();
            await page.getByTestId("host-remount").click();
            await expect.poll(() => old.evaluate((n) => n.isConnected)).toBe(false);
            // the focus brings the library to the new report, and the Space right after it starts the drag
            await grip.focus();
            await page.keyboard.press("Space");
            await expect(status, `remount ${i + 1}`).toHaveText(textOf("dragOverNone", { field: "Channel" }), { timeout: 2000 });
        }
    });

    test.describe("without drag and drop's library", () => {
        // one pattern: two would read as a value and its options
        // Chromium and WebKit name the blocked file "Failed to load resource", Firefox "Loading failed for the module"
        test.use({ ignoreConsole: [/^(pivotkit: drag and drop did not load, fields move through their menus only: |Failed to load resource: |\[JavaScript Warning: "Loading failed for the module with source “[^”]+\/(vendor\/dnd-kit-dom|chunks\/dnd-run-[^/”]+)\.js”\.")/] });
        const chunk = /\/chunks\/dnd-run-[^/]+\.js$/;
        const loadWarning = (message) => message.text().startsWith("pivotkit: drag and drop did not load");

        test("leaving while drag and drop loads gives no warning from the old report (#1760)", async ({ page }) => {
            // The browser can report its own cancelled request. PivotKit should warn only for a real failure.
            const warnings = [];
            page.on("console", (message) => {
                if (loadWarning(message)) warnings.push(message.text());
            });
            let release = () => undefined;
            const held = new Promise((done) => (release = done));
            await page.route(chunk, async (route) => {
                await held;
                await route.continue();
            }, { times: 1 });
            await page.goto("pages/host.html");
            try {
                const asked = page.waitForRequest(chunk);
                await page.locator('.pk-field[data-field="Channel"]').hover();
                await asked;
                await page.goto("pages/host.html");
            } finally {
                release();
            }
            await expect(page.getByTestId("chip-menu-Region")).toBeVisible();
            expect(warnings).toEqual([]);
        });

        test("leaving can also start the load when a field moves under the pointer (#1760)", async ({ page }) => {
            const warnings = [];
            page.on("console", (message) => {
                if (loadWarning(message)) warnings.push(message.text());
            });
            await page.goto("pages/host.html");
            // A resize can deliver pointerover after beforeunload, before the old page is hidden.
            await page.locator('.pk-field[data-field="Channel"]').evaluate((field) => {
                window.addEventListener("beforeunload", () => field.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })), { once: true });
            });
            await page.goto("pages/host.html");
            await expect(page.getByTestId("chip-menu-Region")).toBeVisible();
            expect(warnings).toEqual([]);
        });

        // Chromium may discard the old document before the import rejects. A 204 runs a trusted
        // beforeunload but keeps that document alive so we can observe the warning either way.
        for (const late of [false, true]) {
            test(`a cancelled drag import ${late ? "started during" : "pending at"} beforeunload stays quiet through the next paint (#1760)`, async ({ page }) => {
                const warnings = [];
                page.on("console", (message) => {
                    if (loadWarning(message)) warnings.push(message.text());
                });
                await page.route("**/leaving", (route) => route.fulfill({ status: 204 }));
                await page.route(chunk, (route) => route.fulfill({
                    contentType: "text/javascript",
                    body: `await new Promise((_, reject) => {
                        window.cancelDrag = () => reject(new Error("cancelled import"));
                        window.dragUrl = import.meta.url;
                    });`
                }));
                await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
                await page.goto("pages/host.html");
                const field = page.locator('.pk-field[data-field="Channel"]');
                if (!late) {
                    await field.hover();
                    await page.waitForFunction(() => Boolean(window.cancelDrag));
                }
                await field.evaluate((el, late) => {
                    window.addEventListener("beforeunload", (event) => {
                        window.leaving = late || event.isTrusted;
                        if (late) el.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
                    }, { once: true });
                    if (late) window.dispatchEvent(new Event("beforeunload"));
                    else location.assign("leaving");
                }, late);
                await page.waitForFunction(() => window.leaving && Boolean(window.cancelDrag));
                await page.clock.pauseAt(new Date("2026-01-01T11:00:00Z"));
                // The second import shares the pending module. Wait for its rejection, then send
                // pagehide before the next animation frame, as WebKit does for a late load.
                const failure = await page.evaluate(() => {
                    const failed = import(window.dragUrl).catch((error) => error.message);
                    window.cancelDrag();
                    return failed;
                });
                expect(failure).toBe("cancelled import");
                if (late) await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
                await page.clock.runFor(50);
                expect(warnings).toEqual([]);
            });
        }

        test("a real load failure still warns when the reader stays on the page (#1760)", async ({ page }) => {
            await page.goto("pages/host.html");
            // A real click lets the host ask before leaving.
            await page.getByTestId("show-table").click();
            let held;
            const requested = new Promise((resolve) => {
                held = resolve;
            });
            await page.route(chunk, (route) => held(route), { times: 1 });
            await page.locator('.pk-field[data-field="Channel"]').hover();
            const file = await requested;
            const leaving = page.waitForEvent("dialog").then(async (question) => {
                await question.dismiss();
                return question.type();
            });
            await page.evaluate(() => {
                window.addEventListener("beforeunload", (event) => {
                    event.preventDefault();
                    event.returnValue = "Stay?";
                }, { once: true });
                location.reload();
            });
            expect(await leaving).toBe("beforeunload");
            const failed = page.waitForEvent("console", loadWarning);
            await file.abort();
            await failed;
            await expect(page.getByTestId("chip-menu-Region")).toBeVisible();
        });

        test("when its file did not load, a press or focus tries again after a pause, not every pointer move, and dragging works", async ({ page }) => {
            // the chunk itself: a failed static import inside it stays failed in WebKit until a reload
            let asks = 0;
            await page.route(chunk, (route) => (++asks === 1 ? route.abort() : route.continue()));
            await page.goto("pages/host.html");
            await expect(page.locator(".pk-root")).toBeVisible();
            const failed = page.waitForEvent("console", loadWarning);
            await page.locator('.pk-field[data-field="Channel"]').hover();
            await failed;
            const grip = page.locator('.pk-field[data-field="Product"] .pk-handle');
            // pointers passing over fields, a press and the focus right after the failure ask for nothing
            for (const field of ["Product", "Channel", "Product"]) {
                await page.locator(`.pk-field[data-field="${field}"]`).hover();
            }
            await grip.focus();
            await page.locator('.pk-field[data-field="Channel"] .pk-handle').focus();
            expect(asks).toBe(1);
            // the pause after a first failure is 2 s (useDragLibrary in dnd.jsx)
            await page.waitForTimeout(2100);
            await page.locator('.pk-field[data-field="Channel"]').hover();
            expect(asks).toBe(1);
            await grip.focus();
            await expect.poll(() => asks).toBe(2);
            await drag(page, page.locator('.pk-field[data-field="Channel"]'), page.locator('[data-zone="filters"]'));
            await expect.poll(() => chips(page, "filters")).toEqual(["Channel"]);
        });

        test("fields move by click, menu, keyboard and x when its file cannot load", async ({ page }) => {
            let asked = false;
            await page.route("**/pages/vendor/dnd-kit-dom.js", (route) => {
                asked = true;
                return route.abort();
            });
            await page.goto("pages/host.html");
            await expect(page.locator(".pk-root")).toBeVisible();
            await page.locator('.pk-field[data-field="Channel"]').hover();
            await expect.poll(() => asked).toBe(true);
            // a click on a field in the list
            await page.locator('.pk-field[data-field="Channel"] .pk-field-name').click();
            await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country", "Channel"]);
            // the chip's menu: Move to
            await chipMenu(page, "Region", "move");
            await page.getByTestId("move-cols").click();
            await expect.poll(() => chips(page, "cols")).toEqual(["Category", "Region"]);
            // the same by keyboard, from the chip's menu button
            await page.getByTestId("chip-menu-Country").focus();
            await page.keyboard.press("Enter");
            await expect(page.locator(".pk-chip-menu .pk-levels")).toBeVisible();
            await page.locator(".pk-chip-menu").getByRole("menuitem", { name: TEXTS.moveToTitle }).focus();
            await page.keyboard.press("Enter");
            await page.getByTestId("move-filters").focus();
            await page.keyboard.press("Enter");
            await expect.poll(() => chips(page, "filters")).toEqual(["Country"]);
            // the grip's Space starts nothing, and x removes
            await page.locator('[data-zone="rows"] .pk-chip[data-chip="Channel"] .pk-handle').focus();
            await page.keyboard.press("Space");
            await expect(page.locator('[data-testid="drag-status"]')).toHaveText("");
            await page.getByRole("button", { name: textOf("removeField", { field: "Channel" }) }).click();
            await expect.poll(() => chips(page, "rows")).toEqual([]);
        });
    });

    test("controlled and rendered again every 200 ms: undo keeps its steps, the rows are encoded once", async ({ page }) => {
        await page.goto("pages/host.html");
        await expect(page.locator(".pk-root")).toBeVisible();
        await page.getByRole("button", { name: textOf("removeField", { field: "Country" }) }).click();
        await page.getByRole("button", { name: textOf("removeField", { field: "Category" }) }).click();
        await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
        // several renders of the host with a new array each time
        const before = Number(await page.getByTestId("host-renders").textContent());
        await expect.poll(async () => Number(await page.getByTestId("host-renders").textContent())).toBeGreaterThan(before + 4);
        await page.locator(".pk-status").click();
        await page.keyboard.press("ControlOrMeta+z");
        await expect.poll(() => chips(page, "cols")).toEqual(["Category"]);
        await page.keyboard.press("ControlOrMeta+z");
        await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country"]);
        await expect(page.locator(".pk-toasts")).toContainText(undoneRemoval("Country"));
        await page.keyboard.press("ControlOrMeta+Shift+z");
        await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
        const encodes = await page.evaluate(() => performance.getEntriesByName("pivotkit:encode").length);
        expect(encodes).toBe(1);
    });
});

// PowerShell Universal mounts the report with the legacy ReactDOM.render: there a drag raised the
// browser's "ResizeObserver loop" message once per drag (#1130), an error event a page's monitoring sees
for (const legacy of [false, true]) {
    test(`a drag between zones raises no error event, ${legacy ? "legacy root" : "createRoot"} (#1130)`, async ({ page }) => {
        test.skip(legacy && process.env.PIVOTKIT_REACT === "19", "React 19 has no ReactDOM.render");
        await page.goto("pages/host.html");
        await expect(page.locator("#app .pk-root")).toBeVisible();
        await page.evaluate(() => {
            // the host's own report goes: one report on the page, the one mounted here
            document.getElementById("app").remove();
            window.__errors = [];
            window.addEventListener("error", (e) => window.__errors.push(e.message));
        });
        const rows = Array.from({ length: 12 }, (_, i) => ({ Region: ["East", "West", "North"][i % 3], Channel: ["Web", "Shop"][i % 2], Revenue: 10 * i }));
        await mountReport(page, { id: "drag", rows, view: { rows: ["Region", "Channel"], values: [{ field: "Revenue", agg: "sum" }] }, height: 700, legacy });
        const report = page.locator("#drag");
        await expect(report.getByTestId("pivot-table")).toBeVisible();
        await openZones(report);
        await drag(page, report.locator('[data-zone="rows"] .pk-chip[data-chip="Channel"]'), report.locator('[data-zone="cols"]'));
        await expect.poll(() => chips(report, "cols")).toEqual(["Channel"]);
        await drag(page, report.locator('[data-zone="cols"] .pk-chip[data-chip="Channel"]'), report.locator('[data-zone="rows"] .pk-chip[data-chip="Region"]'));
        await expect.poll(() => chips(report, "rows")).toEqual(["Channel", "Region"]);
        // the browser reports a loop in the frame after the drop
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect(await page.evaluate(() => window.__errors)).toEqual([]);
    });
}

test("a host that renders again does not move the focus inside an open popover", async ({ page }) => {
    await page.goto("pages/host.html");
    await page.getByTestId("chip-menu-Region").click();
    await page.getByTestId("topic-filter").click();
    await expect(page.locator(".pk-chip-menu input[type=search]").last()).toBeFocused();
    const second = page.locator(".pk-chip-menu .pk-value input").nth(1);
    await second.focus();
    const before = Number(await page.getByTestId("host-renders").textContent());
    await expect.poll(async () => Number(await page.getByTestId("host-renders").textContent())).toBeGreaterThan(before + 4);
    await expect(second).toBeFocused();
});

test.describe("inside a shadow root", () => {
    test("styles, theme from the shadow host, popovers, focus and the drill-down work", async ({ page }) => {
        await page.goto("pages/shadow.html");
        const root = page.locator(".pk-root");
        await expect(root).toBeVisible();
        expect(await root.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("solid");
        await page.evaluate(() => document.getElementById("shadow-host").setAttribute("data-theme", "dark"));
        await expect(root).toHaveAttribute("data-pk-theme", "dark");
        // an element inside the shadow root, above the report, is nearer and observed too
        await page.evaluate(() => document.getElementById("shadow-host").shadowRoot.querySelector("div").setAttribute("data-theme", "light"));
        await expect(root).toHaveAttribute("data-pk-theme", "light");
        await page.evaluate(() => document.getElementById("shadow-host").shadowRoot.querySelector("div").removeAttribute("data-theme"));
        await expect(root).toHaveAttribute("data-pk-theme", "dark");
        // a popover: focus inside the shadow root, closes on a click outside, the focus goes back
        await page.getByTestId("export").click();
        await expect(page.getByTestId("export-xlsx")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(page.locator(".pk-popover")).toHaveCount(0);
        await expect(page.getByTestId("export")).toBeFocused();
        await toolbar(page, "table-settings");
        await expect(page.locator(".pk-popover")).toHaveCount(1);
        await page.locator('[data-testid="pivot-table"] tbody').click({ position: { x: 5, y: 5 } });
        await expect(page.locator(".pk-popover")).toHaveCount(0);
        // a click inside the popover keeps it open (composed path, not the shadow host)
        await toolbar(page, "table-settings");
        await page.getByText(TEXTS.rowSubtotals).click();
        await expect(page.locator(".pk-popover")).toHaveCount(1);
        await page.keyboard.press("Escape");
        // the drill-down takes the focus and gives it back
        const cell = page.locator('[data-testid="pivot-table"] td.pk-clickable').first();
        await cell.click();
        await expect(page.getByTestId("drill-panel").getByRole("button", { name: TEXTS.close })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(cell).toBeFocused();
        // drag and drop
        await drag(page, page.locator('.pk-field[data-field="Channel"]'), page.locator('[data-zone="filters"]'));
        await expect.poll(() => chips(page, "filters")).toEqual(["Channel"]);
    });
});

test.describe("server rendering", () => {
    test("on a Mac the keyboard shortcuts switch to Command after hydration", async ({ page }) => {
        // hydrate.html builds the server HTML in this page, then hydrates it once it is in the DOM.
        await page.addInitScript(() => {
            Object.defineProperty(navigator, "platform", { get: () => document.getElementById("app")?.firstChild ? "MacIntel" : "Win32" });
        });
        for (const [query, labels] of [["", TEXTS], ["?empty&lang=de-DE", de]]) {
            await page.goto(`pages/hydrate.html${query}`);
            await expect(page.getByTestId("undo")).toHaveAttribute("title", `${labels.undo} (⌘Z)`);
            await expect(page.getByTestId("undo")).toHaveAttribute("aria-keyshortcuts", "Meta+Z");
            await expect(page.getByTestId("redo")).toHaveAttribute("title", `${labels.redo} (⌘⇧Z)`);
            await expect(page.getByTestId("redo")).toHaveAttribute("aria-keyshortcuts", "Meta+Shift+Z");
            if (query.includes("empty")) await expect(page.getByTestId("empty-paste")).toContainText("⌘V");
        }
    });

    test("hydration with dismissed tips in localStorage: no mismatch, the stored dismissal applies after it", async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem("pivotkit:tips:hydrate", JSON.stringify(["cells"])));
        await page.goto("pages/hydrate.html");
        await expect(page.locator(".pk-root")).toBeVisible();
        // the server knows no storage: its markup shows the tip, as the first client render does
        expect(await page.evaluate(() => window.__serverTips)).toEqual(["cells"]);
        // after hydration the stored dismissal is read
        await expect(page.getByTestId("tip-cells")).toHaveCount(0);
        await expect(page.getByTestId("cell-hint")).toHaveCount(1);
    });
});

// Explicit host acknowledgements test the pending window without relying on machine speed.
for (const intermediate of [false, true]) {
    test(`delayed controlled history keeps two steps (intermediate echo: ${intermediate}) #141`, async ({ page }) => {
        // the zones open throughout: the shelves' height follows their chips, and in this 702 px box
        // a change of chips can fold them where fonts are wider (CI's Linux), hiding the chips read here
        await page.goto("pages/host.html?manualecho&zonesopen");
        await openZones(page);
        await page.getByRole("button", { name: textOf("removeField", { field: "Country" }) }).click();
        await expect.poll(() => page.evaluate(() => window.__order.length)).toBe(1);
        await page.getByRole("button", { name: textOf("removeField", { field: "Category" }) }).click();
        await expect.poll(() => page.evaluate(() => window.__order.length)).toBe(2);
        // Controlled rendering remains the host's responsibility, not an optimistic UI (#142).
        await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country"]);
        if (intermediate) {
            await page.evaluate(() => window.__echoNext());
            await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
        }
        await page.locator(".pk-status").click();
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".pk-toasts")).toContainText(undoneRemoval("Category"));
        // Drain pending host messages, including the Undo acknowledgement.
        if (!intermediate) await page.evaluate(() => window.__echoNext());
        await page.evaluate(() => window.__echoNext());
        await page.evaluate(() => window.__echoNext());
        await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
        await expect.poll(() => chips(page, "cols")).toEqual(["Category"]);
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".pk-toasts")).toContainText(undoneRemoval("Country"));
        await page.evaluate(() => window.__echoNext());
        await expect.poll(() => chips(page, "rows")).toEqual(["Region", "Country"]);
        await page.keyboard.press("ControlOrMeta+Shift+z");
        await page.evaluate(() => window.__echoNext());
        await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
    });
}

// A host that never passes views back (#204): the report waits for at most HISTORY_LIMIT of the views
// it told, the newest. Seen from outside: the first view told, passed back late, is still an answer
// while it is among the last HISTORY_LIMIT told (Undo goes on in the report's own steps), and a change
// from outside once more views were told after it (Undo takes that change back first).
for (const [told, kept] of [[HISTORY_LIMIT, true], [HISTORY_LIMIT + 1, false]]) {
    test(`a host that never answers: the first of ${told} views told, passed back, ${kept ? "is still awaited" : "is a change from outside"} #204`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.goto("pages/host.html?manualecho");
        await openZones(page);
        const views = () => page.evaluate(() => window.__order.filter((o) => o === "view").length);
        // three steps: A (Country removed), B (Category removed), C (Region removed)
        for (const [n, field] of [[1, "Country"], [2, "Category"], [3, "Region"]]) {
            await page.getByRole("button", { name: textOf("removeField", { field }) }).click();
            await expect.poll(views).toBe(n);
        }
        // then Undo and Redo between B and C, each a view told, none of them A again
        await page.locator(".pk-status").click();
        for (let n = 4; n <= told; n++) {
            await page.keyboard.press(n % 2 === 0 ? "ControlOrMeta+z" : "ControlOrMeta+Shift+z");
            await expect.poll(views).toBe(n);
        }
        // the host passes back A, the first view it was told
        await page.evaluate(() => window.__echoNext());
        await expect.poll(() => chips(page, "rows")).toEqual(["Region"]);
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".pk-toasts")).toContainText(kept ? undoneRemoval("Category") : textOf("toastUndone", { step: TEXTS.steps.outside }));
    });
}
