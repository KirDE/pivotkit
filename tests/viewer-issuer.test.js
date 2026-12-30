// Stand-ins for the viewer and its local issuer. No listener is opened here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withViewerIssuer } from "./viewer-issuer.js";

function fixture(t, port = 4046) {
    const closed = [];
    const probe = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
    const issuer = () => {
        const chosen = port++;
        return { url: `http://127.0.0.1:${chosen}`, close: () => closed.push(chosen) };
    };
    const start = () => ({ close: () => closed.push("viewer") });
    return { closed, probe, issuer, start };
}

test("the viewer uses an issuer whose port the browser can follow to sign in", async (t) => {
    const { closed, probe, issuer, start } = fixture(t, 4045);
    probe.mock.mockImplementationOnce(async () => {
        throw new TypeError("fetch failed", { cause: new Error("bad port") });
    });
    const viewer = await withViewerIssuer(start, () => {}, issuer);
    assert.equal(viewer.provider.url, "http://127.0.0.1:4046");
    assert.deepEqual(closed, [4045]);
    await viewer.close();
    assert.deepEqual(closed, [4045, "viewer", 4046]);
});

test("the viewer fixture closes its issuer if starting the viewer fails", async (t) => {
    const { closed, issuer } = fixture(t);
    const failure = new Error("cannot start");
    const start = () => {
        throw failure;
    };
    await assert.rejects(withViewerIssuer(start, assert.fail, issuer), (error) => error === failure);
    assert.deepEqual(closed, [4046]);
});

test("the viewer fixture closes both listeners if sign-in never gets ready", async (t) => {
    const { closed, issuer, start } = fixture(t);
    const failure = new Error("not ready");
    await assert.rejects(withViewerIssuer(start, () => Promise.reject(failure), issuer), (error) => error === failure);
    assert.deepEqual(closed, ["viewer", 4046]);
});

test("the viewer fixture closes its issuer even if closing the viewer fails", async (t) => {
    const { closed, issuer } = fixture(t);
    const failure = new Error("cannot close");
    const start = () => ({ close: () => Promise.reject(failure) });
    const viewer = await withViewerIssuer(start, () => {}, issuer);
    assert.deepEqual(closed, []);
    await assert.rejects(viewer.close(), (error) => error === failure);
    assert.deepEqual(closed, [4046]);
});
