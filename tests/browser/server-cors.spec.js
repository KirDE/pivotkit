// The web component on one loopback port and pivotkit-server on another (#1023). Let the browser
// send its own preflight. Observe both requests at the server, without routing either one.
import { channel } from "node:diagnostics_channel";
import { serverOf } from "../browser-path.js";
import { removeTempDirs } from "../temp-dir.js";
import { expect, test, watchConsole } from "./fixtures.js";

test.afterAll(removeTempDirs);

const ROWS = "/api/v1/sources/records";

/** Mount the report on the empty element page. Only the backend exchanges the person's token. */
async function withReport(page, allowed, check) {
    await page.goto("pages/element-leaks.html");
    const origin = new URL(page.url()).origin;
    // The same host on another port must not match the page's origin.
    const { server, getToken, exchange } = await serverOf({ origins: [allowed ? origin : "http://127.0.0.1"] });
    const requests = [];
    const finished = channel("http.server.response.finish");
    const observe = ({ socket, request, response }) => {
        if (socket.localPort !== server.port || request.url !== ROWS) return;
        const { headers, method } = request;
        requests.push({
            method,
            status: response.statusCode,
            origin: headers.origin,
            cookie: headers.cookie !== undefined,
            authorised: headers.authorization !== undefined,
            requestedMethod: headers["access-control-request-method"],
            requestedHeaders: headers["access-control-request-headers"]?.toLowerCase().split(/,\s*/)
        });
    };
    finished.subscribe(observe);
    try {
        // Same host, different ports: the cookie would reach the rows route with credentials included.
        // Playwright's WebKit on Windows sends it even on a plain fetch with credentials "omit",
        // including the preflight. There, check the fetch option without planting a cookie.
        if (process.platform !== "win32" || page.context().browser().browserType().name() !== "webkit") {
            await page.context().addCookies([{ url: server.url, name: "session", value: "test" }]);
            expect(await page.context().cookies(server.url)).toContainEqual(expect.objectContaining({ name: "session" }));
        }
        await page.exposeFunction("getToken", getToken);
        await page.evaluate(({ url, rows }) => {
            const send = window.fetch;
            window.fetch = (input, init) => {
                if (input === url + rows) window.rowsCredentials = init?.credentials;
                return send(input, init);
            };
            const report = document.createElement("pivot-report");
            report.serverUrl = url;
            report.serverSource = "sales";
            report.getToken = window.getToken;
            report.defaultView = { rows: ["Region"], values: [{ field: "Sales", agg: "sum" }] };
            document.body.append(report);
        }, { url: server.url, rows: ROWS });
        await check(requests);
        expect(await page.evaluate(() => window.rowsCredentials)).toBe("omit");
        expect(exchange.asked).toEqual([{ source: "sales", params: {} }]);
        expect(requests[0]).toMatchObject({
            requestedMethod: "POST",
            requestedHeaders: expect.arrayContaining(["authorization", "content-type"]),
            authorised: false
        });
        for (const request of requests) expect(request).toMatchObject({ origin, cookie: false });
    } finally {
        finished.unsubscribe(observe);
        await server.close();
    }
}

test("a page on rest.browser.origins reads the rows with a browser token and no cookies", async ({ page }) => {
    await withReport(page, true, async (requests) => {
        const table = page.getByTestId("pivot-table");
        await expect(table).toContainText("North");
        await expect(table).toContainText("37");
        expect(requests).toEqual([
            expect.objectContaining({ method: "OPTIONS", status: 204 }),
            expect.objectContaining({ method: "POST", status: 200, authorised: true })
        ]);
    });
});

// The browser reports the expected CORS refusal in its console. WebKit also reports it as a page error.
const REFUSED = [
    /^Access to fetch at 'http:\/\/127\.0\.0\.1:\d+\/api\/v1\/sources\/records' .*blocked by CORS policy: Response to preflight request /,
    /^Failed to load resource: net::ERR_FAILED$/,
    /^\[JavaScript Error: "Cross-Origin Request Blocked: .*\/api\/v1\/sources\/records\. \(Reason: CORS /,
    /^(Failed to load resource: )?Preflight response is not successful\. Status code: 403$/,
    /^Fetch API cannot load http:\/\/127\.0\.0\.1:\d+\/api\/v1\/sources\/records due to access control checks\.$/
];
const WEBKIT_REFUSED = /^pageerror: \/127\.0\.0\.1:\d+\/api\/v1\/sources\/records due to access control checks\.$/;

test("an unlisted origin is stopped at the preflight, before the browser sends the token", async ({ context, browserName }) => {
    const page = await context.newPage();
    const problems = watchConsole(page, { ignore: REFUSED });
    await withReport(page, false, async (requests) => {
        await expect(page.getByTestId("server-state")).toHaveAttribute("data-state", "unreachable");
        await expect(page.getByTestId("pivot-table")).toHaveCount(0);
        expect(requests).toEqual([expect.objectContaining({ method: "OPTIONS", status: 403 })]);
    });
    await page.close();
    expect(browserName === "webkit" ? problems.filter((line) => !WEBKIT_REFUSED.test(line)) : problems).toEqual([]);
});
