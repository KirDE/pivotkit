// Index the menus' choices and panels and rank the matches for a query.

/** @typedef {import("./menu-topics.js").Topic} Topic */
/** @typedef {import("./menu-topics.js").Choice} Choice */

/**
 * One entry of a menu's search: a choice of a topic (with the path to it), or a topic's level
 * (`focus`: the part of it to show and focus).
 * @typedef {{ id: string, text: string, path: string, topic: Topic, choice?: Choice, focus?: string, keywords?: string }} SearchEntry
 */

/**
 * Every entry of a menu, for its search: each choice with the titles above it as its path ("Number
 * format › More formats"), each panel as an entry that opens it, and the entries a topic makes from
 * what is typed (`query`).
 * @param {Topic[]} topics
 * @param {string} [query]
 * @returns {SearchEntry[]}
 */
export function searchEntries(topics, query = "") {
    return topics.flatMap((topic) => {
        if (topic.hidden) {
            return [];
        }
        const typed = query && topic.searchFor ? topic.searchFor(query) : [];
        const extra = [...typed, ...(topic.searchExtra ?? [])].map((x) => ({ id: x.id, text: x.text, path: topic.title, topic, choice: x.choice, focus: x.focus, keywords: x.keywords }));
        return topic.kind === "panel"
            ? [{ id: `open-${topic.id}`, text: topic.title, path: "", topic }, ...extra]
            : (topic.groups ?? []).flatMap((g) => g.choices.map((choice) => ({ id: choice.id, text: choice.text, path: [topic.title, g.title].filter(Boolean).join(" › "), topic, choice })));
    });
}

/** At most this many hits show. */
export const SEARCH_HITS = 8;

/**
 * The entries every word of `query` is found in (its text or its path), at most SEARCH_HITS; those
 * whose text starts with the query first. `more`: how many more entries match than `hits` holds.
 * @param {SearchEntry[]} entries
 * @param {string} query
 * @param {string} [locale]
 * @returns {{ hits: SearchEntry[], more: number }}
 */
export function searchHits(entries, query, locale) {
    const lower = (s) => s.toLocaleLowerCase(locale);
    const words = lower(query).split(/\s+/).filter(Boolean);
    if (!words.length) {
        return { hits: [], more: 0 };
    }
    // Rank each match once, keeping menu order within the three groups.
    /** @type {SearchEntry[][]} */
    const groups = [[], [], []];
    for (const e of entries) {
        const text = lower(`${e.text} ${e.path} ${e.topic.keywords ?? ""} ${e.choice?.keywords ?? e.keywords ?? ""}`);
        if (words.every((w) => text.includes(w))) {
            // Own keywords come first ("percent" finds the shares of Show as), then prefixes.
            const own = lower(e.choice?.keywords ?? "").split(/\s+/).includes(words[0]);
            groups[own ? 0 : lower(e.text).startsWith(words[0]) ? 1 : 2].push(e);
        }
    }
    const ranked = groups.flat();
    const hits = ranked.slice(0, SEARCH_HITS);
    return { hits, more: ranked.length - hits.length };
}
