import { TODO_MARK } from "../options/base.js";
import { OPENAPI_LIMITS, cleanText, own, ownObject, plainName, shown } from "./common.js";
import { pointerTo, typeOf } from "./resolver.js";

/**
 * Where the rows are and the row's fields, from the operation's 2xx answer.
 * @param {Record<string, any>} operation
 * @param {import("./resolver.js").Resolver} refs
 * @param {(note: string) => void} note
 * @param {string} id
 * @returns {{ format: "json" | "csv", rows: string, fields: Array<{ name: string, description: string }>, asOf?: string }}
 */
export function answerOf(operation, refs, note, id) {
    const todoRows = `${TODO_MARK}: JSON Pointer to the rows`;
    const responses = ownObject(operation, "responses") ?? {};
    const codes = refs.entriesOf(responses, 100).map(([c]) => c).filter((c) => /^2(\d\d|XX)$/i.test(c));
    codes.sort((a, b) => (a === "200" ? -1 : b === "200" ? 1 : a.localeCompare(b)));
    const response = codes.length ? refs.resolve(responses[codes[0]], `the answer ${codes[0]}`) : null;
    const content = ownObject(response, "content") ?? {};
    const types = refs.entriesOf(content, 100).map(([t]) => t);
    const json = types.find((t) => /^application\/json\s*(;|$)/i.test(t)) ?? types.find((t) => /^application\/[\w.-]*\+json\s*(;|$)/i.test(t));
    if (!json) {
        if (types.some((t) => /^text\/csv\s*(;|$)/i.test(t))) {
            note("The answer is CSV: the whole body is the table (http.format csv).");
            return { format: "csv", rows: "", fields: [] };
        }
        note(`The document gives no JSON answer for this operation: set sources.${id}.http.rows to where the rows are (pivotkit-server check-source ${id} prints the body's keys).`);
        return { format: "json", rows: todoRows, fields: [] };
    }
    const body = refs.schema(own(content[json], "schema"), "the answer's schema");
    let rows = todoRows;
    /** @type {string | undefined} */
    let asOf;
    /** @type {Record<string, any> | null} */
    let row = null;
    if (typeOf(body) === "array") {
        rows = "";
        row = refs.schema(own(body, "items"), "the rows' schema");
    } else if (typeOf(body) === "object") {
        const properties = Object.fromEntries(refs.entriesOf(ownObject(body, "properties"), OPENAPI_LIMITS.merged));
        const lists = Object.keys(properties).filter((name) => plainName(name) && typeOf(refs.schema(properties[name], `the answer's property ${shown(name)}`)) === "array");
        asOf = asOfOf(properties, refs, note, id);
        if (lists.length === 1) {
            rows = pointerTo(lists[0]);
            row = refs.schema(own(refs.schema(properties[lists[0]], "the rows' schema"), "items"), "the rows' schema");
        } else {
            note(lists.length ? `The answer has ${lists.length} lists (${lists.map((l) => cleanText(l, 40)).join(", ")}): set sources.${id}.http.rows to the one with the rows.` : `The answer's schema has no list: set sources.${id}.http.rows to where the rows are.`);
        }
    } else {
        note(`The answer's schema is not a list or an object pivotkit can read: set sources.${id}.http.rows to where the rows are.`);
    }
    /** @type {Array<{ name: string, description: string }>} */
    const fields = [];
    /** @type {string[]} */
    const skipped = [];
    for (const [name, value] of refs.entriesOf(ownObject(row, "properties"), OPENAPI_LIMITS.merged)) {
        if (!plainName(name)) {
            skipped.push(name);
            continue;
        }
        if (fields.length >= OPENAPI_LIMITS.fields) {
            note(`Only the first ${OPENAPI_LIMITS.fields} of the row's properties are listed.`);
            break;
        }
        const property = refs.schema(value, `the row's property ${shown(name)}`);
        const text = own(property, "description") ?? own(value, "description");
        fields.push({ name, description: typeof text === "string" ? cleanText(text) : "" });
    }
    if (skipped.length) {
        note(`Skipped the row's ${skipped.length === 1 ? "property" : `${skipped.length} properties`} ${skipped.slice(0, 5).map(shown).join(", ")}${skipped.length > 5 ? ", ..." : ""}: a name that cannot be a key of the configuration.`);
    }
    if (row && typeOf(row) !== "object") {
        note("The rows are not objects with named properties: check what the backend sends with check-source.");
    }
    return { format: "json", rows, fields, ...(asOf ? { asOf } : {}) };
}

/** A property name that reads as the time of an answer ("generatedAt", "last_updated", "timestamp"). */
const TIME_NAME = /^(generated|updated|modified|created|last_?modified|last_?updated|as_?of|data_?as_?of|snapshot|timestamp)(_?at|_?on|_?time)?$/i;

/**
 * The asOf pointer of an answer's body: its one property in date-time format, else its one
 * property whose name reads as a time (a text, or a number: epoch seconds); a list is rows, not the
 * answer's time. Two of a kind: none, and a note names them.
 * @param {Record<string, any>} properties  the body's
 * @param {import("./resolver.js").Resolver} refs
 * @param {(note: string) => void} note
 * @param {string} id
 * @returns {string | undefined}
 */
function asOfOf(properties, refs, note, id) {
    const dated = [];
    const named = [];
    for (const [name, value] of Object.entries(properties)) {
        // a list (the rows) has the type "array", which the checks below never take
        if (!plainName(name)) {
            continue;
        }
        const schema = refs.schema(value, `the answer's property ${shown(name)}`);
        const type = typeOf(schema);
        if (type === "string" && own(schema, "format") === "date-time") {
            dated.push(name);
        } else if ((type === "string" || type === "integer" || type === "number") && TIME_NAME.test(name)) {
            named.push(name);
        }
    }
    const tier = dated.length ? dated : named;
    if (tier.length === 1) {
        note(`The answer's ${cleanText(tier[0], 40)} looks like the time of the data: sources.${id}.http.asOf is ${pointerTo(tier[0])} (the results' dataAsOf); remove it if it is not.`);
        return pointerTo(tier[0]);
    }
    if (tier.length > 1) {
        note(`The answer has ${tier.length} time fields (${tier.slice(0, 5).map((n) => cleanText(n, 40)).join(", ")}): set sources.${id}.http.asOf to the one that says when the data is from.`);
    }
    return undefined;
}
