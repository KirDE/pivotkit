// The first load's view steps and the import UI's data steps share one undo history.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pushData, redoData, undoData } from "../src/data-history.js";
import { NO_DATA_STEPS, withoutFuture } from "../src/use-shown-data.js";
import { createState } from "../src/view-history.js";

test("after Undo a view step drops only the data steps waiting for Redo", () => {
    assert.deepEqual(NO_DATA_STEPS, { past: [], future: [] });
    assert.equal(withoutFuture(NO_DATA_STEPS), NO_DATA_STEPS);
    const file = (name) => ({ data: { name }, history: createState(name, "start") });
    const a = file("a.csv");
    const b = file("b.csv");
    const c = file("c.csv");
    const first = pushData(NO_DATA_STEPS, a, "b.csv loaded");
    const { steps } = undoData(pushData(first, b, "c.csv loaded"), c);
    const next = withoutFuture(steps);
    assert.deepEqual(next, first);
    assert.equal(redoData(next, b), null);
    assert.equal(undoData(next, b).step.data, a.data);
    assert.equal(redoData(steps, b).step.data, c.data, "the previous history stays intact");
    assert.equal(withoutFuture(next), next);
    const host = createState("host", "start");
    const kept = withoutFuture({ ...steps, host });
    assert.deepEqual(kept, { ...first, host });
    assert.equal(kept.host, host, "the host's view history stays");
});
