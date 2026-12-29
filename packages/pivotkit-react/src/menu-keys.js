/**
 * Where the focus goes in a list of `count` items from `at` for a key (ArrowDown, ArrowUp, Home,
 * End), around the ends; null for another key.
 * @param {string} key
 * @param {number} at  -1 when no item has the focus
 * @param {number} count
 */
export function stepIndex(key, at, count) {
    if (!count) return null;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    if (key === "ArrowDown") return (at + 1) % count;
    if (key === "ArrowUp") return at <= 0 ? count - 1 : at - 1;
    return null;
}

/**
 * Type-ahead: the next item after `at` whose text starts with `typed` (the letters typed in a short
 * while), around the end; null when none does.
 * @param {string[]} texts
 * @param {number} at
 * @param {string} typed
 * @param {string} [locale]
 */
export function typeAheadIndex(texts, at, typed, locale) {
    const want = typed.toLocaleLowerCase(locale);
    // the same letter again moves on; more letters stay on the item while it still matches
    const from = Math.max(0, typed.length > 1 ? at : at + 1);
    for (let i = 0; i < texts.length; i++) {
        const k = (from + i) % texts.length;
        if (texts[k].trim().toLocaleLowerCase(locale).startsWith(want)) {
            return k;
        }
    }
    return null;
}

/**
 * The next item for a key in either kind of menu. Pass null for `typed` to handle just arrows, Home and End.
 * @param {string} key
 * @param {HTMLElement[]} items
 * @param {number} at
 * @param {{text: string, at: number} | null} typed
 * @param {string} [lang]
 */
export function menuIndex(key, items, at, typed, lang) {
    if (!typed || key.length !== 1 || key === " ") {
        return stepIndex(key, at, items.length);
    }
    // A repeated initial cycles through the matches. Other letters within 600 ms extend the prefix.
    const now = Date.now();
    typed.text = now - typed.at < 600 && typed.text !== key ? typed.text + key : key;
    typed.at = now;
    const texts = items.map((el) => el.dataset.pkText ?? el.textContent ?? "");
    return typeAheadIndex(texts, at, typed.text, lang);
}
