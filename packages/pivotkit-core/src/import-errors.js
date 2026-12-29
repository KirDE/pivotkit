// The errors and notes shared by all readers. A message may quote a name or value from a file.
import { PivotkitError } from "./errors.js";
import { REMOVED, cleanText } from "./import-values.js";

/** The separators in the English messages; a front end names them in its own language from `params.separator`. */
const SEPARATOR_NAMES = { ",": "commas", ";": "semicolons", "\t": "tabs", "|": "vertical bars" };
/** A separator in words; a plugin's note may lack it. */
const separatorName = (separator) => SEPARATOR_NAMES[separator] ?? (separator ? `"${separator}"` : "another character");

/** A number as a person reads it. */
const shown = (x) => (typeof x === "number" ? x.toLocaleString("en-US") : x);

/**
 * The English text of each note, by its code.
 * @type {Record<string, (p: Record<string, any>) => string>}
 */
const NOTE_TEXTS = {
    ENCODING: (p) => `Read as ${p.encoding}.`,
    SEPARATOR: (p) => `Values separated by ${separatorName(p.separator)}.`,
    LINES_SKIPPED: (p) => `${shown(p.count)} line(s) above the column names were skipped (a title block).`,
    COLUMN_RENAMED: (p) => p.from === "" ? `Column ${shown(p.position)} has no name; it is named "${p.to}".` : `Column "${p.from}" is named "${p.to}".`,
    COLUMNS_RENAMED_MORE: (p) => `${shown(p.count)} more columns were renamed.`,
    COLUMN_DROPPED: (p) => `Column ${shown(p.position)} has no name and no values and was left out.`,
    COLUMNS_ADDED: (p) => `${shown(p.rows)} row(s) have more values than there are column names; the extra values are in ${shown(p.count)} column(s) named "Column …".`,
    ROWS_EMPTY: (p) => `${shown(p.count)} empty row(s) were left out.`,
    TEXT_CUT: (p) => `${shown(p.count)} value(s) longer than ${shown(p.max)} characters were cut.`,
    CHARACTERS_REMOVED: (p) => `Control or text direction characters were removed from ${shown(p.count)} value(s).`,
    DATE_ORDER: (p) => `Dates in "${p.column}" were read as ${p.order === "mdy" ? "month/day/year" : "day/month/year"}; the values fit both.`,
    DECIMAL_MARK: (p) => `Numbers in "${p.column}" were read with "${p.decimal}" as the decimal mark; some, such as "${p.example}", also fit the other mark.`,
    VALUES_NOT_CONVERTED: (p) => `${shown(p.count)} value(s) in "${p.column}" are no ${p.type} and are empty.`,
    NUMBERS_TOO_LARGE: (p) => `Numbers in "${p.column}" too large to hold are empty: ${shown(p.count)}.`,
    NUMBERS_ROUNDED: (p) => `Long whole numbers in "${p.column}" may have lost digits: ${shown(p.count)}. IDs belong in text.`,
    JSON_PROPERTY: (p) => `The rows were read from "${p.property}".`,
    JSON_FLATTENED: (p) => `Nested values became columns named with a dot ("${p.example}").`,
    JSON_KEYS_MERGED: (p) => `A key with a dot and a nested key both give the column "${p.column}"; where a row has both, the later value is kept.`,
    SHEET: (p) => Number(p.count) > 1 ? `Read sheet "${p.sheet}" of ${shown(p.count)} sheets.` : `Read sheet "${p.sheet}".`,
    USED_RANGE: (p) => `The sheet's used range reaches row ${shown(p.usedRow)}; values end at row ${shown(p.lastRow)}, the empty rows below were skipped.`,
    ERROR_CELLS: (p) => `${shown(p.count)} cell(s) hold an Excel error (such as #N/A) or an impossible date and are empty.`,
    CELLS_LEFT_OUT: (p) => `${shown(p.count)} cell(s) lack content written for some versions of Excel only.`,
    FORMULAS_WITHOUT_VALUE: (p) => `Formulas without a saved result are empty: ${shown(p.count)}. Open the file in Excel, save it, then import it again.`,
    FORMULAS_ALL_ZERO: (p) => `${p.count === 1 ? "The only formula has 0 saved as its result. The value may be missing." : `All ${shown(p.count)} formulas have 0 saved as their result. The values may be missing.`} Open the file in Excel, save it, then import it again.`
};

/**
 * The notes a reader gives, by code: what was read how, and what was changed. `params` holds the
 * names and numbers a text needs; `message` is the English text (`noteMessage`). A UI shows its own
 * text per code.
 */
export const IMPORT_NOTE_CODES = Object.freeze(Object.keys(NOTE_TEXTS));

/** The longest message and the longest name or value from a file in one, in characters. */
const MESSAGE_LENGTH = 1_024;
const QUOTED_LENGTH = 256;

/** Text from a file for a message: cleaned, and cut without leaving half of an astral character. */
const shortText = (text, max) => cleanText(text).slice(0, max).replace(/\p{Surrogate}$/u, "");

/**
 * A PivotkitError for a file that cannot be read, naming it. The message and the texts in `params` may
 * quote the file: they are cleaned and cut here, and a text of `params` is cut in the message too.
 * @param {string} reason  machine code: WRONG_TYPE, BINARY, UNCLOSED_QUOTE, INVALID_JSON, NO_TABLE, ...
 * @param {string} file
 * @param {string} message  English text; the file name is put in front
 * @param {Record<string, unknown>} [params]
 */
export function fileError(reason, file, message, params = {}) {
    const details = { reason, file, ...params };
    let text = `"${file}": ${message}`;
    for (const [key, value] of Object.entries(details)) {
        if (typeof value !== "string") continue;
        details[key] = shortText(value, QUOTED_LENGTH);
        // a long name must not push what to do out of the message
        if (value.length > QUOTED_LENGTH) text = text.replaceAll(value, () => details[key]);
    }
    return new PivotkitError("INVALID_FILE", shortText(text, MESSAGE_LENGTH), details);
}

/**
 * A LIMIT_EXCEEDED error that names the file, the limit and what to change. The key in brackets is
 * the one of `limits`; a UI that reads files with other limits of its own (pivotkit-react's
 * `importLimits`) says the same words, so the hint names no key.
 * @param {string} limit
 * @param {number} value
 * @param {number} max
 * @param {string} file
 * @param {string} what  what was counted, in English ("rows", "columns", "shared strings and
 *   formats"): in the message and in `details.what`, so a UI can tell two counts of one limit apart
 */
export function limitError(limit, value, max, file, what) {
    return new PivotkitError(
        "LIMIT_EXCEEDED",
        `"${file}" has more than ${shown(max)} ${what} (limits.${limit}): load a smaller extract of it, or raise this limit`,
        { limit, value, max, file, what }
    );
}

/**
 * Throws LIMIT_EXCEEDED for the file when `value` is above `max`.
 */
export function checkFileLimit(limit, value, max, file, what) {
    if (value > max) {
        throw limitError(limit, value, max, file, what);
    }
}

/** The file's name for messages. */
export function fileName(file, options) {
    const own = file && typeof file === "object" && typeof (/** @type {any} */ (file).name) === "string" ? /** @type {any} */ (file).name : "";
    return shortText(String(options?.name ?? own ?? ""), QUOTED_LENGTH) || "file";
}

/**
 * The English text of a note.
 * @param {string} code
 * @param {Record<string, string | number>} p
 */
export const noteMessage = (code, p) => (Object.hasOwn(NOTE_TEXTS, code) ? NOTE_TEXTS[code](p) : code);

/** A note with its English text. */
export function note(code, params = {}) {
    // a param can come from the file (a sheet name, a JSON key, a separator): text, cleaned and short
    const clean = {};
    for (const [k, v] of Object.entries(params)) clean[k] = typeof v === "string" ? v.replace(REMOVED, "").slice(0, QUOTED_LENGTH) : v;
    return { code, params: clean, message: noteMessage(code, clean) };
}
