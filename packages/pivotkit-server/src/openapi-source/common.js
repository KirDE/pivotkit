// Bounds, errors and the shared rules for reading a document's properties and text.
import { CodedError } from "pivotkit-core/internal";
import { FIELD_DESCRIPTION_MAX } from "../options/base.js";
import { docsLink } from "../options/branding.js";

/**
 * The bounds on a document: 5 MiB, 10 s for a URL, nesting of the JSON text, a chain of references,
 * allOf within allOf, the nodes the whole run may visit, the fields taken from a row, the length of a source's title.
 */
export const OPENAPI_LIMITS = Object.freeze({ bytes: 5_242_880, timeMs: 10_000, nesting: 128, refChain: 32, allOfDepth: 8, nodes: 100_000, paths: 200_000, fields: 500, merged: 1000, title: 200, path: 2000 });

/**
 * A document or an operation that gives no source; the command exits 2 with the message.
 * @extends {CodedError<undefined, undefined>}
 */
export class OpenApiError extends CodedError {
    /** @param {string} message */
    constructor(message) {
        // no code: the runner's command prints the message
        super(undefined, message);
        this.name = "OpenApiError";
    }
}

/** @returns {value is Record<string, any>} */
export function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** An own property of an object, or undefined. */
export const own = (object, key) => (isObject(object) && Object.hasOwn(object, key) ? object[key] : undefined);

/** An own property that is an object, or undefined. */
export const ownObject = (object, key) => {
    const value = own(object, key);
    return isObject(value) ? value : undefined;
};

/** Names that are no plain key of an object in JavaScript; a document's name like these is skipped. */
export const UNSAFE_NAMES = new Set(["__proto__", "constructor", "prototype"]);

/** A terminal's escape sequence (CSI or OSC), which a text from the document loses whole. */
// eslint-disable-next-line no-control-regex
const ESCAPES = /\u001b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?)/g;

/** Characters a text from the document loses: control characters (C0, C1) and line or paragraph separators (as a space). */
const BREAKS = /[\p{Cc}\p{Zl}\p{Zp}]+/gu;

/** And the invisible format characters (bidi controls, zero-width spaces, Unicode tags), but the joiners ZWNJ and ZWJ a word or an emoji may need. */
const INVISIBLE = /(?![\u200c\u200d])\p{Cf}/gu;

/**
 * A text of the document as it may be shown: no terminal escape sequences, control characters and
 * separators as one space, no bidi controls or other invisible format characters, trimmed, at most `max` characters.
 * @param {unknown} text
 * @param {number} [max]
 */
export const cleanText = (text, max = FIELD_DESCRIPTION_MAX) =>
    String(text)
        .replace(ESCAPES, "")
        .replace(BREAKS, " ")
        .replace(INVISIBLE, "")
        .replace(/ {2,}/g, " ")
        .trim()
        .slice(0, max)
        .trim();

/** A name of the document in a message: cleaned, short, quoted. */
export const shown = (text) => JSON.stringify(cleanText(text, 80));

/** Whether a document's name may be a key of the block. */
export const plainName = (name) => typeof name === "string" && name.length > 0 && name.length <= 200 && !UNSAFE_NAMES.has(name) && cleanText(name, 200) === name;

/**
 * A section of the sources page under the documentation's base (branding.docsUrl, read with
 * --config), or null without documentation.
 * @param {string | null} docs  branding.js docsOf's
 * @param {string} anchor
 */
export const sourcesDocs = (docs, anchor) => docsLink(docs, `reference/sources/#${anchor}`);

/** A note's pointer to a section of the sources page: " (address)", or nothing without documentation. */
export const docsRef = (docs, anchor) => (docs === null ? "" : ` (${sourcesDocs(docs, anchor)})`);
