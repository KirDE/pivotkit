// A port the OS can give a server may be one fetch will not call (#1602). No socket is bound here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { restServer } from "./helpers.js";

const badPort = new TypeError("fetch failed", { cause: new Error("bad port") });

/** Stand in for serve and record each listener's lifetime, including failed starts. */
function fixture() {
    const events = [];
    let starts = 0;
    const listen = async ({ http }, { stderr }) => {
        const port = http.port || 6665 + starts;
        const id = ++starts;
        assert.ok(id <= 8, "too many attempts");
        events.push(`open ${http.port}`);
        stderr.write(JSON.stringify({ id }));
        return {
            url: `http://127.0.0.1:${port}`,
            async close() {
                await Promise.resolve();
                events.push(`close ${id}`);
            }
        };
    };
    return { events, listen };
}

for (const path of ["/healthz", "/readyz"]) {
    test(`restServer holds the ports fetch refused on ${path} until one works, keeping only the new log`, async (t) => {
        const { events, listen } = fixture();
        // Windows can assign consecutive ports. Node's fetch refuses this whole run.
        const refused = [6665, 6666, 6667, 6668, 6669];
        const probe = t.mock.method(globalThis, "fetch", async (url) => {
            if (refused.includes(Number(new URL(url).port))) {
                throw badPort;
            }
            return new Response(null);
        });
        const server = await restServer({}, { listen, ready: path === "/readyz" });
        try {
            assert.deepEqual(events.slice(0, 6), Array(6).fill("open 0"));
            assert.deepEqual(events.slice(6).sort(), ["close 1", "close 2", "close 3", "close 4", "close 5"]);
            assert.deepEqual(server.log, [{ id: 6 }]);
            assert.deepEqual(probe.mock.calls.map((c) => c.arguments[0]), [...refused, 6670].map((port) => `http://127.0.0.1:${port}${path}`));
        } finally {
            await server.close();
        }
        assert.equal(events.at(-1), "close 6");
    });
}

test("restServer bounds retries and closes even the last refused port", async (t) => {
    const { events, listen } = fixture();
    t.mock.method(globalThis, "fetch", async () => {
        throw badPort;
    });
    await assert.rejects(restServer({ http: { port: 0 } }, { listen }), (e) => e === badPort);
    assert.deepEqual(events.slice(0, 8), Array(8).fill("open 0"));
    assert.deepEqual(events.slice(8).sort(), Array.from({ length: 8 }, (_, i) => `close ${i + 1}`));
});

test("restServer releases the refused port if the next listener fails to start", async (t) => {
    const { events, listen } = fixture();
    const failure = new Error("cannot listen");
    t.mock.method(globalThis, "fetch", async () => {
        throw badPort;
    });
    const start = async (...args) => {
        if (events.length) {
            throw failure;
        }
        return listen(...args);
    };
    await assert.rejects(restServer({}, { listen: start }), (e) => e === failure);
    assert.deepEqual(events, ["open 0", "close 1"]);
});

test("restServer also closes the chosen listener when cleanup fails", async (t) => {
    const { events, listen } = fixture();
    const failure = new Error("cannot close");
    const probe = t.mock.method(globalThis, "fetch", async () => new Response(null));
    probe.mock.mockImplementationOnce(async () => {
        throw badPort;
    });
    const start = async (...args) => {
        const server = await listen(...args);
        if (events.length === 1) {
            server.close = async () => {
                throw failure;
            };
        }
        return server;
    };
    await assert.rejects(restServer({}, { listen: start }), (e) => e === failure);
    assert.deepEqual(events, ["open 0", "open 0", "close 2"]);
});

test("a readiness failure closes the listener without retrying another error or an explicit port", async (t) => {
    const other = new TypeError("fetch failed", { cause: new Error("connection reset") });
    const probe = t.mock.method(globalThis, "fetch");
    for (const [port, error] of [[0, other], [6000, badPort]]) {
        probe.mock.mockImplementation(async () => {
            throw error;
        });
        const { events, listen } = fixture();
        await assert.rejects(restServer({ http: { port } }, { listen, ready: true }), (e) => e === error);
        assert.deepEqual(events, [`open ${port}`, "close 1"]);
    }
});

test("restServer leaves an explicit port available to raw clients without a fetch probe", async (t) => {
    const { events, listen } = fixture();
    t.mock.method(globalThis, "fetch", () => assert.fail("unexpected fetch"));
    const server = await restServer({ http: { port: 6000 } }, { listen });
    await server.close();
    assert.deepEqual(events, ["open 6000", "close 1"]);
});
