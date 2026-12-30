// Generate the backend's address and sign-in from the operation's servers and security schemes.
import { ipBytes } from "pivotkit-node/net";
import { TODO_MARK } from "../options/base.js";
import { DOCS_SITE } from "../options/branding.js";
import { HEADER_NAME } from "../options/headers.js";
import { addressRefusal } from "../sources/fetch.js";
import { cleanText, docsRef, isObject, own, ownObject, shown } from "./common.js";

/** Names that are private by convention (RFC 6761, 6762, 8375 and common LAN suffixes). */
const PRIVATE_SUFFIX = /(^|\.)(localhost|local|lan|internal|intranet|corp|home|home\.arpa|localdomain)$/i;

/**
 * What a server's host is to the server's address rule: "private" (a loopback or private IP
 * address, a name that is private by convention, or a name of one label), "always" (an IP address
 * never connected to: link-local, unspecified, metadata), or null. No name is looked up.
 * @param {string} host  a URL's hostname
 * @returns {"private" | "always" | null}
 */
export function hostKind(host) {
    const bare = host.replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (ipBytes(bare)) {
        const rule = addressRefusal(bare, { allowPrivate: false });
        return rule === "always" || rule === "private" ? rule : null;
    }
    return PRIVATE_SUFFIX.test(bare) || !bare.includes(".") ? "private" : null;
}

/**
 * The backend's url as a TODO value naming what the document says.
 * @param {Record<string, any>} doc
 * @param {Record<string, any>} pathItem
 * @param {Record<string, any>} operation
 * @param {(note: string) => void} note
 */
export function serverOf(doc, pathItem, operation, note, documentUrl) {
    const servers = [own(operation, "servers"), own(pathItem, "servers"), own(doc, "servers")].find((s) => Array.isArray(s) && s.length) ?? [];
    const first = servers.find((s) => typeof own(s, "url") === "string");
    if (!first) {
        return { url: `${TODO_MARK}: https://... (the document names no server address)` };
    }
    if (servers.length > 1) {
        note(`The document names ${servers.length} server addresses; the first is shown in the backend's url.`);
    }
    const raw = String(first.url);
    let named = describedAddress(raw);
    /** @type {string | undefined} the host, where the address names one without variables */
    let host;
    if (raw.includes("{")) {
        // a template ("https://{region}.example.com/{base}"): its text as written, never through URL, which would encode the braces
        /** @type {Array<[string, any]>} */
        const variables = [];
        for (const key in ownObject(first, "variables") ?? {}) {
            if (variables.length >= 10) break;
            if (Object.hasOwn(first.variables, key)) variables.push([key, first.variables[key]]);
        }
        const defaults = variables
            .map(([name, v]) => `${cleanText(name, 40)}=${cleanText(String(own(v, "default") ?? "?"), 60)}`);
        note("The document's server address has variables in braces: write the address with your values.");
        named = `${named}${defaults.length ? ` (${defaults.join(", ")})` : ""}`;
    } else if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        host = URL.canParse(raw) ? new URL(raw).hostname : undefined;
    } else {
        // a relative address: relative to where the document was read from
        let resolved;
        try {
            resolved = documentUrl ? describedAddress(new URL(raw, documentUrl).href) : null;
        } catch {
            resolved = null;
        }
        named = resolved ? `the relative address ${named}, which is ${resolved} from the document's address` : `a relative address ${named}`;
        host = resolved && documentUrl && URL.canParse(raw, documentUrl) ? new URL(raw, documentUrl).hostname : undefined;
    }
    return { url: `${TODO_MARK}: https://... (the document names ${named}; check it)`, ...(host ? { host } : {}) };
}

/**
 * An address from the document as a TODO value names it: without a user name, password, query or
 * fragment, cleaned and short. A template with braces is shown as written (URL would encode them).
 * @param {string} text
 */
function describedAddress(text) {
    let shownText = cleanText(text, 300);
    if (!shownText.includes("{")) {
        try {
            const url = new URL(shownText);
            url.username = "";
            url.password = "";
            url.search = "";
            url.hash = "";
            return cleanText(url.href, 200) || "an empty address";
        } catch {
            // relative: below
        }
    }
    shownText = shownText.replace(/[?#].*$/, "").replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@]*@/i, "$1");
    return cleanText(shownText, 200) || "an empty address";
}

/** An OAuth scope token (RFC 6749, 3.3). */
const SCOPE_TOKEN = /^[\x21\x23-\x5b\x5d-\x7e]{1,128}$/;

/**
 * The headers a document's API key may not name: the connection's own, and those that would carry
 * the key somewhere else or make it something else (a cookie, the authorization, a browser's origin).
 * Such a name is left as a TODO for the operator.
 */
const UNFIT_HEADERS = /^(host|content-length|transfer-encoding|connection|te|trailer|upgrade|keep-alive|accept-encoding|proxy-.*|x-forwarded-.*|forwarded|cookie|set-cookie|authorization|origin|referer)$/i;

/** The most characters of the scope a generated client_credentials block asks for. */
const SCOPE_TEXT = 1000;

/**
 * Whole scopes up to SCOPE_TEXT characters, joined by spaces: never one cut in the middle.
 * @param {string[]} scopes
 * @param {(left: number) => void} cut  told how many were left out, if any
 */
function wholeScopes(scopes, cut) {
    const kept = [];
    for (const s of scopes) {
        if ([...kept, s].join(" ").length > SCOPE_TEXT) {
            cut(scopes.length - kept.length);
            break;
        }
        kept.push(s);
    }
    return kept.join(" ");
}

/**
 * The backend's sign-in as a skeleton with TODO values, from the operation's security requirement
 * (else the document's): an API key in a header or an HTTP bearer or basic scheme as a header from
 * a secret, OAuth client credentials as clientCredentials. Other schemes get a note.
 * @param {Record<string, any>} doc
 * @param {Record<string, any>} operation
 * @param {import("./resolver.js").Resolver} refs
 * @param {(note: string) => void} note
 * @returns {{ auth: Record<string, any> | null, queryNames: Set<string> }}
 */
export function securityOf(doc, operation, refs, note, docs = DOCS_SITE) {
    const requirements = Object.hasOwn(operation, "security") ? operation.security : own(doc, "security");
    const schemes = ownObject(ownObject(doc, "components"), "securitySchemes") ?? {};
    /** @type {Set<string>} */
    const queryNames = new Set();
    // every API key a scheme sends in the query: a credential, never a caller's parameter
    for (const [name, value] of refs.entriesOf(schemes, 100)) {
        const scheme = refs.resolve(value, `the security scheme ${shown(name)}`);
        if (own(scheme, "type") === "apiKey" && own(scheme, "in") === "query" && typeof own(scheme, "name") === "string") {
            queryNames.add(scheme.name.toLowerCase());
        }
    }
    if (!Array.isArray(requirements) || !requirements.length) {
        return { auth: null, queryNames };
    }
    // the first alternatives only, each with its first scheme names, every one counted
    const alternatives = requirements.slice(0, 20).map((r) => (isObject(r) ? refs.entriesOf(r, 5).map(([k]) => k) : null));
    if (alternatives.some((names) => names && !names.length)) {
        note("The document allows this operation without sign-in too; the backend's auth below is for when the API asks for it.");
    }
    /** @type {string[]} */
    const unsupported = [];
    for (const [i, requirement] of requirements.slice(0, 20).entries()) {
        const names = alternatives[i] ?? [];
        if (names.length !== 1) {
            if (names.length > 1) {
                unsupported.push(`${names.map((n) => cleanText(n, 40)).join(" and ")} together`);
            }
            continue;
        }
        const name = names[0];
        const scheme = Object.hasOwn(schemes, name) ? refs.resolve(schemes[name], `the security scheme ${shown(name)}`) : null;
        const auth = scheme ? authOf(scheme, requirement[name], name, unsupported, note) : null;
        if (auth) {
            if (unsupported.length) {
                note(`The document also names sign-ins pivotkit does not write for you: ${unsupported.join("; ")}.`);
            }
            return { auth, queryNames };
        }
    }
    note(`The document's sign-in is not one pivotkit writes for you (${unsupported.join("; ") || "a scheme it does not define"}): configure the backend's auth by hand${docsRef(docs, "http-auth")}; for each person's own access, use tokenExchange.`);
    return { auth: null, queryNames };
}

/**
 * One security scheme as a backend's auth skeleton, or null (and why, in unsupported).
 * @param {Record<string, any>} scheme
 * @param {unknown} scopes  the requirement's scopes
 * @param {string} name
 * @param {string[]} unsupported
 * @param {(note: string) => void} note
 */
function authOf(scheme, scopes, name, unsupported, note) {
    const type = own(scheme, "type");
    const label = cleanText(name, 40);
    const secret = (what) => ({ env: `${TODO_MARK}: the variable that holds ${what}` });
    if (type === "apiKey") {
        const where = own(scheme, "in");
        const header = own(scheme, "name");
        if (where !== "header") {
            unsupported.push(`${label}: an API key in the ${where === "query" ? "query" : where === "cookie" ? "cookie" : "request"}, while a backend's auth sends a header`);
            return null;
        }
        const usable = typeof header === "string" && HEADER_NAME.test(header) && !UNFIT_HEADERS.test(header);
        if (!usable) {
            note(`The security scheme ${shown(label)} sends its API key in the header ${shown(String(header ?? ""))}, which is not copied: write the header's name.`);
        }
        return { header: { name: usable ? header.toLowerCase() : `${TODO_MARK}: the header's name`, value: secret("the API key") } };
    }
    if (type === "http") {
        const kind = String(own(scheme, "scheme") ?? "").toLowerCase();
        if (kind === "bearer") {
            return { header: { prefix: "Bearer ", value: secret("the token") } };
        }
        if (kind === "basic") {
            return { header: { prefix: "Basic ", value: secret('the base64 of "user:password"') } };
        }
        unsupported.push(`${label}: HTTP ${cleanText(kind, 20) || "scheme"}`);
        return null;
    }
    if (type === "oauth2") {
        const flow = ownObject(ownObject(scheme, "flows"), "clientCredentials");
        if (!flow) {
            unsupported.push(`${label}: OAuth for people, not client credentials`);
            return null;
        }
        const tokenUrl = own(flow, "tokenUrl");
        /** @type {Record<string, any>} */
        const cc = {
            tokenUrl: `${TODO_MARK}: https://... (${typeof tokenUrl === "string" ? `the document names ${describedAddress(tokenUrl)}; check it` : "the document names no token address"})`,
            clientId: `${TODO_MARK}: the client id`,
            clientSecret: secret("the client secret")
        };
        const listed = Array.isArray(scopes) ? scopes.filter((s) => typeof s === "string" && SCOPE_TOKEN.test(s)) : [];
        // a scope starting with the placeholder word would make the whole value read as a TODO
        const wanted = listed.filter((s) => !s.toUpperCase().startsWith(TODO_MARK));
        if (wanted.length < listed.length) {
            note(`The security scheme ${shown(label)}: scopes starting with ${TODO_MARK} are left out; add the ones the API needs to scope.`);
        }
        const scope = wholeScopes(wanted, (left) => note(`The security scheme ${shown(label)}: ${left} of its scopes are left out, as scope holds at most ${SCOPE_TEXT} characters; keep the ones the API needs.`));
        if (scope) {
            cc.scope = scope;
        }
        return { clientCredentials: cc };
    }
    unsupported.push(`${label}: ${type === "openIdConnect" ? "OpenID Connect" : type === "mutualTLS" ? "mutual TLS" : cleanText(String(type ?? "no type"), 20)}`);
    return null;
}
