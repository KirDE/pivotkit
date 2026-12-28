export { SALES } from "../../../tests/pivot-fixtures.js";

/** Body rows of a grid as [label..., text...] arrays, for compact assertions. */
export function texts(grid) {
    return grid.rows.map((row) => row.map((c) => (c ? c.text : null)));
}

/** The body row whose first label cell is `label`. */
export function bodyRow(grid, label, column = 0) {
    return grid.rows.slice(grid.headerRows).find((row) => row[column] && row[column].text === label);
}

/**
 * A deterministic random generator (mulberry32): the same numbers from 0 to 1 on every run.
 * @param {number} seed
 */
export function random(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
