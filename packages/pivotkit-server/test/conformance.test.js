// MCP and REST over one context give the same presented bodies: one table of calls, each run as an
// MCP tool (the SDK's client) and as a REST route, compared. Only the words for a model or a program
// (message) may differ. A refusal has the same code on both, and REST's status for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { BY_REGION, TOKEN, call, restServer, workspace } from "./helpers.js";

// One value and no groups, so only the policy decides if it can be returned inline.
const INLINE_TOTAL = { view: { values: BY_REGION.values }, format: "csv", save: false };

/** One call per operation: the MCP tool's arguments, the REST route and its body. */
const CALLS = [
    { tool: "list_sources", args: {}, route: "GET /sources" },
    { tool: "describe_source", args: { source: "sales" }, route: "GET /sources/sales" },
    { tool: "get_view_guide", args: {}, route: "GET /views/guide" },
    { tool: "suggest_view", args: { source: "open" }, route: "POST /views/suggest" },
    { tool: "suggest_view", args: { source: "sales", layout: { cols: ["OrderDate"] } }, route: "POST /views/suggest" },
    { tool: "validate_view", args: { source: "sales", layout: { rows: ["Region"], values: [{ field: "Sales" }] } }, route: "POST /views/validate" },
    { tool: "render_view", args: { source: "open", layout: { rows: ["Product"], values: [{ field: "Sales", agg: "average" }] }, format: "csv" }, route: "POST /views/render" },
    { tool: "validate_view", args: { source: "sales", view: { rows: ["Regoin"], values: [{ field: "Sales", agg: "sum" }] } }, route: "POST /views/validate" },
    { tool: "describe_view", args: { source: "sales", view: BY_REGION }, route: "POST /views/describe" },
    { tool: "render_view", args: { source: "sales", view: BY_REGION, format: "csv" }, route: "POST /views/render" },
    { tool: "render_view", args: { source: "open", view: BY_REGION, format: "csv" }, route: "POST /views/render" },
    { tool: "render_view", args: { source: "open", ...INLINE_TOTAL }, route: "POST /views/render" },
    { tool: "create_link", args: { source: "sales", view: BY_REGION }, route: "POST /views/link" },
    { tool: "describe_source", args: { source: "listed" }, route: "GET /sources/listed" },
    { tool: "validate_view", args: { source: "listed", view: { rows: ["Region"], filters: [{ field: "Region", type: "in", items: ["north", "Nort"], blanks: "exclude" }] } }, route: "POST /views/validate" },
    { tool: "render_view", args: { source: "listed", view: BY_REGION, format: "csv" }, route: "POST /views/render" },
    { tool: "draft_schedule", args: { source: "sales", view: BY_REGION, name: "Weekly", formats: ["csv"], every: { unit: "day", at: "06:00" }, recipients: ["Team"] }, route: "POST /schedules/draft" }
];

/**
 * What may differ: the words, the name a written file got (each call writes its own), and the
 * request id each answer names (results.test.js checks it).
 */
const comparable = (body) => JSON.parse(JSON.stringify({ ...body, requestId: undefined, message: undefined, output: body.output ? { ...body.output, name: undefined, filename: undefined, url: undefined, expiresAt: undefined } : body.output, draft: body.draft ? { ...body.draft, created: undefined } : body.draft }));

test("every operation: the MCP tool's structured content and the REST answer are the same", async () => {
    const dir = workspace();
    const server = await restServer(
        {
            sources: { sales: { file: "data/sales.csv", link: "https://reports.example.com/sales", policy: { fields: { Region: "show", Customer: "hide" } } }, open: { file: "data/sales.csv", policy: { default: "show" } }, listed: { file: "data/sales.csv", policy: { fields: { Region: "values", Customer: "hide" } } } },
            output: { dir: "out" },
            rest: { inline: true },
            // list_sources tells each surface what data it may send, in its own terms (sources.test.js):
            // with MCP's switched off, the two answer alike
            mcp: { data: false },
            baseDir: dir
        },
        { enable: ["rest", "mcp"] }
    );
    const client = new Client({ name: "conformance", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`)));
    const seen = [];
    try {
        for (const c of CALLS) {
            const tool = await client.callTool({ name: c.tool, arguments: c.args });
            assert.ok(!tool.isError, `${c.tool}: ${JSON.stringify(tool.content).slice(0, 200)}`);
            const [method, path] = c.route.split(" ");
            const rest = await call(`${server.api}${path}`, method === "POST" ? { body: c.args } : {});
            assert.equal(rest.status, 200, `${c.route}: ${JSON.stringify(rest.data).slice(0, 200)}`);
            assert.deepEqual(comparable(rest.data), comparable(tool.structuredContent), `${c.tool} over ${c.route}`);
            seen.push({ call: c, body: rest.data });
        }
        // the values level answered alike, and as it should: the list, the findings, the content withheld
        const listed = seen.filter((s) => s.call.args.source === "listed").map((s) => s.body);
        assert.deepEqual(listed[0].fields.find((f) => f.name === "Region"), { ...listed[0].fields.find((f) => f.name === "Region"), level: "values", items: ["North", "South", "West"], complete: true });
        assert.deepEqual(listed[1].findings.map((f) => [f.code, f.field, f.suggestion]), [["itemCase", "Region", "North"], ["itemUnknown", "Region", "North"]]);
        assert.deepEqual(listed[2].withheld, ["rows", "columns", "bytes", "content"]);
    } finally {
        await client.close();
        await server.close();
    }
});

/**
 * One refusal per kind that passes the tool's input schema and is refused by pivotkit: the code both
 * give and REST's status. A schema's refusal comes from the MCP SDK in its own words, not compared.
 */
const REFUSALS = [
    { tool: "describe_source", args: { source: "nope" }, route: "GET /sources/nope", code: "SOURCE_NOT_FOUND", status: 404 },
    // a source the caller's token has no scope for is not there for it, the same answer
    { tool: "describe_source", args: { source: "pay" }, route: "GET /sources/pay", code: "SOURCE_NOT_FOUND", status: 404 },
    // The source is visible. A field at values allows a list of items but no numbers inline.
    { tool: "render_view", args: { source: "listed", ...INLINE_TOTAL }, route: "POST /views/render", code: "NOT_ALLOWED", status: 403 },
    { tool: "render_view", args: { source: "sales", view: BY_REGION, layout: { rows: ["Region"] }, format: "csv" }, route: "POST /views/render", code: "INVALID_INPUT", status: 400 },
    { tool: "render_view", args: { source: "sales", view: { rows: ["Customer"] }, format: "csv" }, route: "POST /views/render", code: "LIMIT_EXCEEDED", status: 413 },
    { tool: "create_link", args: { source: "sales", view: BY_REGION }, route: "POST /views/link", code: "NO_LINK", status: 409 }
];

test("every kind of refusal: the MCP tool's error and the REST problem have the same code", async () => {
    const dir = workspace();
    const server = await restServer(
        {
            sources: {
                sales: { file: "data/sales.csv", policy: { default: "show" } },
                pay: { file: "data/sales.csv", scopes: ["payroll"], policy: { default: "show" } },
                listed: { file: "data/sales.csv", policy: { default: "show", fields: { Sales: "values" } } }
            },
            rest: { inline: true },
            output: { dir: "out" },
            limits: { groups: 3 },
            auth: { mode: "token", tokens: [{ name: "reader", env: "READER_TOKEN", scopes: [] }] },
            baseDir: dir
        },
        { enable: ["rest", "mcp"], env: { READER_TOKEN: TOKEN } }
    );
    const client = new Client({ name: "conformance", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`), { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }));
    try {
        for (const c of REFUSALS) {
            const tool = await client.callTool({ name: c.tool, arguments: c.args });
            const text = tool.content?.[0]?.text ?? "";
            assert.equal(tool.isError, true, `${c.tool}: ${text}`);
            const [, code] = /^([A-Z_]+): .+request id [A-Za-z0-9_-]{11}\)$/s.exec(text) ?? [];
            const [method, path] = c.route.split(" ");
            const rest = await call(`${server.api}${path}`, { token: TOKEN, ...(method === "POST" ? { body: c.args } : {}) });
            assert.deepEqual([code, rest.data.code, rest.status], [c.code, c.code, c.status], `${c.tool} over ${c.route}: ${text} | ${JSON.stringify(rest.data)}`);
        }
    } finally {
        await client.close();
        await server.close();
    }
});
