/**
 * Compare the host's JSON props by value, even if it builds a new object on each render.
 * A value outside JSON (a cycle, a BigInt) counts as no override.
 * @param {unknown} value
 * @param {string} [fallback]  the key for a value JSON cannot hold
 */
export function stableKey(value, fallback = "null") {
    try {
        return JSON.stringify(value ?? null) ?? fallback;
    } catch {
        return fallback;
    }
}
