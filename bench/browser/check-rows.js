import { en, rowCount } from "../../packages/pivotkit-react/src/labels.js";

/**
 * Compares the report's row count with the one the run asked for. A filtered report gives both counts.
 * @param {string} actual  the report's status line
 * @param {number} total  the rows of the data set
 * @param {number} [shown]  the rows left after a filter
 * @returns {string | undefined}  what is wrong, or undefined
 */
export function wrongRows(actual, total, shown = total) {
    const expected = rowCount(shown, total, en, "en-US");
    return actual === expected ? undefined : `"${actual}", expected "${expected}"`;
}
