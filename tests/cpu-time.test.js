// The CPU bounds and the optional check of an outlier, with fixed readings in milliseconds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { costsAtMost } from "./cpu-time.js";

function readings(t, ...ms) {
    t.mock.method(process, "cpuUsage", (start) => {
        if (!start) return { user: 0, system: 0 };
        assert.ok(ms.length, "unexpected extra measurement");
        return { user: ms.shift() * 1_000, system: 0 };
    });
    t.after(() => assert.deepEqual(ms, []));
}

const noop = () => {};

test("a pass on either bound takes no more samples", async (t) => {
    readings(t, 999, 1_000, 126);
    await costsAtMost(1_000, noop, noop, { confirm: true });
    await costsAtMost(1_000, noop, noop, { confirm: true });
});

test("confirmation needs two passes and returns the first result", async (t) => {
    readings(t, 1_493, 174, 999, 1_000, 126);
    let runs = 0;
    const result = await costsAtMost(1_000, () => ++runs, noop, { confirm: true });
    assert.equal(result, 1);
    assert.equal(runs, 3);
});

test("each pair gets new inputs before either clock starts", async (t) => {
    const ms = [1_493, 174, 999, 1_000, 126];
    let prepared = 0;
    const prepare = () => {
        assert.equal(ms.length, [5, 3, 2][prepared++]);
    };
    t.mock.method(process, "cpuUsage", (start) => {
        assert.ok(prepared > 0);
        return { user: start ? ms.shift() * 1_000 : 0, system: 0 };
    });
    await costsAtMost(1_000, noop, noop, { confirm: true, prepare });
    assert.equal(prepared, 3);
    assert.deepEqual(ms, []);
});

test("a second miss fails even after a pass, including equality at both bounds", async (t) => {
    readings(t, 1_493, 174, 999, 1_000, 125);
    await assert.rejects(costsAtMost(1_000, noop, noop, { confirm: true }), /1000 ms of CPU, and 125/);
});

test("the first confirmation keeps the same ratio and stops on a miss", async (t) => {
    readings(t, 1_100, 250, 1_000, 250);
    await assert.rejects(costsAtMost(1_000, noop, noop, { times: 4, confirm: true, what: "case: " }), /case: 1000 ms of CPU, and 250/);
});

test("a miss fails at once by default, also with a custom ratio", async (t) => {
    readings(t, 1_493, 174, 1_000, 250);
    await assert.rejects(costsAtMost(1_000, noop, noop), /1493 ms of CPU, and 174/);
    await assert.rejects(costsAtMost(1_000, noop, noop, { times: 4 }), /1000 ms of CPU, and 250/);
});

test("an assertion in the work or its comparison is never retried", async (t) => {
    readings(t, 1_000);
    const fail = t.mock.fn(() => assert.fail("in the work"));
    await assert.rejects(costsAtMost(1_000, fail, noop, { confirm: true }), /in the work/);
    await assert.rejects(costsAtMost(1_000, noop, fail, { confirm: true }), /in the work/);
    assert.equal(fail.mock.callCount(), 2);
});
