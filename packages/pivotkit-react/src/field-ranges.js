// Extents of a field in the data, shared by grouping and filters.
import { LIMITS, MAX_DATE_MS } from "pivotkit-core";

/**
 * The smallest and the largest number of a number column, for the range form; null without numbers.
 * @param {import("pivotkit-core").Encoded} encoded
 * @param {string} field
 * @returns {{ min: number, max: number } | null}
 */
export function numberRange(encoded, field) {
    const column = encoded.column(field);
    if (!column || column.type !== "number") {
        return null;
    }
    let min = Infinity;
    let max = -Infinity;
    for (const v of column.dict) {
        if (typeof v === "number" && Number.isFinite(v)) {
            min = Math.min(min, v);
            max = Math.max(max, v);
        }
    }
    return min <= max ? { min, max } : null;
}

/** @type {WeakMap<import("pivotkit-core").Encoded, Map<string, {min: number, max: number} | null>>} */
const dateSpans = new WeakMap();

/**
 * The first and the last date of a date column (wall-clock ms, as the column holds them), or null
 * for another type or a column without dates: the data's span, which a relative range is measured
 * against ("2026 has no data") and the anchor "latest" counts back from.
 * @param {import("pivotkit-core").Encoded} encoded
 * @param {string} field  a date column (a grouping's source, see sourceOf)
 * @returns {{ min: number, max: number } | null}
 */
export function dateSpan(encoded, field) {
    let spans = dateSpans.get(encoded);
    if (!spans) dateSpans.set(encoded, spans = new Map());
    const key = field.toLowerCase();
    if (spans.has(key)) {
        const span = spans.get(key) ?? null;
        spans.delete(key);
        spans.set(key, span);
        return span;
    }
    const column = encoded.column(field);
    if (!column || column.type !== "date") {
        return null;
    }
    let min = Infinity;
    let max = -Infinity;
    for (const v of column.dict) {
        if (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_DATE_MS) {
            min = Math.min(min, v);
            max = Math.max(max, v);
        }
    }
    const span = min <= max ? { min, max } : null;
    spans.set(key, span);
    if (spans.size > LIMITS.cacheEntries) {
        const oldest = spans.keys().next().value;
        if (oldest !== undefined) spans.delete(oldest);
    }
    return span;
}
