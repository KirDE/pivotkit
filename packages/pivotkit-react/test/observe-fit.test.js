// The width the folded summary and the tabs compare their longer form with (#1269).
import assert from "node:assert/strict";
import { test } from "node:test";
import { observeFit } from "../src/observe-fit.js";

test("the first check allows half a pixel on the box's measured width, even without ResizeObserver", (t) => {
    const own = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
    t.after(() => {
        if (own) Object.defineProperty(globalThis, "ResizeObserver", own);
        else delete globalThis.ResizeObserver;
    });
    let width = 125.25;
    const box = { clientWidth: 100, getBoundingClientRect: () => ({ width }) };
    const rooms = [];
    const check = (room) => rooms.push(room);
    globalThis.ResizeObserver = undefined;
    assert.equal(observeFit(box, [null], check), undefined);
    assert.deepEqual(rooms, [125.75]);

    // With an observer, a resize of the box or its parts checks the room again until cleanup.
    const watched = [];
    let resize;
    globalThis.ResizeObserver = class {
        constructor(check) {
            resize = check;
        }
        observe(part) {
            watched.push(part);
        }
        disconnect() {
            watched.length = 0;
        }
    };
    const tabs = { name: "tabs" };
    const buttons = { name: "buttons" };
    width = 200;
    const stop = observeFit(box, [tabs, null, buttons], check);
    assert.deepEqual(watched, [box, tabs, buttons]);
    assert.deepEqual(rooms, [125.75, 200.5]);
    width = 127.75;
    resize();
    assert.deepEqual(rooms, [125.75, 200.5, 128.25]);
    stop();
    assert.deepEqual(watched, []);
});
