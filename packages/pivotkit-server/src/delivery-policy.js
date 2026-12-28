/* Which reports may have a plain link, and why. Shared by the source registry and check-config. */

import { resolvePolicy } from "./policy.js";
import { personBound } from "./sources/auth.js";
import { FILE_PREFIX, INLINE_ID } from "./sources/index.js";

/**
 * The levels at which a report holds exactly what the caller's model was shown: a field shown whole,
 * or a field hidden (dropped when the data is read, so it reaches no report).
 */
const DELIVERY_OPEN = new Set(["show", "hide"]);

/**
 * @typedef {{ profile: string | null, level?: string, field?: string, auto?: true, others?: true, denyList?: true }} ClosedReason
 *   profile: the profile whose policy closes it (null: the policy of a caller without one); level and
 *   field: the level that closes it, of that field (a field key) or of the default; auto: the
 *   automatic "values" rule may apply; others: the level differs from another caller's; denyList: a
 *   field hidden under the default "show", where a column the data gains later would be shown
 */

/**
 * What makes reports over a policy closed for plain links, or null where they are open. A source is
 * open only where nothing new can become visible, for every caller alike:
 *
 * - hidden by default, every field it names "show" or "hide" (an allow list); or
 * - every field "show", nothing hidden.
 *
 * Closed, under the server's policy with the source's or under any profile's: a field or the default
 * at "values" or "summary"; the automatic "values" rule (decided by the data at run time); a field at
 * "hide" under the default "show" (a deny list: a column the data gains later would be shown); a level
 * that differs between callers.
 * @param {import("./config.js").ServerOptions} options
 * @param {import("./config.js").PolicyOptions | undefined} sourcePolicy
 * @returns {ClosedReason | null}
 */
export function closedReason(options, sourcePolicy) {
    const policies = [[null, undefined], ...Object.entries(options.policy?.profiles ?? {})].map(([profile, p]) => /** @type {const} */ ([/** @type {string | null} */ (profile), resolvePolicy(options.policy, sourcePolicy, p)]));
    for (const [profile, p] of policies) {
        if (p.auto) {
            return { profile, auto: true };
        }
        if (!DELIVERY_OPEN.has(p.default)) {
            return { profile, level: p.default };
        }
        const field = [...p.fields].find(([, level]) => !DELIVERY_OPEN.has(level));
        if (field) {
            return { profile, field: field[0], level: field[1] };
        }
        const hidden = p.default === "show" ? [...p.fields].find(([, level]) => level === "hide") : undefined;
        if (hidden) {
            return { profile, field: hidden[0], level: "hide", denyList: true };
        }
    }
    const [, base] = policies[0];
    const keys = new Set(policies.flatMap(([, p]) => [...p.fields.keys()]));
    for (const [profile, p] of policies.slice(1)) {
        if (p.default !== base.default) {
            return { profile, level: p.default, others: true };
        }
        const field = [...keys].find((key) => (p.fields.get(key) ?? p.default) !== (base.fields.get(key) ?? base.default));
        if (field) {
            return { profile, field, level: p.fields.get(field) ?? p.default, others: true };
        }
    }
    return null;
}

/** Whether reports over a policy are closed for delivery (closedReason). */
export const closedUnder = (options, sourcePolicy) => closedReason(options, sourcePolicy) !== null;

/**
 * Whether reports over a source count as closed for delivery (download links, output.baseUrl, an
 * upload target): a field at "values" or "summary", or hidden for some callers only (closedReason),
 * or the data belongs to one person:
 * data sent in the request ("inline:"), a source bound to a person (a claim parameter or a token
 * exchange, sources/auth.js personBound), a code source the operator marked perPerson. Such a report
 * gets a link bound to the person (signIn), a one-time link (once, the operator's explicit opt-in),
 * or none; never a plain link or an output.baseUrl address. A "file:" path counts by files.policy; an
 * id the options do not name counts as closed.
 * @param {import("./config.js").ServerOptions} options
 * @param {string} ref  a source id, "inline:" or "file:<path>"
 * @returns {boolean}
 */
export function isClosedForDelivery(options, ref) {
    if (ref === INLINE_ID) {
        return true;
    }
    if (ref.startsWith(FILE_PREFIX)) {
        return closedUnder(options, options.files?.policy);
    }
    const source = Object.hasOwn(options.sources ?? {}, ref) ? options.sources?.[ref] : undefined;
    if (!source) {
        return true;
    }
    return closedUnder(options, source.policy) || personBound(options, source) || /** @type {any} */ (source).perPerson === true;
}
