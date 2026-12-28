// Check the questions a host supplies in helpTopics and combine them with the built-in ones.
import { HELP_TEXTS, HELP_TOPICS, OWN_LIMITS } from "./help-topics.js";
import { warnOnce } from "./warn-once.js";

/**
 * @typedef {import("./help-topics.js").Text} Text
 * @typedef {import("./help-topics.js").HelpTopic} HelpTopic
 * @typedef {import("./help-topics.js").OwnTopic} OwnTopic
 * @typedef {import("./help-topics.js").OwnShow} OwnShow
 */

/** Markup in a host's text ("<" and a letter, "/", "!" or "?"): the help shows text as it is, so a tag would show as written. */
const MARKUP = /<[a-z!/?]/i;

/**
 * A host's text as { en, de } (one text for both, or `de` taken from `en`), or null where it is not
 * 1 to `max` characters of text without markup.
 * @param {any} value
 * @param {number} max
 * @returns {Text | null}
 */
export function hostText(value, max) {
    // English alone: German shows it too, marked as English (`from`, textLang); one text is every language's
    const text = typeof value === "string" ? { en: value, de: value } : value?.de === undefined ? { en: value?.en, de: value?.en, from: /** @type {const} */ ("en") } : { en: value.en, de: value.de };
    return [text.en, text.de].every((t) => typeof t === "string" && t.trim() && t.length <= max && !MARKUP.test(t)) ? text : null;
}

/**
 * The `lang` a host's text needs inside the help (which has the report's): "en" where a German report
 * shows its English text (#1133), else none.
 * @param {Text} text
 * @param {"en" | "de"} lang
 */
export const textLang = (text, lang) => (lang === "de" && text.from === "en" ? "en" : undefined);

/**
 * A host's group as a built-in group's id where its text names one in either language, whatever the
 * case and the spaces around it (#1134): "Fields" joins the built-in Fields, not a second section.
 * @param {Text} text
 * @returns {string | Text}
 */
function groupOf(text) {
    // The headings are English or German even when the browser uses Turkish case rules (#1660).
    const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().toLowerCase() === b.toLowerCase();
    const key = Object.keys(HELP_TEXTS.en.groups).find((k) => [text.en, text.de].some((t) => same(t, HELP_TEXTS.en.groups[k]) || same(t, HELP_TEXTS.de.groups[k])));
    return key ?? text;
}

/** A host's group: its text, as a built-in group's id where it names one (groupOf); null where it is wrong. @param {unknown} group */
const groupText = (group) => {
    const text = hostText(group, OWN_LIMITS.group);
    return text && groupOf(text);
};

/** One id: what an own question's `id` and its `show.target` may be. */
const ID = /^[\w-]+$/;

/** Whether a value is an id of 1 to OWN_LIMITS.id letters, digits, "-" or "_". @param {unknown} value */
const isId = (value) => typeof value === "string" && ID.test(value) && value.length <= OWN_LIMITS.id;

/**
 * An own question's `show` checked: { target, text } (text null: the answer's), or null where it is
 * wrong. Only an id, never a selector: the report looks it up with getElementById.
 * @param {any} show
 * @returns {OwnShow | null}
 */
function ownShow(show) {
    const text = show?.text === undefined ? null : hostText(show.text, OWN_LIMITS.question);
    return isId(show?.target) && (show.text === undefined || text) ? { target: show.target, text } : null;
}

/**
 * An own question checked, or what is wrong with it.
 * @param {any} entry
 * @param {Set<string>} taken  the ids so far
 * @returns {OwnTopic | string}
 */
function ownTopic(entry, taken) {
    const { id, group = "general", docs, show } = entry ?? {};
    if (!isId(id)) {
        return `id must be 1 to ${OWN_LIMITS.id} letters, digits, "-" or "_"`;
    }
    if (taken.has(id)) {
        return `id "${id}" is taken: by a built-in question or an own question before it`;
    }
    const topic = {
        id,
        own: /** @type {const} */ (true),
        group: typeof group === "string" && Object.hasOwn(HELP_TEXTS.en.groups, group) ? group : groupText(group),
        question: hostText(entry.question, OWN_LIMITS.question),
        answer: hostText(entry.answer, OWN_LIMITS.answer),
        docs
    };
    const wrong = /** @type {Array<"group" | "question" | "answer">} */ (["question", "answer", "group"]).find((key) => !topic[key]);
    if (wrong) {
        return `${wrong} must be 1 to ${OWN_LIMITS[wrong]} characters of text or { en, de }, without markup${wrong === "group" ? ", or a built-in group's id" : ""}`;
    }
    if (docs !== undefined && docs !== false && typeof docs !== "string") {
        return "docs must be an address or false";
    }
    if (show === undefined) {
        return /** @type {OwnTopic} */ (topic);
    }
    const checked = ownShow(show);
    return checked ? /** @type {OwnTopic} */ ({ ...topic, show: checked }) : `show must be { target, text? }: target an element's id of 1 to ${OWN_LIMITS.id} letters, digits, "-" or "_", text 1 to ${OWN_LIMITS.question} characters of text or { en, de }, without markup`;
}

/**
 * What the card of an own question's "Show me" says: its `show.text`, else the answer's first
 * paragraph, cut after a word to the length of a question (OWN_LIMITS.question) with "…".
 * @param {OwnTopic & { show: OwnShow }} topic
 * @param {"en" | "de"} lang
 */
export function ownCardText(topic, lang) {
    if (topic.show.text) {
        return topic.show.text[lang];
    }
    const first = topic.answer[lang].split(/\n+/).find((line) => line.trim()) ?? "";
    if (first.length <= OWN_LIMITS.question) {
        return first;
    }
    const cut = first.lastIndexOf(" ", OWN_LIMITS.question - 1);
    return `${first.slice(0, cut > 0 ? cut : OWN_LIMITS.question - 1)}…`;
}

/**
 * The questions of the help for the host's `helpTopics`: its own first, then the built-in ones
 * (`builtIn`: true all, false none, a list only those). What is wrong is left out and said once in
 * the console; a wrong shape gives the built-in questions.
 * @param {unknown} input
 * @returns {Array<HelpTopic | OwnTopic>}
 */
export function helpTopicsOf(input) {
    const warn = (/** @type {string} */ text) => warnOnce(`pivotkit: helpTopics${text}`);
    const shaped = input === undefined || input === null || (typeof input === "object" && !Array.isArray(input));
    if (!shaped) {
        warn(" must be { builtIn, own }; the built-in questions show");
    }
    let { builtIn = true, own = [] } = shaped ? /** @type {any} */ (input ?? {}) : {};
    if (typeof builtIn !== "boolean" && !Array.isArray(builtIn)) {
        warn(".builtIn must be true, false or a list of ids; every built-in question shows");
        builtIn = true;
    }
    if (!Array.isArray(own)) {
        warn(".own must be a list of questions");
        own = [];
    }
    for (const id of Array.isArray(builtIn) ? builtIn : []) {
        if (!HELP_TOPICS.some((t) => t.id === id)) {
            warn(`.builtIn has no question "${id}"`);
        }
    }
    if (own.length > OWN_LIMITS.count) {
        warn(`.own holds more than ${OWN_LIMITS.count} questions; the first ${OWN_LIMITS.count} show`);
    }
    // the built-in ids: an own row's test id is help-own-<id>, so the help's own parts take none (#1147)
    const taken = new Set(HELP_TOPICS.map((t) => t.id));
    /** @type {OwnTopic[]} */
    const mine = [];
    own.slice(0, OWN_LIMITS.count).forEach((entry, i) => {
        const topic = ownTopic(entry, taken);
        if (typeof topic === "string") {
            warn(`.own[${i}]${typeof entry?.id === "string" ? ` "${entry.id.slice(0, OWN_LIMITS.id)}"` : ""} is left out: ${topic}`);
        } else {
            taken.add(topic.id);
            mine.push(topic);
        }
    });
    return [...mine, ...HELP_TOPICS.filter((t) => builtIn === true || (Array.isArray(builtIn) && builtIn.includes(t.id)))];
}
