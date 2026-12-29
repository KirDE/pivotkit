/*
 * presentedInput(name, how) and presentedOutput(name) are the JSON Schemas of what a caller sends and
 * gets: the operation's, without what the server decides itself and with what present() adds (the
 * extra inputs a surface offers, sources/input.js; when the data is from, dataAsOf); MCP's tool
 * schemas and the OpenAPI document are made from them.
 */

import { OPERATIONS } from "pivotkit-report/operations";
import { INLINE_SOURCE_TEXT, extraInputs } from "./sources/input.js";
import { NAMED_VIEW_OPERATIONS } from "./views.js";

/** The conflicts a tool and its JSON route can report, in the operation's words. @param {string} name */
export function conflictText(name) {
    return Object.entries(OPERATIONS[name].conflicts ?? {}).map(([code, reason]) => `Fails with ${code} when ${reason}.`).join(" ");
}

/** What a result may add about a written file. */
const OUTPUT_FILE = {
    type: ["object", "null"],
    properties: {
        name: { type: "string", description: "The file's name on the server." },
        filename: { type: "string", description: "The file's name for the person." },
        path: { type: "string" },
        url: { type: "string" },
        expiresAt: { type: "string", description: "The server's own link: when it stops working (ISO 8601, UTC)." },
        bound: { type: "string", description: "The server's own link: none (anyone with the link until it expires), once (one download), signIn (only the person who asked, after signing in)." },
        format: { type: "string" },
        mediaType: { type: "string" },
        note: { type: "string", description: "How to open the file, in one sentence." }
    }
};

/** What every result over a source's data says about when the data is from. */
const AS_OF_OUTPUT = {
    dataAsOf: { type: "string", description: "When the data is from: ISO 8601 in UTC, to the second." },
    stale: { type: "object", properties: { since: { type: "string" } }, required: ["since"], description: "The source could not be refreshed: this is the last good data, kept since then." },
    suppliedAsOf: { type: "string", description: 'Data sent with the request (source "inline:"): when it is from as its sender states it (ISO 8601 in UTC, to the second), not checked by the server; dataAsOf is when it arrived.' }
};

/** What every result adds: the request's id, as an error names it, for the operator to find its log line. */
const REQUEST_ID_OUTPUT = { type: "string", description: "This answer's request id: give it to the operator to find the answer in the log." };

/** render_view's inline result: the text and how to read it. */
const INLINE_OUTPUT = {
    type: "object",
    properties: {
        format: { type: "string" },
        text: {
            type: "string",
            description: 'The result as text. Numbers are rounded as the view shows them unless numbers is "full". csv: the separator and decimal mark of the locale (";" and "," for de-DE). json, on one line: { rowHeaders, columns: [{ labels, value, total }], rows: [{ labels, total, collapsed, values }] }; total is 0 for data, 1 for a subtotal, 2 for a grand total: do not add up rows or columns whose total is more than 0.'
        }
    }
};

/** What list_sources says about a source's data where the server knows it from its last read. */
const LAST_READ = {
    rows: { type: "integer", description: "How many rows the source held at its last read. Absent before a first read, for a source whose rows depend on who asks or on params, and where the policy keeps the count back." },
    dataAsOf: { type: "string", description: "When the data of that read is from, in UTC to the second. Absent before a first read and for a source whose rows depend on who asks or on params." }
};

/** The views of a source a caller may use by name (views.js viewListFor). */
const VIEW_LIST = {
    type: "array",
    description: "The views the operator published for the source: pass a name as view to render_view, create_link or draft_schedule.",
    items: { type: "object", required: ["name", "title"], properties: { name: { type: "string" }, title: { type: "string" }, description: { type: "string" } } }
};

/** What `view` says where it takes a name too. */
const NAMED_VIEW_TEXT = " Or the name of a view the operator published for the source (list_sources and describe_source list them).";

/** The operations whose results carry dataAsOf. */
const OVER_DATA = new Set(["describe_source", "suggest_view", "validate_view", "describe_view", "render_view", "create_link", "draft_schedule"]);

/**
 * The output schema of an operation as a caller gets it: the operation's, with what present() adds.
 * @param {string} name
 */
export function presentedOutput(name) {
    const base = /** @type {any} */ (OPERATIONS[name].output);
    /** @type {Record<string, unknown>} */
    const extra = { requestId: REQUEST_ID_OUTPUT };
    if (OVER_DATA.has(name)) {
        Object.assign(extra, AS_OF_OUTPUT);
    }
    if (name === "list_sources") {
        const items = base.properties.sources.items;
        // named views (views.js), REST's rows route (records.js) and what the server knows of the data from its last read (registry.js noteRead)
        extra.sources = { ...base.properties.sources, items: { ...items, properties: { ...items.properties, views: VIEW_LIST, records: { type: "boolean", description: "REST only: true where you may read the source's rows (POST /api/v1/sources/records). Absent: you may not." }, ...LAST_READ } } };
        extra.hint = { type: "string", description: "Why no source is listed and what to do: the sign-in lacks the scopes of the sources there are (only when none is listed)." };
    }
    if (name === "render_view") {
        Object.assign(extra, {
            output: OUTPUT_FILE,
            inline: INLINE_OUTPUT,
            withheld: { type: "array", items: { type: "string" }, description: "What is not shown because the view uses a field that is not fully shown (values or summary): results over it stay in the file." },
            message: { type: "string", description: "One sentence to tell the user." }
        });
    }
    if (name === "draft_schedule") {
        Object.assign(extra, { output: OUTPUT_FILE, message: { type: "string" } });
    }
    if (name === "list_sources") {
        Object.assign(extra, {
            data: {
                type: "object",
                properties: { rows: { type: "integer" }, cells: { type: "integer" }, bytes: { type: "integer" }, maxBytes: { type: "integer" } },
                description: 'You may send a table of your own with source "inline:": at most rows, cells and bytes (MCP), or a body of at most maxBytes (REST). Absent: you may not.'
            }
        });
    }
    if (name === "describe_source") {
        const field = base.properties.fields.items;
        Object.assign(extra, {
            fields: {
                ...base.properties.fields,
                items: {
                    ...field,
                    properties: {
                        ...field.properties,
                        level: { type: "string", description: "What the operator shows of the field: show, values, summary (more may come: treat an unknown level as summary)." },
                        complete: { type: "boolean", description: "items holds every distinct value of the field." },
                        auto: { type: "boolean", description: "The level values was given by the server's automatic rule." }
                    }
                }
            },
            hiddenFields: { type: "integer" },
            views: VIEW_LIST,
            withheld: { type: "array", items: { type: "string" }, description: "What is not shown of this source: values (of the fields at summary), rows, counts." },
            hint: { type: "string", description: "What to do about what is withheld." }
        });
    }
    return { ...base, properties: { ...base.properties, ...extra }, additionalProperties: true };
}

const SAVE_INPUT = Object.freeze({ type: "boolean", default: true, description: "false = no file and no link; the result must fit inline. Prefer csv (much smaller than json)." });

/** What `numbers` says to a caller of the services. */
const NUMBERS_TEXT = "csv and json: shown rounds each number to the decimals the view shows (no float noise such as 9.59999999999999); full keeps 15 significant digits. Default: shown for a result that comes back inline, full for a saved file or a download. Ignored for xlsx, html and svg.";

/** A source that is an id, never "file:" and a path (REST). */
const SOURCE_ID_ONLY = "^(?!file:)";

/**
 * The input schema of an operation as a caller sends it: the operation's, without what the server
 * decides itself (how many values describe_source lists is the operator's policy).
 * @param {string} name
 * @param {{ files?: boolean, offers?: import("./sources/input.js").SurfaceOffers, fileRoute?: boolean }} [how]  files: false (REST) admits source ids only; offers: the surface's extra inputs (context.offers.mcp or .rest; none by default); fileRoute: REST's file route, which sends the file and saves none, so takes no `save`
 */
export function presentedInput(name, how = {}) {
    const input = /** @type {any} */ (OPERATIONS[name].input);
    // the server's own inputs before the extras a surface offers
    const properties = { ...input.properties, ...(name === "render_view" && !how.fileRoute ? { save: SAVE_INPUT } : {}), ...extraInputs(name, how.offers) };
    if (name === "render_view") {
        // the server's own: it asks for the inline text where the result may come back inline
        delete properties.inline;
        properties.numbers = { ...properties.numbers, description: NUMBERS_TEXT };
    }
    if (name === "describe_source") {
        delete properties.items;
    }
    if (NAMED_VIEW_OPERATIONS.has(name)) {
        properties.view = { ...properties.view, description: `${properties.view.description}${NAMED_VIEW_TEXT}` };
    }
    if (how.files === false && properties.source) {
        properties.source = { ...properties.source, pattern: SOURCE_ID_ONLY, description: "A source id from GET /sources." };
    }
    if (how.offers?.data && properties.source) {
        properties.source = { ...properties.source, description: `${properties.source.description.replace(/\.$/, "")}, ${INLINE_SOURCE_TEXT}` };
    }
    return { ...input, properties };
}
