/*
 * The command `pivotkit-server source-from-openapi`: one GET operation of an operator's OpenAPI
 * document (3.0 or 3.1, JSON) proposed as an HTTP source block (docs/reference/openapi-sources.md). The
 * operator reviews and edits the result; the server never imports this module.
 *
 *   readDocument(text)                       the document parsed, after the size, YAML and nesting checks
 *   sourceFromOpenApi(doc, { operation, id, backend })   the block, the notes and the texts to review
 *   loadDocumentText(target, means)         the document's text from a file or an https:// URL
 *
 * The document is third-party input and treated as hostile:
 * - at most OPENAPI_LIMITS.bytes, JSON only, nesting checked before JSON.parse;
 * - only local references ("#/..."), resolved lazily along the operation, its parameters, its
 *   answer and the row's properties, with own-property reads, a chain limit and one node budget for
 *   the whole run; a remote or file: reference is never fetched;
 * - no address from the document is copied as a value: the backend's url and a token url are TODO
 *   values that name what the document says, and config validation refuses a TODO
 *   (options/base.js todoPaths);
 * - a parameter's pattern is never copied (the safe default charset of sources/params.js applies);
 * - descriptions lose control and bidi characters, are capped and are listed for review, because the
 *   model reads them;
 * - the result is built as data and written with JSON.stringify; every text printed on stderr is
 *   cleaned the same way, so a document cannot write terminal escapes.
 * The block is checked with the server's own validators (declaredProblems, compileTemplate) while it
 * is built, so what comes out passes validateOptions once its TODO values are filled in.
 */

import { SOURCE_ID } from "pivotkit-node/rest";
import { TODO_MARK, todoPaths } from "./options/base.js";
import { DOCS_SITE } from "./options/branding.js";
import { OPENAPI_LIMITS, OpenApiError, cleanText, own, ownObject, shown } from "./openapi-source/common.js";
import { Resolver } from "./openapi-source/resolver.js";
import { parametersOf } from "./openapi-source/parameters.js";
import { answerOf } from "./openapi-source/answer.js";
import { hostKind, securityOf, serverOf } from "./openapi-source/backend.js";

export { OPENAPI_LIMITS, OpenApiError, cleanText, shown };
export { sourcesDocs } from "./openapi-source/common.js";
export { looksSecret } from "./openapi-source/parameters.js";
export { loadDocumentText, readDocument } from "./openapi-source/reader.js";

/** The methods of a path item (OpenAPI 3.0 and 3.1). */
const METHODS = Object.freeze(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);

/**
 * @typedef {object} Generated
 * @property {{ httpSources: { backends: Record<string, any> }, sources: Record<string, any> }} config
 * @property {string} id
 * @property {string} backend
 * @property {string[]} todos  the paths of the values that still say TODO
 * @property {string[]} notes  what the operator must still decide or know, one sentence each
 * @property {Array<{ path: string, text: string }>} review  every text from the document the model will read
 */

/**
 * The HTTP source block for one GET operation of a parsed OpenAPI document. Throws OpenApiError when
 * the operation cannot be a source.
 * @param {Record<string, any>} doc  readDocument's result
 * @param {{ operation: string, id?: string, backend?: string, documentUrl?: string, docs?: string | null }} how  operation: an operationId or "GET /path"; documentUrl: where the document was read from (a relative server address is resolved against it); docs: the documentation's base for the notes (branding.js docsOf; pivotkit's site when left out)
 * @returns {Generated}
 */
export function sourceFromOpenApi(doc, how) {
    /** @type {string[]} */
    const notes = [];
    const note = (text) => notes.push(text);
    const refs = new Resolver(doc, note);
    // the operation scan has a budget of its own, so a document with many operations is not refused for its size alone
    const found = findOperation(doc, how.operation, new Resolver(doc, note, OPENAPI_LIMITS.paths));
    const { path, method, operation, pathItem } = found;
    if (method !== "get") {
        throw new OpenApiError(`HTTP sources read with GET; the operation ${shown(how.operation)} is a ${method.toUpperCase()}, so it cannot be a source.`);
    }
    if (own(operation, "requestBody") !== undefined) {
        throw new OpenApiError("HTTP sources read with GET; this operation needs a request body, so it cannot be a source.");
    }
    // the source's id: --id, else the operation's id, else its path ("/customers/{id}/vms" gives customers-id-vms)
    const opId = typeof own(operation, "operationId") === "string" ? operation.operationId : null;
    const id = how.id ?? cleanText(opId ?? path, 64).replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").replace(/-+$/, "").slice(0, 64);
    if (!SOURCE_ID.test(id)) {
        throw new OpenApiError(`--id: a source id is letters, digits, "_", "-" and "." (at most 64), starting with a letter or digit${how.id ? "" : `; the operation ${shown(how.operation)} gives none, so name one with --id`}`);
    }
    const infoTitle = cleanText(own(ownObject(doc, "info"), "title") ?? "", 40)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const backend = how.backend ?? (SOURCE_ID.test(infoTitle) ? infoTitle : "api");
    if (!SOURCE_ID.test(backend)) {
        throw new OpenApiError('--backend: a backend\'s name is letters, digits, "_", "-" and "." (at most 64), starting with a letter or digit');
    }

    const docs = how.docs === undefined ? DOCS_SITE : how.docs;
    const security = securityOf(doc, operation, refs, note, docs);
    const { params, query, httpPath } = parametersOf(path, pathItem, operation, refs, note, security.queryNames, docs);
    const answer = answerOf(operation, refs, note, id);
    const server = serverOf(doc, pathItem, operation, note, how.documentUrl);
    const kind = server.host ? hostKind(server.host) : null;
    if (kind === "private") {
        note(`The document's server is a private address: a backend there needs intranet: true (httpSources.backends.${backend}.intranet); without it the server refuses it.`);
    } else if (kind === "always") {
        note("The document's server is a link-local, unspecified or metadata address: the server refuses a link-local, unspecified or metadata address even with intranet.");
    }

    /** @type {Array<{ path: string, text: string }>} */
    const review = [];
    const title = cleanText(own(operation, "summary") ?? opId ?? `GET ${path}`, OPENAPI_LIMITS.title);
    const description = typeof own(operation, "description") === "string" ? cleanText(operation.description) : "";
    /** @type {Record<string, any>} */
    const source = { title: title || id };
    review.push({ path: `sources.${id}.title`, text: source.title });
    if (description) {
        source.description = description;
        review.push({ path: `sources.${id}.description`, text: description });
    }
    /** @type {Record<string, any>} */
    const http = { backend, path: httpPath };
    if (Object.keys(query).length) {
        http.query = query;
    }
    if (answer.format === "csv") {
        http.format = "csv";
    } else {
        http.rows = answer.rows;
        if (answer.asOf) {
            http.asOf = answer.asOf;
        }
    }
    source.http = http;
    if (Object.keys(params).length) {
        source.params = params;
        for (const [name, p] of Object.entries(params)) {
            for (const key of ["description", "example"]) {
                if (p[key] !== undefined) {
                    review.push({ path: `sources.${id}.params.${name}.${key}`, text: String(p[key]) });
                }
            }
            if (p.enum) {
                review.push({ path: `sources.${id}.params.${name}.enum`, text: p.enum.join(", ") });
            }
        }
    }
    const described = answer.fields.filter((f) => f.description);
    if (described.length) {
        source.fields = Object.fromEntries(described.map((f) => [f.name, { description: f.description }]));
        review.push(...described.map((f) => ({ path: `sources.${id}.fields.${f.name}.description`, text: f.description })));
    }
    // an HTTP source needs a default that is not "show" (options/http.js); every field starts hidden
    source.policy = answer.fields.length ? { default: "hide", fields: Object.fromEntries(answer.fields.map((f) => [f.name, "hide"])) } : { default: "hide" };
    note(
        answer.fields.length
            ? `Every field is hidden (sources.${id}.policy): set the ones a caller may see to "show", "values" or "summary".`
            : `The answer's fields are not known from the document: list the fields a caller may see in sources.${id}.policy.fields (pivotkit-server check-source ${id} prints them).`
    );

    /** @type {Record<string, any>} */
    const backendBlock = { url: server.url };
    if (security.auth) {
        backendBlock.auth = security.auth;
        const headerName = security.auth.header?.name;
        if (headerName && !headerName.startsWith(TODO_MARK)) {
            // the header the API key goes in is the document's choice
            review.push({ path: `httpSources.backends.${backend}.auth.header.name`, text: headerName });
        }
    }
    const config = { httpSources: { backends: Object.fromEntries([[backend, backendBlock]]) }, sources: Object.fromEntries([[id, source]]) };
    if (own(operation, "deprecated") === true) {
        note("The document marks this operation as deprecated.");
    }
    return { config, id, backend, todos: todoPaths(config), notes, review };
}

/**
 * The operation an operationId or "METHOD /path" names; throws OpenApiError when none or more than
 * one has the id.
 * @param {Record<string, any>} doc
 * @param {string} wanted
 * @param {Resolver} refs
 */
function findOperation(doc, wanted, refs) {
    const byPath = /^([A-Za-z]+)\s+(\/\S*)$/.exec(wanted.trim());
    const paths = ownObject(doc, "paths") ?? {};
    /** @type {Array<{ path: string, method: string, operation: Record<string, any>, pathItem: Record<string, any> }>} */
    const matches = [];
    /** @type {string[]} */
    const gets = [];
    for (const [path, value] of refs.entriesOf(paths)) {
        // a path item costs a node only when it is a reference to follow
        const pathItem = own(value, "$ref") === undefined ? value : refs.resolve(value, `paths ${shown(path)}`);
        for (const method of METHODS) {
            const operation = ownObject(pathItem, method);
            if (!operation) {
                continue;
            }
            const opId = own(operation, "operationId");
            if (method === "get" && gets.length < 31) {
                gets.push(typeof opId === "string" ? cleanText(opId, 80) : `"GET ${cleanText(path, 80)}"`);
            }
            if (byPath ? byPath[1].toLowerCase() === method && byPath[2] === path : opId === wanted) {
                matches.push({ path, method, operation, pathItem: /** @type {Record<string, any>} */ (pathItem) });
            }
        }
    }
    if (matches.length > 1) {
        throw new OpenApiError(`the document has ${matches.length} operations with the id ${shown(wanted)}; an operationId is unique (OpenAPI), so the document needs fixing first, or name the operation as "GET /path"`);
    }
    if (!matches.length) {
        const list = gets.slice(0, 30);
        throw new OpenApiError(`no operation ${byPath ? shown(wanted) : `with the id ${shown(wanted)}`}; ${list.length ? `the GET operations of the document (an operationId, else "GET /path"): ${list.join(", ")}${gets.length > list.length ? ", and more" : ""}` : "the document has no GET operation"}`);
    }
    return matches[0];
}
