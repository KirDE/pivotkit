/* The shape of a JSON answer from an HTTP source and the table built from its rows, streamed or read whole. */

import { cleanText } from "pivotkit-core/import";
import { missedOf, overLimit, withoutHiddenRows } from "../data.js";
import { fieldKey, levelOf } from "../policy.js";
import { requestId } from "../request-id.js";
import { SourceError } from "./run.js";

/** The longest a column name of a backend's answer may be, in characters. */
const NAME_TEXT = 200;

/**
 * A failure of the answer's shape: the settings do not fit the backend's answer. With `upstream`
 * (upstreamFields' of a body that cannot be read) a warning says so; else only the debug line.
 */
export const shapeFailure = (id, log, what, upstream = null) => {
    log.debug(`the source ${id}: ${what}`, { source: id, requestId: requestId() });
    if (upstream) {
        log.warn(`the source ${id}: the backend's answer cannot be read (bad_body)`, { source: id, ...upstream });
    }
    return new SourceError("SOURCE_UNAVAILABLE", { transient: false, reason: "setup" });
};

/**
 * A value of a backend's row as the table keeps it: text cut, a nested value as JSON text.
 * @param {unknown} value
 * @param {number} max
 */
function plainOf(value, max) {
    if (value === null || value === undefined || typeof value === "number" || typeof value === "boolean") {
        return value ?? null;
    }
    const text = typeof value === "string" ? value : JSON.stringify(value);
    return text.length > max ? text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "") : text;
}

/**
 * A backend's column names one at a time, in the order the columns come: cleaned (no control or
 * direction characters, trimmed, capped), one name per field (a name that repeats one without regard
 * to case gets " (2)"). The same names as for all at once, so a column can be named as it first comes.
 * A number the name has itself is replaced ("Cost (2024)" twice: "Cost (2)"): saved views and rules use
 * these names. The name then no longer says what it repeats, so `repeats` does (policy.js levelInfo).
 * @returns {(name: unknown, i: number) => { name: string, repeats: string | null }}  repeats: the fieldKey of the backend's name where a number of it was replaced
 */
function columnNamer() {
    const seen = new Set();
    return (name, i) => {
        const clean = cleanText(String(name ?? "")).trim().slice(0, NAME_TEXT) || `column ${i + 1}`;
        const stem = clean.replace(/ \(\d+\)$/, "");
        let unique = clean;
        for (let n = 2; seen.has(fieldKey(unique)); n++) {
            unique = `${stem} (${n})`;
        }
        seen.add(fieldKey(unique));
        return { name: unique, repeats: unique !== clean && stem !== clean ? fieldKey(clean) : null };
    };
}

/**
 * The rows of every page as a table: rows that are objects (their own keys, in the order first seen)
 * or lists (the first one the header). Checked against limits.columns and limits.importCells.
 * @param {unknown[]} rows
 * @param {import("pivotkit-core").Limits} limits
 * @param {{ id: string, log: any, levels?: import("../data.js").SourceSpec["levels"] }} how  levels: tableBuilder's
 * @returns {{ columns: string[], rows: unknown[][], dropped?: number }}
 */
export function tableOf(rows, limits, how) {
    const table = tableBuilder(limits, how);
    for (const row of rows) {
        table.add(row);
    }
    return table.finish();
}

/**
 * tableOf one row at a time, for rows that arrive while an answer streams: each row becomes a list
 * of plain values at once. After a row of another shape or a limit, it keeps no more rows but goes
 * on counting, so finish() fails as tableOf of all the rows fails: a shape first, then
 * limits.columns, then limits.importCells. With the caller's levels, a column they hide is named as
 * it first comes and its values are never kept (finish() counts them in `dropped`); the limits still
 * count every column.
 * @param {import("pivotkit-core").Limits} limits
 * @param {{ id: string, log: any, levels?: import("../data.js").SourceSpec["levels"] }} how
 */
export function tableBuilder(limits, how) {
    /** Whether the rows are lists (the first one the header); null before the first row. */
    let lists = /** @type {boolean | null} */ (null);
    let header = /** @type {unknown[]} */ ([]);
    /** Objects' keys, in the order first seen, and their place in a kept row (-1: hidden). */
    const index = new Map();
    /** A list header's kept columns, by their place in the header. */
    let keptOfHeader = /** @type {number[]} */ ([]);
    /** The kept columns' names, in their order. */
    const names = /** @type {string[]} */ ([]);
    /** Every column's name, the hidden ones too, for missedOf. */
    const all = /** @type {string[]} */ ([]);
    const nameOf = columnNamer();
    /** The columns whose name does not say what it repeats, for the levels (SourceStats.repeats). @type {Map<string, string>} */
    const repeats = new Map();
    const policy = how.levels ? { default: how.levels.default, fields: new Map(Object.entries(how.levels.fields)) } : null;
    let dropped = 0;
    /** Names the column at place `i`; its place in a kept row, or -1 where the levels hide it. */
    const placeOf = (raw, i) => {
        const { name, repeats: origin } = nameOf(raw, i);
        const own = origin === null ? {} : { [fieldKey(name)]: origin };
        all.push(name);
        if (policy && levelOf({ ...policy, repeats: own }, name) === "hide") {
            dropped++;
            return -1;
        }
        if (origin !== null) {
            repeats.set(fieldKey(name), origin);
        }
        names.push(name);
        return names.length - 1;
    };
    /** @type {unknown[][]} */
    let body = [];
    let count = 0;
    let badShape = false;
    let columnsOver = 0;
    /** Whether rows are still kept (no shape or limit failed yet). */
    let keep = true;
    const drop = () => {
        keep = false;
        body = [];
    };
    return {
        /** @param {unknown} row */
        add(row) {
            if (lists === null) {
                lists = Array.isArray(row);
                if (lists) {
                    header = /** @type {unknown[]} */ (row);
                    if (header.length > limits.columns) {
                        columnsOver = header.length;
                        drop();
                        return;
                    }
                    keptOfHeader = [];
                    header.forEach((name, i) => {
                        if (placeOf(name, i) >= 0) {
                            keptOfHeader.push(i);
                        }
                    });
                    return;
                }
            }
            if (lists ? !Array.isArray(row) : row === null || typeof row !== "object" || Array.isArray(row)) {
                badShape = true;
                drop();
                return;
            }
            count++;
            if (lists) {
                if (keep && count * header.length > limits.importCells) {
                    drop();
                }
                if (keep) {
                    const values = /** @type {unknown[]} */ (row);
                    body.push(keptOfHeader.map((i) => plainOf(values[i], limits.textLength)));
                }
                return;
            }
            if (!columnsOver) {
                for (const key of Object.keys(/** @type {object} */ (row))) {
                    if (!index.has(key)) {
                        index.set(key, index.size < limits.columns ? placeOf(key, index.size) : -1);
                        if (index.size > limits.columns) {
                            columnsOver = index.size;
                            drop();
                            break;
                        }
                    }
                }
            }
            if (keep && count * index.size > limits.importCells) {
                drop();
            }
            if (keep) {
                const out = new Array(names.length).fill(null);
                for (const [key, at] of index) {
                    if (at >= 0 && Object.hasOwn(/** @type {object} */ (row), key)) {
                        out[at] = plainOf(/** @type {any} */ (row)[key], limits.textLength);
                    }
                }
                body.push(out);
            }
        },
        /** @returns {{ columns: string[], rows: unknown[][], dropped?: number, missed?: string[] | null, repeats?: Record<string, string> }} */
        finish() {
            if (lists === null) {
                return { columns: [], rows: [] };
            }
            if (badShape) {
                throw shapeFailure(how.id, how.log, "the rows are neither all objects nor all lists");
            }
            if (columnsOver) {
                throw overLimit("columns", columnsOver, limits.columns, "columns");
            }
            const width = lists ? header.length : index.size;
            if (count * width > limits.importCells) {
                throw overLimit("importCells", count * width, limits.importCells, "cells");
            }
            // an object's row is as wide as the kept keys seen up to it
            for (const row of body) {
                while (row.length < names.length) {
                    row.push(null);
                }
            }
            return { columns: names, rows: body, ...(how.levels ? { dropped, missed: missedOf(how.levels, all), ...(repeats.size ? { repeats: Object.fromEntries(repeats) } : {}) } : {}) };
        }
    };
}

/**
 * A JSON answer's table under the caller's levels: the loader dropped the hidden columns already, as
 * the rows came; withoutHiddenRows checks again, and `dropped` counts both.
 * @param {import("../data.js").SourceSpec["levels"]} levels
 * @param {{ columns: string[], rows: unknown[][], dropped?: number, repeats?: Record<string, string> }} table
 */
export function shownOf(levels, table) {
    const shown = withoutHiddenRows(levels, table);
    return { ...shown, dropped: shown.dropped + (table.dropped ?? 0), ...(table.repeats ? { repeats: table.repeats } : {}) };
}
