import { test } from "node:test";
import assert from "node:assert/strict";
import { createHistory, emptyView } from "../src/index.js";

test("undo and redo stop at the ends, and a redone step can be undone again", () => {
    const h = createHistory({ rows: ["Region"] });
    assert.equal(h.canRedo, false);
    assert.deepEqual(h.undo(), { rows: ["Region"] });
    h.push({ rows: ["Product"] });
    assert.deepEqual(h.undo(), { rows: ["Region"] });
    assert.deepEqual(h.redo(), { rows: ["Product"] });
    assert.deepEqual(h.redo(), { rows: ["Product"] });
    assert.deepEqual(h.undo(), { rows: ["Region"] });
});

test("undo, redo, reset and the limit", () => {
    const start = { ...emptyView(), rows: ["Region"] };
    const h = createHistory(start, { limit: 3 });
    assert.equal(h.canUndo, false);
    const v1 = { ...start, cols: ["Product"] };
    assert.equal(h.push(v1), true);
    assert.equal(h.push({ ...v1 }), false, "an unchanged view is no step");
    h.push({ ...v1, display: "chart" });
    assert.equal(h.undo().display, "table");
    assert.equal(h.canRedo, true);
    assert.equal(h.redo().display, "chart");
    h.undo();
    h.push({ ...v1, rows: [] });
    assert.equal(h.canRedo, false, "a new step clears redo");
    assert.deepEqual(h.reset(), start);
    assert.deepEqual(h.undo().rows, []);
    for (let i = 0; i < 10; i++) {
        h.push({ ...start, sort: [{ field: "Region", by: "label", order: i % 2 ? "asc" : "desc" }] });
    }
    for (const order of ["desc", "asc", "desc"]) {
        assert.equal(h.canUndo, true);
        assert.deepEqual(h.undo().sort, [{ field: "Region", by: "label", order }]);
    }
    assert.equal(h.canUndo, false);
});

test("the history keeps copies", () => {
    const start = emptyView();
    const h = createHistory(start);
    const v = { ...start, rows: ["a"] };
    h.push(v);
    v.rows.push("b");
    assert.deepEqual(h.current.rows, ["a"]);
    h.current.rows.push("c");
    assert.deepEqual(h.current.rows, ["a"]);
    start.rows.push("z");
    assert.deepEqual(h.reset().rows, []);
});

test("the methods work when taken off the object; Infinity keeps every step; a limit that is no number is refused", () => {
    const start = emptyView();
    const { push, reset, undo } = createHistory(start);
    push({ ...start, rows: ["a"] });
    assert.deepEqual(reset(), start);
    assert.deepEqual(undo().rows, ["a"]);
    const all = createHistory(start, { limit: Infinity });
    for (let i = 0; i < 150; i++) {
        all.push({ ...start, rows: [`r${i}`] });
    }
    // Undo all 150 steps, more than the default 100, even if a broken canUndo never turns false.
    for (let i = 149; i >= 0; i--) {
        assert.equal(all.canUndo, true);
        assert.deepEqual(all.undo().rows, i === 0 ? [] : [`r${i - 1}`]);
    }
    assert.equal(all.canUndo, false);
    assert.throws(() => createHistory(start, 0), { code: "INVALID_OPTION", message: /^createHistory:/ });
    for (const limit of [Number.NaN, "many", {}]) {
        assert.throws(() => createHistory(start, { limit }), { code: "INVALID_OPTION", message: /^createHistory:/ }, String(limit));
    }
});
