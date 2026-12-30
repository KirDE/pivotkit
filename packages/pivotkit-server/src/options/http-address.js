/*
 * HTTPS addresses in the HTTP source options. A backend gives the prefix of a source's URL
 * template. A token endpoint has its own address rules and diagnostics.
 */

import { compileTemplate } from "../sources/template.js";
import { ConfigError } from "./shared.js";

/**
 * Checks the fixed address of a named backend before any source adds its path.
 * @param {import("../config.js").ServerOptions} options
 * @param {import("./http.js").HttpBackendOptions} backend
 * @param {string} at  where the backend is configured
 */
export function checkBackendUrl(options, backend, at) {
    if (typeof backend.url !== "string") {
        throw new ConfigError(`${at}.url: the backend's https:// address (and path prefix)`);
    }
    if (/[{}]/.test(backend.url)) {
        throw new ConfigError(`${at}.url: no expressions in a backend's url; they go into a source's http.path`);
    }
    try {
        compileTemplate(backend.url, undefined, undefined, { allowIpLiterals: options.httpSources?.allowIpLiterals === true });
    } catch (e) {
        throw new ConfigError(`${at}.url: ${/** @type {Error} */ (e).message}`);
    }
}

/**
 * Checks a token endpoint's address: https://, no user name or password, no fragment, an IP
 * address only with httpSources.allowIpLiterals. Throws ConfigError.
 * @param {string} text
 * @param {string} at
 * @param {boolean} allowIpLiterals
 */
export function tokenUrlOf(text, at, allowIpLiterals) {
    let url;
    try {
        url = new URL(text);
    } catch {
        throw new ConfigError(`${at}: an https:// address`);
    }
    if (url.protocol !== "https:") {
        throw new ConfigError(`${at}: must start with https:// (the token endpoint gets the client's secret)`);
    }
    if (url.username || url.password || url.hash) {
        throw new ConfigError(`${at}: no user name, password or fragment in the address (the client's secret goes in clientSecret)`);
    }
    if (!allowIpLiterals && /^\[|^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) {
        throw new ConfigError(`${at}: an IP address as the host is refused unless httpSources.allowIpLiterals is true; use the host's name`);
    }
    return url.href;
}
