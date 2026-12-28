// Only Copy link writes a fragment. A report reads one on its first render (link-fragment.js).
import { fragmentEntries, isLinkEntry, linkParam } from "./link-fragment.js";

/**
 * A URL with a report's link text in its fragment. Only that entry is added, replaced or removed; the
 * rest of the fragment (another report's entry, a hash route such as "#/reports/a?tab=2", an anchor)
 * stays byte for byte.
 * @param {string} url
 * @param {string | undefined | null} key  the report's key: the entry "pivot-<key>", else "pivot"
 * @param {string | null} text  the link text (encodeViewLink); null removes the entry
 * @returns {string}
 */
export function withLinkFragment(url, key, text) {
    const param = linkParam(key);
    const at = url.indexOf("#");
    const base = at === -1 ? url : url.slice(0, at);
    const kept = fragmentEntries(at === -1 ? "" : url.slice(at + 1)).filter((e) => !isLinkEntry(e, param));
    const next = text ? [...kept, `${encodeURIComponent(param)}=${text}`] : kept;
    return next.length ? `${base}#${next.join("&")}` : base;
}
