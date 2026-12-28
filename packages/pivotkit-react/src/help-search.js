// The first questions, the full list and the search, grouped alike for built-in and host questions.
import { HELP_GROUPS, HELP_LIST } from "./help-topics.js";

/**
 * @typedef {import("./help-topics.js").HelpTopic} HelpTopic
 * @typedef {import("./help-topics.js").OwnTopic} OwnTopic
 */

/**
 * Questions in sections by group: the host's own groups first (General and its headings, in the
 * order of their first question), then the built-in groups in HELP_GROUPS' order, the host's own
 * questions of a built-in group first in it.
 * @param {Array<HelpTopic | OwnTopic>} topics
 */
export function helpSections(topics) {
    /** @type {Map<string, Array<HelpTopic | OwnTopic>>} */
    const groups = new Map();
    for (const topic of topics) {
        const key = typeof topic.group === "string" ? topic.group : `:${topic.group.en}`;
        groups.set(key, [...(groups.get(key) ?? []), topic]);
    }
    const rank = (/** @type {string} */ key) => HELP_GROUPS.indexOf(key);
    return [...groups].map(([key, list]) => ({ key, title: list[0].group, topics: list })).sort((a, b) => rank(a.key) - rank(b.key));
}

/** Umlauts and ß as readers type them without those keys. */
const FOLDS = Object.freeze({ ä: "ae", ö: "oe", ü: "ue", ß: "ss" });

/**
 * The words of a text as the search compares them: in lower case, umlauts and ß written out (ä as ae),
 * split at anything that is not a letter, a digit or "%".
 * @param {string} text
 * @param {"en" | "de"} lang
 */
const wordsOf = (text, lang) =>
    text
        .toLocaleLowerCase(lang)
        .replace(/[äöüß]/g, (c) => FOLDS[/** @type {keyof typeof FOLDS} */ (c)])
        .split(/[^\p{L}\p{N}%]+/u)
        .filter(Boolean);

/**
 * Whether a text holds every word searched at the start of one of its words (#1150): "bild" finds
 * "Bild", not "Vollbild"; "rueckgaengig" finds "Rückgängig". An empty search matches.
 * @param {string} text
 * @param {string} query
 * @param {"en" | "de"} lang
 */
export function helpMatch(text, query, lang) {
    const own = wordsOf(text, lang);
    return wordsOf(query, lang).every((word) => own.some((w) => w.startsWith(word)));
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
    if (wordsOf(query, lang).length) {
        const text = (/** @type {HelpTopic | OwnTopic} */ t) => `${t.question[lang]} ${"keywords" in t && t.keywords ? t.keywords[lang] : ""}`;
        return { sections: helpSections(topics.filter((t) => helpMatch(text(t), query, lang))), more: false };
    }
    const builtIn = /** @type {HelpTopic[]} */ (topics.filter((t) => !("own" in t)));
    const top = builtIn.some((t) => t.top) ? builtIn.filter((t) => t.top) : builtIn;
    const first = [...topics.filter((t) => "own" in t), ...top].slice(0, HELP_LIST);
    return { sections: helpSections(first), more: first.length < topics.length };
}
