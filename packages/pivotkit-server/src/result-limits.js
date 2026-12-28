/*
 * The limits of pivotkit-core and pivotkit-report as a caller reads them. Such a limit's message has
 * numbers. Of a limit the filtered result runs into, they tell how large that result is, so for a
 * source with a field that is not shown they would tell how many rows hold a value. Of a limit of
 * loading the data, they tell how large the source is, or what the caller's params gave.
 */

import { LIMITS } from "pivotkit-core";
import { OperationError } from "pivotkit-report/operations";

/** The limits of the operator's template: neither the data nor a view is in their numbers. */
const TEMPLATE_LIMITS = new Set(["template", "templateNesting"]);

/** The limits of loading the source's data, which no view changes. Any other is the result's. */
const LOAD_LIMITS = new Set(["rows", "columns", "importCells", "textLength", "repeatedText", "fileBytes", "archiveEntries", "unpackedBytes"]);

/** What a caller can do about a limit that names no setting. */
const SHEET_TEXTS = Object.freeze({
    xlsxColumns: "the report has too many columns for an Excel sheet: filter more, put fewer fields on Columns, or render csv",
    xlsxRows: "the report has too many rows for an Excel sheet: filter more, put fewer fields on Rows, or render csv"
});

/**
 * The limit an error is about, as pivotkit-core's `details` say it; "" for one that did not say its name.
 * @typedef {{ limit: string, value?: number, max?: number }} Exceeded
 */

/**
 * An OperationError that knows which of core's or report's limits it is about. The worker sends
 * `exceeded` with its error, so the main thread can both hide the numbers and name the setting.
 * @param {string} code
 * @param {string} message
 * @param {Exceeded} [exceeded]  undefined: an error about no such limit
 */
export const limitedError = (code, message, exceeded) => Object.assign(new OperationError(/** @type {any} */ (code), message), exceeded ? { exceeded } : {});

/**
 * The limit of core or report an error is about, undefined for none. An OperationError without one
 * has a text of its own; any other LIMIT_EXCEEDED is one of theirs, straight from an operation or a render.
 * @param {any} error
 * @returns {Exceeded | undefined}
 */
export function exceededOf(error) {
    if (error?.code !== "LIMIT_EXCEEDED") {
        return undefined;
    }
    return error.exceeded ?? (error instanceof OperationError ? undefined : { ...error.details, limit: String(error.details?.limit ?? "") });
}

/** A server check that knows the setting but has no result size to hide. */
export const settingError = (limit, message) => Object.assign(new OperationError("LIMIT_EXCEEDED", message), limit ? { limit } : {});

/** Only known settings and the two words in operations.md belong on a request or call line. */
const LOG_LIMITS = new Set([...Object.keys(LIMITS).map((key) => `limits.${key}`), "compute.memoryMb", "compute.queueMs", "source", "pattern", "mcp.data.rows", "mcp.data.cells", "mcp.data.bytes", "policy.inline.cells", "policy.inline.bytes"]);

/**
 * The setting a request or call ran into. The rows route names its own limits on the line (records.js).
 * @param {unknown} error
 * @returns {string | undefined}
 */
export function limitOf(error) {
    if (!(error instanceof OperationError) || (error.code !== "LIMIT_EXCEEDED" && error.code !== "BUSY")) {
        return undefined;
    }
    const key = exceededOf(error)?.limit;
    const limit = typeof key === "string" ? `limits.${key}` : /** @type {any} */ (error).limit;
    return LOG_LIMITS.has(limit) ? limit : undefined;
}

/**
 * An error as a caller of this policy may read it: a limit whose numbers tell the size of something
 * the policy keeps back becomes an OperationError that says what to do, without them. Any other error
 * is returned as it is. The numbers stay where every field is shown, and rows and counts too. A hidden
 * field is not in the data and cannot be filtered by, so beside shown ones it changes nothing, except
 * where the load can depend on the caller: a parameter may filter by it.
 * @param {any} error  an operation's or a render's (their PivotkitError too)
 * @param {import("./policy.js").Policy} policy  the caller's (resolvePolicy)
 * @param {{ fixedLoad?: boolean }} [options]  fixedLoad: true where nothing the caller sends (a parameter) changes which data is loaded; default false
 * @returns {any}
 */
export function withoutResultSize(error, policy, { fixedLoad = false } = {}) {
    const exceeded = exceededOf(error);
    if (!exceeded || TEMPLATE_LIMITS.has(exceeded.limit)) {
        return error;
    }
    const { limit } = exceeded;
    const sizesShown = policy.rows !== false && policy.counts !== false;
    const fieldsShown = [policy.default, ...policy.fields.values()].every((level) => level === "show" || (level === "hide" && fixedLoad));
    if (sizesShown && (fieldsShown || (fixedLoad && LOAD_LIMITS.has(limit)))) {
        return error;
    }
    if (Object.hasOwn(SHEET_TEXTS, limit)) {
        return new OperationError("LIMIT_EXCEEDED", SHEET_TEXTS[/** @type {keyof typeof SHEET_TEXTS} */ (limit)]);
    }
    const setting = Object.hasOwn(LIMITS, limit) ? `limits.${limit}` : undefined;
    const name = setting ? ` (${setting})` : "";
    return settingError(setting, LOAD_LIMITS.has(limit) ? `the source's data is over a limit of the server${name}: ask for less with the source's params, or tell the operator` : `the report is over a limit of the server${name}: filter more or make the view smaller`);
}
