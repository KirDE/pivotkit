/*
 * Sign-in to an HTTP source's backend. The options fragment (http.js) uses the same keys and
 * checks for a source's own sign-in and for the one shared by a backend's sources.
 */

import { createHash } from "node:crypto";
import { issuerRulesOf, issuersOf } from "../issuer.js";
import { canonicalJson } from "../sources/keys.js";
import { HEADER_NAME, connectionHeader } from "./headers.js";
import { tokenUrlOf } from "./http-address.js";
import { ConfigError, SECRET_REF } from "./shared.js";

/**
 * @typedef {{ env: string } | { file: string }} SecretRef
 * @typedef {object} BackendAuthOptions  exactly one of header, clientCredentials, tokenExchange
 * @property {{ name?: string, prefix?: string, value: SecretRef }} [header]  a static header from a secret
 * @property {{ tokenUrl: string, clientId: string, clientSecret?: SecretRef, assertion?: SecretRef, scope?: string, audience?: string, resource?: string, intranet?: boolean }} [clientCredentials]
 * @property {{ issuer?: string, tokenUrl?: string, clientId: string, clientSecret: SecretRef, audience?: string, resource?: string, scope?: string, maxAgeSeconds?: number, intranet?: boolean }} [tokenExchange]  issuer: whose people's tokens it exchanges (exchangeIssuerOf)
 */

/** The defaults of a backend's sign-in. */
export const AUTH_DEFAULTS = Object.freeze({ headerName: "authorization", maxAgeSeconds: 300, maxAgeMax: 86_400 });

/** A backend's sign-in (http.auth, httpSources.backends.<name>.auth): its keys; backendAuthOf checks the rest. */
export const AUTH = {
    object: {
        header: { object: { name: "string", prefix: "string", value: SECRET_REF } },
        clientCredentials: { object: { tokenUrl: "string", clientId: "string", clientSecret: SECRET_REF, assertion: SECRET_REF, scope: "string", audience: "string", resource: "string", intranet: "boolean" } },
        tokenExchange: { object: { issuer: "string", tokenUrl: "string", clientId: "string", clientSecret: SECRET_REF, audience: "string", resource: "string", scope: "string", maxAgeSeconds: "integer", intranet: "boolean" } }
    }
};

/**
 * A backend's sign-in as sources/auth.js uses it, checked and compiled once. `hash` names the
 * settings (never a secret: the references only) for the token cache; `at` is where it is configured,
 * for messages.
 * @typedef {{ kind: "header", at: string, hash: string, name: string, prefix: string, value: SecretRef, baseDir: string | undefined }
 *   | { kind: "clientCredentials", at: string, hash: string, tokenUrl: string, clientId: string, clientSecret: SecretRef | null, assertion: SecretRef | null, scope: string | null, audience: string | null, resource: string | null, intranet: boolean, allowIpLiterals: boolean, baseDir: string | undefined }
 *   | { kind: "tokenExchange", at: string, hash: string, tokenUrl: string | null, issuer: string, issuerRules: import("../issuer.js").IssuerRules, clientId: string, clientSecret: SecretRef, scope: string | null, audience: string | null, resource: string | null, maxAgeSeconds: number, intranet: boolean, allowIpLiterals: boolean, baseDir: string | undefined }} BackendAuth
 */

/** A text of the sign-in's settings (a client id, a scope): no control characters, at most `max`. */
const plainText = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && !/\p{Cc}/u.test(value);

/**
 * Checks and compiles a backend's sign-in (http.auth or httpSources.backends.<name>.auth); throws
 * ConfigError. The keys themselves (and each secret reference) were checked by the options' schema.
 * @param {import("../config.js").ServerOptions} options
 * @param {BackendAuthOptions} auth
 * @param {string} at  where it is configured
 * @param {Record<string, string>} headers  the static headers the requests carry (names in lower case)
 * @returns {BackendAuth}
 */
export function backendAuthOf(options, auth, at, headers) {
    const kinds = ["header", "clientCredentials", "tokenExchange"].filter((k) => /** @type {any} */ (auth)[k] !== undefined);
    if (kinds.length !== 1) {
        throw new ConfigError(`${at}: exactly one of header, clientCredentials or tokenExchange`);
    }
    const kind = kinds[0];
    const allowIpLiterals = options.httpSources?.allowIpLiterals === true;
    const hash = createHash("sha256").update(canonicalJson([at, options.baseDir ?? null, auth])).digest("base64url");
    const common = { at: `${at}.${kind}`, hash, baseDir: options.baseDir };
    const texts = (given, keys) => {
        for (const key of keys) {
            if (given[key] !== undefined && !plainText(given[key], 1000)) {
                throw new ConfigError(`${at}.${kind}.${key}: a text of at most 1000 characters without control characters`);
            }
        }
        if (given.resource !== undefined && !URL.canParse(given.resource)) {
            throw new ConfigError(`${at}.${kind}.resource: an absolute URI (RFC 8707), such as https://api.example.com/`);
        }
    };
    if (kind === "header") {
        return headerAuth();
    }
    if (kind === "clientCredentials") {
        return clientCredentials();
    }
    return tokenExchange();

    function headerAuth() {
        const h = /** @type {NonNullable<BackendAuthOptions["header"]>} */ (auth.header);
        const name = (h.name ?? AUTH_DEFAULTS.headerName).toLowerCase();
        if (!HEADER_NAME.test(name) || connectionHeader(name)) {
            throw new ConfigError(`${at}.header.name: a header's name that the connection does not set itself (such as authorization or x-api-key)`);
        }
        if (Object.hasOwn(headers, name)) {
            throw new ConfigError(`${at}.header.name: ${name} is also a static header (http.headers); a request carries it once`);
        }
        if (h.prefix !== undefined && !/^[\x20-\x7e]{0,100}$/.test(h.prefix)) {
            throw new ConfigError(`${at}.header.prefix: printable ASCII, at most 100 characters (such as "Bearer ")`);
        }
        if (h.value === undefined) {
            throw new ConfigError(`${at}.header.value: the secret reference, { "env": "NAME" } or { "file": "path" }`);
        }
        return Object.freeze({ ...common, kind: /** @type {const} */ ("header"), name, prefix: h.prefix ?? "", value: h.value });
    }

    function clientCredentials() {
        const c = /** @type {NonNullable<BackendAuthOptions["clientCredentials"]>} */ (auth.clientCredentials);
        if (typeof c.tokenUrl !== "string") {
            throw new ConfigError(`${at}.clientCredentials.tokenUrl: the token endpoint's https:// address`);
        }
        if (!plainText(c.clientId, 200)) {
            throw new ConfigError(`${at}.clientCredentials.clientId: the client's id, a text of at most 200 characters`);
        }
        if ((c.clientSecret === undefined) === (c.assertion === undefined)) {
            throw new ConfigError(`${at}.clientCredentials: either clientSecret or assertion (a JWT such as a Kubernetes service account token), as a secret reference`);
        }
        texts(c, ["scope", "audience", "resource"]);
        return Object.freeze({ ...common, kind: /** @type {const} */ ("clientCredentials"), tokenUrl: tokenUrlOf(c.tokenUrl, `${at}.clientCredentials.tokenUrl`, allowIpLiterals), clientId: c.clientId, clientSecret: c.clientSecret ?? null, assertion: c.assertion ?? null, scope: c.scope ?? null, audience: c.audience ?? null, resource: c.resource ?? null, intranet: c.intranet === true, allowIpLiterals });
    }

    function tokenExchange() {
        const x = /** @type {NonNullable<BackendAuthOptions["tokenExchange"]>} */ (auth.tokenExchange);
        if (options.auth?.mode !== "oauth") {
            throw new ConfigError(`${at}.tokenExchange: needs auth.mode "oauth": the token exchange is made with the signed-in person's token`);
        }
        if (!plainText(x.clientId, 200)) {
            throw new ConfigError(`${at}.tokenExchange.clientId: pivotkit's client id at the token endpoint, a text of at most 200 characters`);
        }
        if (x.clientSecret === undefined) {
            throw new ConfigError(`${at}.tokenExchange.clientSecret: the client's secret, as a secret reference (only a confidential client may exchange tokens)`);
        }
        if (x.audience === undefined && x.resource === undefined) {
            throw new ConfigError(`${at}.tokenExchange: audience or resource names the backend the exchanged token is for`);
        }
        texts(x, ["scope", "audience", "resource"]);
        if (x.maxAgeSeconds !== undefined && (x.maxAgeSeconds < 1 || x.maxAgeSeconds > AUTH_DEFAULTS.maxAgeMax)) {
            throw new ConfigError(`${at}.tokenExchange.maxAgeSeconds: 1 to ${AUTH_DEFAULTS.maxAgeMax}`);
        }
        return Object.freeze({
            ...common,
            kind: /** @type {const} */ ("tokenExchange"),
            tokenUrl: x.tokenUrl !== undefined ? tokenUrlOf(x.tokenUrl, `${at}.tokenExchange.tokenUrl`, allowIpLiterals) : null,
            issuer: exchangeIssuerOf(options, x, `${at}.tokenExchange.issuer`),
            // the issuer's metadata (its default token endpoint) is read under the issuers' rules (issuer.js)
            issuerRules: issuerRulesOf(options),
            clientId: x.clientId,
            clientSecret: x.clientSecret,
            scope: x.scope ?? null,
            audience: x.audience ?? null,
            resource: x.resource ?? null,
            maxAgeSeconds: x.maxAgeSeconds ?? AUTH_DEFAULTS.maxAgeSeconds,
            intranet: x.intranet === true,
            allowIpLiterals
        });
    }
}

/**
 * The issuer whose people's tokens a token exchange sends to its token endpoint: tokenExchange.issuer,
 * which must be one of the server's issuers exactly, else the server's only issuer. With more than
 * one issuer it must be written: a client id and secret belong to one token endpoint, and a person's
 * token never goes to another issuer's. Throws ConfigError.
 * @param {import("../config.js").ServerOptions} options
 * @param {{ issuer?: string }} exchange  tokenExchange
 * @param {string} at  tokenExchange.issuer's place, for messages
 * @returns {string}
 */
export function exchangeIssuerOf(options, exchange, at) {
    const issuers = issuersOf(options).map((e) => e.issuer);
    if (exchange.issuer !== undefined && !issuers.includes(exchange.issuer)) {
        throw new ConfigError(`${at}: ${JSON.stringify(exchange.issuer.slice(0, 200))} is not one of the server's issuers (${issuers.join(", ")}); write it exactly as there`);
    }
    // with auth.mode "oauth" there is at least one issuer: options/issuer.js runs before this fragment
    if (exchange.issuer === undefined && issuers.length > 1) {
        throw new ConfigError(`${at}: the server accepts tokens of ${issuers.length} issuers; name the one whose people's tokens this exchange sends to its token endpoint (${issuers.join(", ")})`);
    }
    return exchange.issuer ?? issuers[0] ?? "";
}
