// Cell values shared by all readers, from cleaning raw input to inferring and converting a column.
import { isDateMs, parseIso } from "./time.js";
import { CONTROLS, HIDDEN, cut } from "./util.js";

/**
 * @typedef {import("./import-table.js").ImportHints} ImportHints
 * @typedef {import("./import-table.js").ImportType} ImportType
 */

/** The column types a loaded table can have (`encode`'s, without "null"). */
export const IMPORT_TYPES = Object.freeze(["string", "number", "date", "boolean"]);

// controls and invisible characters (util.js); tab, line feed and carriage return become spaces
export const REMOVED = new RegExp(`${CONTROLS.source}|${HIDDEN.source}`, "gu");
const REMOVED_ANY = new RegExp(REMOVED.source, "u");
const BREAKS = /[\t\r\n\u2028\u2029]+/g;

/**
 * Text without control and direction characters, line breaks and tabs as one space, trimmed.
 * @param {string} text
 */
export function cleanText(text) {
    return text.replace(REMOVED, "").replace(BREAKS, " ").trim();
}

// whole numbers from here on hold no more than 15 to 17 exact digits; from 1e21 on JSON writes them
// with an exponent, as measurements, not as identifiers
const ROUNDED_BELOW = 1e21;

/**
 * Counts a number a double changed before the reader saw it (JSON's 1e999 is Infinity, its
 * 9007199254740993 is 9007199254740992): it can only be noted, by column.
 */
export function countNumber(v, column, counts) {
    if (typeof v !== "number" || Number.isNaN(v)) return;
    const add = (map) => map.set(column, (map.get(column) ?? 0) + 1);
    if (!Number.isFinite(v)) add(counts.tooLarge);
    else if (Number.isInteger(v) && !Number.isSafeInteger(v) && Math.abs(v) < ROUNDED_BELOW) add(counts.rounded);
}

/** The characters of a text that are cleaned; what follows them is cut. */
const LONGEST_CLEANED = 1024 * 1024;

/**
 * A text of a file cleaned before its cells are read, for a format whose cells name texts (a workbook's
 * shared strings): cleaned once, however many cells have it, and counted for the notes in each.
 */
export class CleanText {
    constructor(text, max) {
        this.removed = 0;
        this.cut = 0;
        this.text = cleanString(text, max, this);
    }
}

/**
 * A cleaned value as read: text without control and direction characters, line breaks as spaces,
 * trimmed and cut to `max`; a non-finite number (JSON's 1e999), an invalid date and empty text are
 * null; a nested value is its JSON text. `counts` counts the text changed, where a note says so.
 */
export function cleanValue(v, max, counts = { removed: 0, cut: 0 }) {
    if (v === null || v === undefined) return null;
    switch (typeof v) {
        case "string":
            return cleanString(v, max, counts);
        case "number":
            return Number.isFinite(v) ? v : null;
        case "boolean":
            return v;
        case "bigint":
            return Number.isSafeInteger(Number(v)) ? Number(v) : String(v);
        case "object":
            if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
            if (v instanceof CleanText) {
                counts.removed += v.removed;
                counts.cut += v.cut;
                return v.text !== null && v.text.length > max ? cleanString(v.text, max, counts) : v.text;
            }
            try {
                const json = JSON.stringify(v) ?? "";
                // an empty object holds no value: a blank cell, as an empty text is
                return json === "{}" ? null : cleanString(json, max, counts);
            } catch {
                return null;
            }
        default:
            return null;
    }
}

function cleanString(s, max, counts) {
    // far more than is kept: replacing in a text of tens of millions of characters takes gigabytes
    const most = Math.max(LONGEST_CLEANED, max);
    let t = s.length > most ? cut(s, most) : s;
    if (REMOVED_ANY.test(t)) {
        t = t.replace(REMOVED, "");
        counts.removed++;
    }
    t = t.replace(BREAKS, " ").trim();
    if (t.length > max || s.length > most) {
        t = cut(t, max);
        counts.cut++;
    }
    // a copy where little is left: V8 keeps the whole text behind a part of it
    if (t.length * 2 < s.length) t = ` ${t}`.slice(1);
    return t === "" ? null : t;
}

/**
 * The hints a table reads its text with: the given ones where they are valid, else "." and the
 * locale's order of day and month (month first for en-US and without a locale).
 * @param {Partial<ImportHints> | undefined} given
 * @param {string} [locale]
 * @returns {ImportHints}
 */
export function tableHints(given, locale) {
    return {
        decimal: given?.decimal === "," || given?.decimal === "." ? given.decimal : ".",
        dateOrder: given?.dateOrder === "dmy" || given?.dateOrder === "mdy" ? given.dateOrder : !locale || /^en-US$/i.test(locale) ? "mdy" : "dmy",
        ...(given?.serialDates ? { serialDates: true } : {}),
        ...(given?.textNumbers === false ? { textNumbers: false } : {})
    };
}

// ---------------------------------------------------------------------------------------------------
// Reading values from text

// English: "," only between groups of three digits ("1,234.5"), so "1,5" is never 15
// a first group of digits never starts with 0: "0,125" and "0.500" are decimals, not 125 and 500
const EN_NUMBER = /^[+-]?(?:(?:[1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;
// an exponent only without groups: "1.234e5" is English
const DE_NUMBER = /^[+-]?(?:(?:[1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,\d+)?|\d+(?:,\d+)?[eE][+-]?\d+)$/;
// only groups of three: "1,234,567" or "1.234.567", a whole number in either notation
const GROUPED = /^[+-]?[1-9]\d{0,2}(?:([.,])\d{3})(?:\1\d{3})*$/;
// a leading zero before another digit: a postcode or an identifier ("01067", "007"), kept as text
const LEADING_ZERO = /^[+-]?0\d/;
// more significant digits than a double holds exactly: an identifier, kept as text
const MAX_DIGITS = 15;
const DOTTED_DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const SLASH_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const TRUE_TEXT = new Set(["true", "wahr"]);
const FALSE_TEXT = new Set(["false", "falsch"]);
/** The longest of these words, in characters. */
const MAX_BOOLEAN = 6;

const pad2 = (x) => String(x).padStart(2, "0");

/** ISO text of a wall-clock date and time; null when the day or time does not exist. */
function isoOf(y, mo, d, h, mi, s) {
    if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || s > 59) {
        return null;
    }
    const t = new Date(Date.UTC(2000, mo - 1, d));
    t.setUTCFullYear(y);
    if (t.getUTCDate() !== d) {
        return null;
    }
    const day = `${String(y).padStart(4, "0")}-${pad2(mo)}-${pad2(d)}`;
    return h === 0 && mi === 0 && s === 0 ? day : `${day}T${pad2(h)}:${pad2(mi)}:${pad2(s)}`;
}

function dateParts(m) {
    return [+m[1], +m[2], +m[3], m[4] === undefined ? 0 : +m[4], m[5] === undefined ? 0 : +m[5], m[6] === undefined ? 0 : +m[6]];
}

/**
 * A date written as text as ISO text; null when it is no date.
 * @param {string} t  trimmed
 * @param {"dmy" | "mdy"} order  for dates with slashes
 */
export function textToDate(t, order) {
    if (t.length > 40) {
        return null;
    }
    if (parseIso(t) !== null) {
        return t;
    }
    let m = DOTTED_DATE.exec(t);
    if (m) {
        const [d, mo, y, h, mi, s] = dateParts(m);
        return isoOf(y, mo, d, h, mi, s);
    }
    m = SLASH_DATE.exec(t);
    if (m) {
        const [a, b, y, h, mi, s] = dateParts(m);
        return order === "mdy" ? isoOf(y, a, b, h, mi, s) : isoOf(y, b, a, h, mi, s);
    }
    return null;
}

function digitCount(t) {
    let n = 0;
    for (let i = 0; i < t.length; i++) {
        const c = t.charCodeAt(i);
        if (c >= 48 && c <= 57) {
            n++;
        }
    }
    return n;
}

/**
 * A number written as text in a notation; null when it is none. English: "1234.5" or "1,234.5"
 * ("1,5" is never 15); German: "1.234,5" or "1234,5".
 * @param {string} t  trimmed
 * @param {"." | ","} decimal
 */
export function textToNumber(t, decimal) {
    if (t.length > 40 || !(decimal === "," ? DE_NUMBER : EN_NUMBER).test(t)) {
        return null;
    }
    const n = Number(decimal === "," ? t.replaceAll(".", "").replace(",", ".") : t.replaceAll(",", ""));
    return Number.isFinite(n) ? n : null;
}

/** Whether a number written as text must stay text: a leading zero or more digits than a double holds. */
function keepsText(t) {
    if (LEADING_ZERO.test(t)) {
        return true;
    }
    // a whole number of more digits than a double holds exactly is an identifier (a long fraction is
    // not), also when its digits are grouped
    return (/^[+-]?\d+$/.test(t) || GROUPED.test(t)) && digitCount(t) > MAX_DIGITS;
}

function textToBoolean(t) {
    if (t.length > MAX_BOOLEAN) return null;
    const s = t.toLowerCase();
    if (TRUE_TEXT.has(s)) return true;
    if (FALSE_TEXT.has(s)) return false;
    return null;
}

// ---------------------------------------------------------------------------------------------------
// Converting values to a type (shared by inference, an override and retype)

const MS_PER_DAY = 86_400_000;
// Excel's day 0 in the 1900 system (serials from 61 on; Excel counts a 29 February 1900 that never was)
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const YEAR_10000 = Date.UTC(10000, 0, 1);

/** The nearest whole second; the last moments of the year 9999, a common "never expires", stay in it. */
function nearestSecond(ms) {
    const second = Math.round(ms / 1000) * 1000;
    return second === YEAR_10000 && ms < YEAR_10000 ? second - 1000 : second;
}

/** ISO wall-clock text of a Date whose UTC fields are the wall clock (as a spreadsheet's dates are read). */
export function dateToIso(d) {
    let ms = d.getTime();
    if (!isDateMs(ms)) {
        return null;
    }
    // a spreadsheet's serial date is a fraction of a day: 08:49:40 can come back as 08:49:39.999
    if (Math.abs(ms - Math.round(ms / 1000) * 1000) <= 2) ms = nearestSecond(ms);
    // "2026-11-10T08:30:00.000Z"; a year before 0 or after 9999 is longer, so what goes is cut from the end
    const iso = new Date(ms).toISOString();
    if (ms % MS_PER_DAY === 0) {
        return iso.slice(0, -"T00:00:00.000Z".length);
    }
    return ms % 1000 === 0 ? iso.slice(0, -".000Z".length) : iso.slice(0, -"Z".length);
}

/**
 * Converters per type: a cleaned value as read -> a value of the type, or undefined when it does not
 * convert (null stays null). Text a number reads in the hint's decimal mark first, then in the other
 * one; with `onlyDecimal` (a mark the caller picked for the column) in the hint's mark alone.
 */
const TO = {
    string(v) {
        if (typeof v === "string") return v;
        if (v instanceof Date) return dateToIso(v) ?? undefined;
        return String(v);
    },
    number(v, hints, onlyDecimal) {
        if (typeof v === "number") return v;
        if (typeof v === "boolean") return v ? 1 : 0;
        if (typeof v === "string") {
            const first = textToNumber(v, hints.decimal);
            return first ?? (onlyDecimal ? undefined : textToNumber(v, hints.decimal === "," ? "." : ",")) ?? undefined;
        }
        return undefined;
    },
    date(v, hints) {
        if (v instanceof Date) return dateToIso(v) ?? undefined;
        if (typeof v === "string") return textToDate(v, hints.dateOrder) ?? undefined;
        if (typeof v === "number" && hints.serialDates && v > 0 && v < 2_958_466) {
            return dateToIso(new Date(nearestSecond(EXCEL_EPOCH + v * MS_PER_DAY))) ?? undefined;
        }
        return undefined;
    },
    boolean(v) {
        if (typeof v === "boolean") return v;
        if (typeof v === "number") return v === 1 ? true : v === 0 ? false : undefined;
        if (typeof v === "string") {
            const b = textToBoolean(v);
            if (b !== null) return b;
            if (v.length > MAX_BOOLEAN) return undefined;
            const s = v.toLowerCase();
            if (s === "yes" || s === "1") return true;
            if (s === "no" || s === "0") return false;
        }
        return undefined;
    }
};

/**
 * Converts one column's values as read to a type.
 * @param {unknown[]} raw
 * @param {ImportType} type
 * @param {ImportHints} hints
 * @param {boolean} [onlyDecimal]  numbers in text read in `hints.decimal` alone
 * @returns {{ values: unknown[], failed: number }}
 */
export function convertColumn(raw, type, hints, onlyDecimal = false) {
    if (type === "string" && raw.every((v) => v === null || typeof v === "string")) {
        return { values: raw, failed: 0 };
    }
    const to = TO[type];
    const values = new Array(raw.length);
    let failed = 0;
    for (let i = 0; i < raw.length; i++) {
        const v = raw[i];
        if (v === null) {
            values[i] = null;
            continue;
        }
        const out = to(v, hints, onlyDecimal);
        if (out === undefined) {
            values[i] = null;
            failed++;
        } else {
            values[i] = out;
        }
    }
    return { values, failed };
}

/**
 * The type of a column from its values as read, and how its text was read: dates before numbers
 * ("10.11.2026" is a date, not 10112026), a leading zero or a long number keeps text, and the number
 * notation the column's text fits (the hint's decimal mark first when it fits both).
 * @param {unknown[]} raw
 * @param {ImportHints} hints
 * @returns {{ type: ImportType, dateOrder?: "dmy" | "mdy", ambiguousOrder?: boolean, decimal?: "." | ",", ambiguousDecimal?: boolean, example?: string, point?: number, comma?: number }}
 */
export function inferColumn(raw, hints) {
    let numbers = 0;
    let booleans = 0;
    let dates = 0;
    let texts = 0;
    for (const v of raw) {
        if (v === null) continue;
        if (typeof v === "number") numbers++;
        else if (typeof v === "boolean") booleans++;
        else if (v instanceof Date) dates++;
        else texts++;
    }
    const filled = numbers + booleans + dates + texts;
    if (filled === 0) {
        return { type: "string" };
    }
    if (texts === 0) {
        // values with types of their own (a spreadsheet, JSON): one kind is that type, a mix is text
        if (numbers === filled) return { type: "number" };
        if (booleans === filled) return { type: "boolean" };
        if (dates === filled) return { type: "date" };
        return { type: "string" };
    }
    if (texts !== filled) {
        // text next to typed values: dates and ISO text are dates, anything else is text
        if (numbers === 0 && booleans === 0 && raw.every((v) => v === null || v instanceof Date || (typeof v === "string" && parseIso(v) !== null))) {
            return { type: "date" };
        }
        return { type: "string" };
    }
    if (hints.textNumbers === false) {
        return { type: raw.every((v) => v === null || parseIso(/** @type {string} */ (v)) !== null) ? "date" : "string" };
    }
    return inferText(/** @type {Array<string | null>} */ (raw), hints);
}

/**
 * Which number notations a column of text fits, value by value: English, German, and whether a value
 * reads as a different number in each ("1,234", "1.500"), so the choice needs a note. Also used when
 * a person makes a text column a number (applyTypes).
 */
function numberNotations() {
    /** @type {{ en: boolean, de: boolean, example: string | null, point: number, comma: number }} example: the first value both notations read, as different numbers; point, comma: its number in each */
    const fits = { en: true, de: true, example: null, point: 0, comma: 0 };
    return {
        fits,
        /** @param {string} t */
        add(t) {
            if (keepsText(t)) {
                fits.en = false;
                fits.de = false;
                return;
            }
            const en = textToNumber(t, ".");
            const de = textToNumber(t, ",");
            if (en === null) fits.en = false;
            if (de === null) fits.de = false;
            if (fits.example === null && en !== null && de !== null && en !== de) {
                fits.example = t;
                fits.point = en;
                fits.comma = de;
            }
        },
        /** @param {ImportHints} hints */
        result(hints) {
            if (!fits.en && !fits.de) return { type: /** @type {const} */ ("string") };
            /** @type {"." | ","} */
            const decimal = fits.en && fits.de ? hints.decimal : fits.en ? "." : ",";
            // the column fits both and a value reads as different numbers in them: the choice needs a note.
            // A value only one notation fits ("5,5") decides the column: "1,234" next to it is 1.234, no note.
            const ambiguous = fits.en && fits.de && fits.example !== null;
            return { type: /** @type {const} */ ("number"), decimal, ...(ambiguous ? { ambiguousDecimal: true, example: fits.example, point: fits.point, comma: fits.comma } : {}) };
        }
    };
}

/**
 * The type of a column of text.
 * @param {Array<string | null>} raw
 * @param {ImportHints} hints
 * @returns {{ type: ImportType, dateOrder?: "dmy" | "mdy", ambiguousOrder?: boolean, decimal?: "." | ",", ambiguousDecimal?: boolean, example?: string, point?: number, comma?: number }}
 */
function inferText(raw, hints) {
    let bool = true;
    let iso = true;
    let dotted = true;
    let slash = true;
    let dayFirst = false;
    let monthFirst = false;
    const numbers = numberNotations();
    for (const t of raw) {
        if (t === null) continue;
        if (bool && textToBoolean(t) === null) bool = false;
        if (iso && parseIso(t) === null) iso = false;
        if (dotted && (!DOTTED_DATE.test(t) || textToDate(t, "dmy") === null)) dotted = false;
        if (slash) {
            const m = t.length <= 40 ? SLASH_DATE.exec(t) : null;
            if (!m) {
                slash = false;
            } else {
                if (+m[1] > 12) dayFirst = true;
                if (+m[2] > 12) monthFirst = true;
            }
        }
        if (numbers.fits.en || numbers.fits.de) numbers.add(t);
        if (!bool && !iso && !dotted && !slash && !numbers.fits.en && !numbers.fits.de) {
            return { type: "string" };
        }
    }
    if (bool) return { type: "boolean" };
    if (iso || dotted) return { type: "date" };
    if (slash && !(dayFirst && monthFirst)) {
        /** @type {"dmy" | "mdy"} */
        const order = dayFirst ? "dmy" : monthFirst ? "mdy" : hints.dateOrder;
        const all = raw.every((t) => t === null || textToDate(t, order) !== null);
        if (all) {
            return { type: "date", dateOrder: order, ambiguousOrder: !dayFirst && !monthFirst };
        }
    }
    return numbers.result(hints);
}

/**
 * How a column's text is read as `type`: as inferred when that is its type; a column of text made a
 * number reads in the notation its values fit (the decimal mark is a column's, never a value's).
 * @param {unknown[]} raw
 * @param {ImportType} type
 * @param {ReturnType<typeof inferColumn> | undefined} own
 * @param {ImportHints} hints
 * @returns {ReturnType<typeof inferColumn> | undefined}
 */
export function readingOf(raw, type, own, hints) {
    if (own && own.type === type) return own;
    if (type !== "number") return undefined;
    const numbers = numberNotations();
    for (const v of raw) {
        // a value that is no number in either notation is no evidence for one (it stays empty, noted)
        if (typeof v === "string" && (textToNumber(v, ".") !== null || textToNumber(v, ",") !== null)) numbers.add(v);
    }
    const read = numbers.result(hints);
    return read.type === "number" ? read : undefined;
}
