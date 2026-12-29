/**
 * Compare the host's JSON props by value, even if it builds a new object on each render.
 * A value outside JSON (a cycle, a BigInt) counts as no override.
 * @param {unknown} value
 */
export function stableKey(value) {
    try {
        return JSON.stringify(value ?? null) ?? "null";
    } catch {
        return "null";
    }
}
