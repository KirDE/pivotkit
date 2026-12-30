import { OPENAPI_LIMITS, OpenApiError, isObject, own, ownObject, shown } from "./common.js";

/**
 * Resolves the document's local references, with a chain limit and one node budget for the run.
 * A reference that is not local ("#/...") is never followed: it resolves to null and a note says why.
 */
export class Resolver {
    /**
     * @param {Record<string, any>} doc
     * @param {(note: string) => void} note
     * @param {number} [budget]  the nodes this resolver may visit
     */
    constructor(doc, note, budget = OPENAPI_LIMITS.nodes) {
        this.doc = doc;
        this.note = note;
        this.nodes = 0;
        this.budget = budget;
        /**
         * Each schema object merged once per depth, however often it is referenced: the depth is part
         * of the key because allOfDepth cuts a schema merged deep down shorter than at the top.
         * @type {WeakMap<object, Map<number, Record<string, any> | null>>}
         */
        this.merged = new WeakMap();
        /** @type {Set<string>} references already noted, so one is noted once */
        this.noted = new Set();
    }

    /** Counts a visited node; throws OpenApiError over the budget. */
    visit() {
        this.nodes++;
        if (this.nodes > this.budget) {
            throw new OpenApiError(`the document's references expand to more than ${this.budget} nodes; it may be built to exhaust whoever reads it`);
        }
    }

    /**
     * A node with its references followed, or null (a remote, broken or circular reference).
     * @param {unknown} node
     * @param {string} where  what the node is, for a note
     * @returns {Record<string, any> | null}
     */
    resolve(node, where) {
        /** @type {string[]} */
        const chain = [];
        let current = node;
        for (;;) {
            this.visit();
            if (!isObject(current)) {
                return null;
            }
            const ref = own(current, "$ref");
            if (ref === undefined) {
                return current;
            }
            if (typeof ref !== "string") {
                return this.refused(where, "a $ref that is not a text");
            }
            if (!ref.startsWith("#/") && ref !== "#") {
                return this.refused(where, `the reference ${shown(ref)} is not local to the document; remote and file references are never fetched`);
            }
            if (chain.includes(ref)) {
                return this.refused(where, `the reference ${shown(ref)} is circular`);
            }
            if (chain.length >= OPENAPI_LIMITS.refChain) {
                return this.refused(where, `the references chain more than ${OPENAPI_LIMITS.refChain} times`);
            }
            chain.push(ref);
            current = this.pointer(ref);
            if (current === undefined) {
                return this.refused(where, `the reference ${shown(ref)} points at nothing in the document`);
            }
        }
    }

    /**
     * The value a local reference points at, read with own properties only; undefined when none.
     * @param {string} ref  "#/components/schemas/Vm"
     */
    pointer(ref) {
        let value = this.doc;
        for (const raw of ref === "#" ? [] : ref.slice(2).split("/")) {
            let key;
            try {
                key = decodeURIComponent(raw);
            } catch {
                return undefined;
            }
            key = key.replace(/~1/g, "/").replace(/~0/g, "~");
            this.visit();
            if (Array.isArray(value) && /^(0|[1-9]\d{0,8})$/.test(key) && Number(key) < value.length) {
                value = value[Number(key)];
            } else if (isObject(value) && Object.hasOwn(value, key)) {
                value = value[key];
            } else {
                return undefined;
            }
        }
        return value;
    }

    /**
     * An object's own entries, each counted against the budget; at most `max` (the rest are not read).
     * @param {Record<string, any> | undefined} object
     * @param {number} [max]
     * @returns {Array<[string, any]>}
     */
    entriesOf(object, max = Infinity) {
        if (!object) {
            return [];
        }
        /** @type {Array<[string, any]>} */
        const out = [];
        for (const key in object) {
            if (out.length >= max) {
                break;
            }
            if (Object.hasOwn(object, key)) {
                this.visit();
                out.push([key, object[key]]);
            }
        }
        return out;
    }

    /** A note for a reference not followed; null. */
    refused(where, why) {
        const text = `${where.charAt(0).toUpperCase()}${where.slice(1)}: ${why}.`;
        if (!this.noted.has(text)) {
            this.noted.add(text);
            this.note(text);
        }
        return null;
    }

    /**
     * A schema with its references followed and the properties of an allOf merged in (one level of
     * allOf per step, each followed again), or null.
     * @param {unknown} node
     * @param {string} where
     * @param {number} [depth]
     * @returns {Record<string, any> | null}
     */
    schema(node, where, depth = 0) {
        const schema = this.resolve(node, where);
        const parts = own(schema, "allOf");
        if (!schema || !Array.isArray(parts)) {
            return schema;
        }
        const byDepth = this.merged.get(schema) ?? new Map();
        this.merged.set(schema, byDepth);
        if (byDepth.has(depth)) {
            return /** @type {Record<string, any> | null} */ (byDepth.get(depth));
        }
        if (depth >= OPENAPI_LIMITS.allOfDepth) {
            return this.refused(where, `allOf is nested more than ${OPENAPI_LIMITS.allOfDepth} levels deep`);
        }
        /** @type {Array<[string, any]>} */
        const properties = this.entriesOf(ownObject(schema, "properties"));
        /** @type {Record<string, unknown>} the first part's items and description the schema lacks */
        const taken = {};
        let type = own(schema, "type");
        for (const part of parts.slice(0, OPENAPI_LIMITS.merged)) {
            // each part costs a node, and its properties one each: a wide or repeated allOf cannot multiply work for free
            this.visit();
            if (properties.length >= OPENAPI_LIMITS.merged) {
                this.refused(where, `allOf merges more than ${OPENAPI_LIMITS.merged} properties; the rest are left out`);
                break;
            }
            const inner = this.schema(part, where, depth + 1);
            if (!inner) {
                continue;
            }
            properties.push(...this.entriesOf(ownObject(inner, "properties"), OPENAPI_LIMITS.merged - properties.length));
            type ??= own(inner, "type");
            for (const key of ["items", "description"]) {
                if (!Object.hasOwn(schema, key) && Object.hasOwn(inner, key)) {
                    taken[key] ??= inner[key];
                }
            }
        }
        // only the keys the generator reads are copied: a schema's other keys (thousands of x- keys) cost nothing
        /** @type {Record<string, any>} */
        const merged = Object.fromEntries(MERGED_KEYS.filter((k) => Object.hasOwn(schema, k)).map((k) => [k, schema[k]]));
        merged.properties = Object.fromEntries(properties);
        Object.assign(merged, taken);
        if (type !== undefined) {
            merged.type = type;
        }
        byDepth.set(depth, merged);
        return merged;
    }
}

/**
 * A schema's one type: "string", "integer", "number", "boolean", "array", "object", or null (none,
 * or more than one besides "null", as OpenAPI 3.1 writes a nullable value).
 * @param {Record<string, any> | null} schema
 */
export function typeOf(schema) {
    const type = own(schema, "type");
    const types = (Array.isArray(type) ? type : [type]).filter((t) => t !== "null" && t !== undefined);
    if (types.length === 1 && typeof types[0] === "string") {
        return types[0];
    }
    if (types.length === 0 && (isObject(own(schema, "items")) || own(schema, "items") === true)) {
        return "array";
    }
    if (types.length === 0 && isObject(own(schema, "properties"))) {
        return "object";
    }
    return null;
}

/** The keys of a schema the generator reads, the only ones a merged allOf carries. */
const MERGED_KEYS = Object.freeze(["type", "items", "description", "title", "enum", "format", "example", "examples", "pattern", "minLength", "maxLength", "minimum", "maximum"]);

/** A JSON Pointer to one key ("/items"). */
export const pointerTo = (key) => `/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
