// The first questions, the full list and the search, grouped alike for built-in and host questions.
import { HELP_GROUPS, HELP_LIST } from "./help-topics.js";

/**
 * @typedef {import("./help-topics.js").HelpTopic} HelpTopic
 * @typedef {import("./help-topics.js").OwnTopic} OwnTopic
 */

/**
 * Questions in sections by group: the host's own groups first (General and its headings, in the
 * order of their first question), then the built-in groups in HELP_GROUPS' order, the host's own
 * questions of a built-in group first in it. A search orders the groups by their first hit.
 * @param {Array<HelpTopic | OwnTopic>} topics
 * @param {string[]} [words]
 * @param {"en" | "de"} [lang]
 */
export function helpSections(topics, words = [], lang = "en") {
    /** @type {Map<string, Array<HelpTopic | OwnTopic>>} */
    const groups = new Map();
    const keyOf = (/** @type {HelpTopic | OwnTopic} */ t) => typeof t.group === "string" ? t.group : `:${t.group.en}`;
    const group = (t) => HELP_GROUPS.indexOf(keyOf(t));
    const sorted = topics.slice().sort((a, b) => group(a) - group(b));
    const shown = words.length ? ranked(sorted, words, lang) : sorted;
    for (const topic of shown) {
        const key = keyOf(topic);
        groups.set(key, [...(groups.get(key) ?? []), topic]);
    }
    return [...groups].map(([key, list]) => ({ key, title: list[0].group, topics: list }));
}

/**
 * The words of a text as the search compares them: in lower case, umlauts and ß written out (ä as ae),
 * split at anything that is not a letter, a digit or "%".
 * @param {string} text
 * @param {"en" | "de"} lang
 * @returns {string[]}
 */
const wordsOf = (text, lang) =>
    text
        .toLocaleLowerCase(lang)
        .replaceAll("ä", "ae")
        .replaceAll("ö", "oe")
        .replaceAll("ü", "ue")
        .replaceAll("ß", "ss")
        .match(/[\p{L}\p{N}%]+/gu) ?? [];

/** @param {string[]} own @param {string[]} words */
const matchesWords = (own, words) => words.every((word) => own.some((w) => w.startsWith(word)));

/**
 * Whether a text holds every word searched at the start of one of its words (#1150): "bild" finds
 * "Bild", not "Vollbild"; "rueckgaengig" finds "Rückgängig". An empty search matches.
 * @param {string} text
 * @param {string} query
 * @param {"en" | "de"} lang
 */
export function helpMatch(text, query, lang) {
    return matchesWords(wordsOf(text, lang), wordsOf(query, lang));
}

/**
 * Keep the host's questions first in their group. Prefer whole words in the question ("share"),
 * then a whole phrase in the keywords ("data bars"). Within each list keep the groups' order.
 * @param {Array<HelpTopic | OwnTopic>} topics
 * @param {string[]} words
 * @param {"en" | "de"} lang
 */
function ranked(topics, words, lang) {
    const first = [];
    const phrases = [];
    const rest = [];
    for (const t of topics) {
        const question = wordsOf(t.question[lang], lang);
        const keys = "keywords" in t && t.keywords ? wordsOf(t.keywords[lang], lang) : [];
        if (!matchesWords([...question, ...keys], words)) continue;
        if ("own" in t || words.every((word) => question.includes(word))) first.push(t);
        else if (words.length > 1 && keys.some((_, i) => words.every((word, j) => word === keys[i + j]))) phrases.push(t);
        else rest.push(t);
    }
    return [...first, ...phrases, ...rest];
}

/**
 * The list: without a search, the host's own questions and the built-in ones marked `top` (where the
 * host picked none of those, its first built-in ones), at most HELP_LIST, with `more` where "All
 * questions" holds more; with one, every question whose text or keywords hold each word searched
 * (helpMatch). In sections by group (helpSections).
 * @param {Array<HelpTopic | OwnTopic>} topics
 * @param {string} query
 * @param {"en" | "de"} lang
 */
export function helpList(topics, query, lang) {
    const words = wordsOf(query, lang);
    if (words.length) return { sections: helpSections(topics, words, lang), more: false };
    const builtIn = /** @type {HelpTopic[]} */ (topics.filter((t) => !("own" in t)));
    const top = builtIn.some((t) => t.top) ? builtIn.filter((t) => t.top) : builtIn;
    const first = [...topics.filter((t) => "own" in t), ...top].slice(0, HELP_LIST);
    return { sections: helpSections(first), more: first.length < topics.length };
}
