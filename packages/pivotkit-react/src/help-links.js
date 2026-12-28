// The help's links to the docs, for a single question and for the list.
import { HELP_TEXTS, OWN_LIMITS } from "./help-topics.js";
import { hostText, textLang } from "./help-own.js";
import { warnOnce } from "./warn-once.js";

/**
 * @typedef {import("./help-topics.js").HelpTopic} HelpTopic
 * @typedef {import("./help-topics.js").OwnTopic} OwnTopic
 */

/**
 * The address of a topic's docs. A built-in topic: the host's `docsUrl` - a base address (the page's
 * path and anchor follow it), a function of the topic's id (undefined: the default link, null or
 * false: none), or false for none - else the pivotkit docs site. An own topic: its own `docs`, else the host's function, else none. Only an http(s)
 * address, or one relative to the page that stays on its host, is a link; anything else (javascript:,
 * //host) gives none. A function that throws gives none, said once in the console.
 * @param {HelpTopic | OwnTopic} topic
 * @param {string | ((id: string) => unknown) | false | undefined} docsUrl
 * @param {string} site  the pivotkit docs site, with a trailing slash
 * @returns {string | null}
 */
export function docsHref(topic, docsUrl, site) {
    // asked only where its address is used; the host's mistake must not take the help down
    const fromHost = () => {
        try {
            return typeof docsUrl === "function" ? docsUrl(topic.id) : null;
        } catch {
            warnOnce("pivotkit: docsUrl threw: no docs link");
            return null;
        }
    };
    let href;
    if ("own" in topic) {
        href = topic.docs ?? fromHost();
    } else if (docsUrl !== false) {
        const [page, anchor] = topic.docs.split("#");
        const path = `${page.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, "/")}#${anchor}`;
        // a function's undefined keeps the default link; null or false is none (#1181)
        const given = typeof docsUrl === "function" ? fromHost() : undefined;
        href = given === undefined ? baseOf(docsUrl, site) + path : given;
    }
    return linkable(href) ? /** @type {string} */ (href) : null;
}

/**
 * The docs' base with a trailing slash: the host's base URL in `docsUrl`, else the pivotkit docs site.
 * @param {unknown} docsUrl
 * @param {string} site
 */
const baseOf = (docsUrl, site) => ((typeof docsUrl === "string" && docsUrl.trim()) || site).replace(/\/?$/, "/");

/**
 * Whether a docs link points to the pivotkit docs site, so its German text says the docs are English
 * ("site", "readMoreSite"); a host's own docs are not marked. An address spelled unlike the site's
 * base (case, a port) only loses that mark.
 * @param {unknown} href
 * @param {string} site
 */
export const onSite = (href, site) => typeof href === "string" && href.startsWith(baseOf(undefined, site));

/**
 * Whether an address may be a link: http(s) with its host, or relative to the page and so on its host;
 * anything else (javascript:, //host, a backslash before the query) not.
 * @param {unknown} href
 */
function linkable(href) {
    try {
        // the parser drops spaces and tabs and reads "\" as "/": judge where the address leads
        const { host } = new URL(/** @type {string} */ (href), "https://relative.invalid/");
        return typeof href === "string" && !/^[^?#]*\\/.test(href) && (/^\s*https?:\/\//i.test(href) || (host === "relative.invalid" && !/^[^/?#]*:/.test(href)));
    } catch {
        return false;
    }
}

/**
 * The link to the documentation below the help's list (#1132): the host's `helpLink` - an address,
 * or `{ url, text }` with a text of its own - or false for none. Without its address it follows
 * `docsUrl`: a base URL is that base, false none, else the pivotkit docs site. Without its own text:
 * "Documentation", in German marked as English docs only where the address is on the pivotkit docs
 * site; the host's own address (its docsUrl base or helpLink's) is just "Dokumentation".
 * A wrong address or text gives none, said once in the console.
 * @param {unknown} value  the host's helpLink
 * @param {string | ((id: string) => unknown) | false | undefined} docsUrl
 * @param {"en" | "de"} lang
 * @param {string} site  the pivotkit docs site
 * @returns {{ href: string, text: string, lang?: "en" } | null}
 */
export function helpLinkOf(value, docsUrl, lang, site) {
    // an empty address is the default
    const given = /** @type {any} */ (typeof value === "string" ? { url: value } : (value ?? {}));
    const href = given.url || (docsUrl !== false && baseOf(docsUrl, site));
    if (value === false || !href) {
        return null;
    }
    // the default's text is a string (no lang), the host's { en, de } (textLang); "(Englisch)" only on the site
    const text = /** @type {any} */ (given.text === undefined ? HELP_TEXTS[lang][onSite(href, site) ? "site" : "docs"] : hostText(given.text, OWN_LIMITS.question));
    if (!linkable(href) || !text) {
        // a bad docsUrl gives no link quietly, as docsHref; only the host's helpLink is said
        if (given.url || !text) {
            warnOnce("pivotkit: helpLink must be false, an address or { url, text }");
        }
        return null;
    }
    return { href, text: text[lang] ?? text, lang: textLang(text, lang) };
}
