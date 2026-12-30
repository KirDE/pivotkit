// Read an OpenAPI document from a file or URL and parse its JSON.
import { open } from "node:fs/promises";
import { parseJson } from "../json-text.js";
import { GuardedFetchError, guardedFetch } from "../sources/fetch.js";
import { OPENAPI_LIMITS, OpenApiError, cleanText, isObject, shown } from "./common.js";

/**
 * The most nested arrays and objects in a JSON text, counted without parsing (strings skipped).
 * @param {string} text
 * @param {number} limit  stops counting above this
 */
function nestingOf(text, limit) {
    let depth = 0;
    let most = 0;
    let inString = false;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (inString) {
            if (c === 92) {
                i++;
            } else if (c === 34) {
                inString = false;
            }
        } else if (c === 34) {
            inString = true;
        } else if (c === 123 || c === 91) {
            depth++;
            if (depth > most) {
                most = depth;
                if (most > limit) {
                    return most;
                }
            }
        } else if (c === 125 || c === 93) {
            depth--;
        }
    }
    return most;
}

/**
 * Parses an OpenAPI document's text: JSON only (a YAML document is refused with how to convert it),
 * at most OPENAPI_LIMITS.bytes and OPENAPI_LIMITS.nesting deep, OpenAPI 3.0 or 3.1. Throws OpenApiError.
 * @param {string} text
 * @returns {Record<string, any>}
 */
export function readDocument(text) {
    const body = text.replace(/^\ufeff/, "");
    if (Buffer.byteLength(body) > OPENAPI_LIMITS.bytes) {
        throw new OpenApiError(`the document is larger than ${OPENAPI_LIMITS.bytes} bytes (5 MiB)`);
    }
    const start = body.trimStart();
    if (!start.startsWith("{")) {
        if (/^(?:---|%YAML|#|["']?[A-Za-z_$][\w$-]*["']?\s*:)/m.test(start)) {
            throw new OpenApiError("this looks like YAML; convert it to JSON first, then run again, for example: npx js-yaml openapi.yaml > openapi.json");
        }
        throw new OpenApiError("the document is not a JSON object (an OpenAPI document in JSON starts with {)");
    }
    if (nestingOf(body, OPENAPI_LIMITS.nesting) > OPENAPI_LIMITS.nesting) {
        throw new OpenApiError(`the document is nested deeper than ${OPENAPI_LIMITS.nesting} levels`);
    }
    const doc = parseJson(body, (problem) => new OpenApiError(`the document is ${problem}`));
    if (!isObject(doc)) {
        throw new OpenApiError("the document is not a JSON object");
    }
    if (Object.hasOwn(doc, "swagger")) {
        throw new OpenApiError("this is a Swagger 2.0 document; convert it to OpenAPI 3.0 or 3.1 first");
    }
    const version = Object.hasOwn(doc, "openapi") ? doc.openapi : undefined;
    if (typeof version !== "string" || !/^3\.[01](?:\.\d+)?(?:-[\w.]+)?$/.test(version)) {
        throw new OpenApiError(`the document is not OpenAPI 3.0 or 3.1 (its "openapi" is ${version === undefined ? "missing" : shown(String(version))})`);
    }
    return doc;
}

/**
 * Reads a document from a file, at most OPENAPI_LIMITS.bytes (read from the open file, never trusting
 * its size), or from an https:// URL through guardedFetch (no credentials, OPENAPI_LIMITS.timeMs).
 * @param {string} target
 * @param {{ fetch?: typeof guardedFetch }} [means]
 * @returns {Promise<string>}
 */
export async function loadDocumentText(target, means = {}) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) {
        let url;
        try {
            url = new URL(target);
        } catch {
            throw new OpenApiError("not an address");
        }
        // named without its query, which may hold a key
        const where = cleanText(`${url.protocol}//${url.host}${url.pathname}`, 300);
        let response;
        try {
            // the operator's own command on the operator's machine: an intranet document may be read
            response = await (means.fetch ?? guardedFetch)(url, { method: "GET", headers: { accept: "application/json" }, maxBytes: OPENAPI_LIMITS.bytes, timeMs: OPENAPI_LIMITS.timeMs, allowPrivate: true });
        } catch (e) {
            if (e instanceof GuardedFetchError) {
                throw new OpenApiError(`${where}: ${e.code === "TOO_LARGE" ? `the document is larger than ${OPENAPI_LIMITS.bytes} bytes (5 MiB)` : cleanText(e.message, 200)}${e.code === "NOT_HTTPS" || e.code === "REFUSED_ADDRESS" || e.code === "IP_LITERAL" ? "; download the document and pass the file instead" : ""}`);
            }
            throw e;
        }
        if (response.status !== 200) {
            throw new OpenApiError(`${where} answered ${response.status}`);
        }
        try {
            return new TextDecoder("utf-8", { fatal: true }).decode(response.body);
        } catch {
            throw new OpenApiError(`${where}: the document is not UTF-8 text`);
        }
    }
    let handle;
    try {
        handle = await open(target, "r");
    } catch (e) {
        throw new OpenApiError(`cannot read ${JSON.stringify(cleanText(target, 300))}: ${/** @type {any} */ (e).code ?? "error"}`);
    }
    try {
        const buffer = Buffer.alloc(OPENAPI_LIMITS.bytes + 1);
        let length = 0;
        for (;;) {
            const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
            if (bytesRead === 0) {
                break;
            }
            length += bytesRead;
            if (length > OPENAPI_LIMITS.bytes) {
                throw new OpenApiError(`the document is larger than ${OPENAPI_LIMITS.bytes} bytes (5 MiB)`);
            }
        }
        try {
            return new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length));
        } catch {
            throw new OpenApiError("the document is not UTF-8 text");
        }
    } catch (e) {
        if (e instanceof OpenApiError) {
            throw e;
        }
        throw new OpenApiError(`cannot read ${JSON.stringify(cleanText(target, 300))}: ${/** @type {any} */ (e).code ?? "error"}`);
    } finally {
        await handle.close();
    }
}
