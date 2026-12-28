// A local pivotkit-server and the page's backend, shared by browser-path.test.js and the browser spec.
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SignJWT } from "jose";
import { call, restServer, workspace } from "../packages/pivotkit-server/test/helpers.js";

const CSV = ["Region,Customer,Sales", "North,acme,10", "South,acme,20", "West,beta,7"].join("\n") + "\n";
const PSU = Object.freeze({ issuer: "psu", typ: "psu+jwt", kid: "psu-2026-11" });
const PAGE = "https://intranet.example.com";

/** A local backend for the Node and Playwright tests. Only the browser token reaches the page. */
export async function serverOf({ origins = [PAGE], rest = {} } = {}) {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const dir = workspace({ "sales.csv": CSV });
    mkdirSync(join(dir, "keys"));
    writeFileSync(join(dir, "keys", "psu.pub"), publicKey.export({ type: "spki", format: "pem" }).toString());
    writeFileSync(join(dir, "browser.key"), "a-browser-key-of-the-test-0123456789abcdef\n");
    const server = await restServer({
        sources: {
            sales: { file: "data/sales.csv", policy: { fields: { Customer: "hide" } } },
            team: { load: async (params) => [{ Region: String(params.team), Sales: 1 }], params: { team: { type: "string" } }, policy: { default: "show" } }
        },
        policy: { profiles: { staff: { records: ["sales", "team"], fields: { Region: "show", Sales: "show" } } } },
        auth: { mode: "token", tokens: [{ name: "ops", env: "OPS" }], externalIssuers: [{ issuer: PSU.issuer, typ: PSU.typ, scopes: ["pivotkit:read"], profiles: ["staff"], profile: "staff", keys: [{ kid: PSU.kid, publicKey: { file: "keys/psu.pub" } }] }] },
        rest: { browser: { origins, key: { file: "browser.key" } }, ...rest },
        baseDir: dir
    }, { env: { OPS: "an-ops-token-of-the-test-0123456789" } });
    const person = () => {
        const now = Math.floor(Date.now() / 1000);
        return new SignJWT({ jti: `psu-${Math.random().toString(16).slice(2, 10)}`, profile: "staff", sub: "alice@example.com" }).setProtectedHeader({ alg: "EdDSA", kid: PSU.kid, typ: PSU.typ }).setIssuer(PSU.issuer).setIssuedAt(now).setExpirationTime(now + 600).sign(privateKey);
    };
    /** The page's getToken(): its backend exchanges the person's token; the calls are counted. */
    const exchange = { calls: 0, asked: /** @type {any[]} */ ([]) };
    const getToken = async (request) => {
        exchange.calls++;
        exchange.asked.push(request);
        const got = await call(`${server.api}/sources/records/token`, { token: await person(), body: request });
        if (got.status !== 200) {
            throw Object.assign(new Error(got.data.detail), { problem: got.data });
        }
        return got.data;
    };
    return { server, dir, getToken, exchange };
}
