/*
 * Opening a text file and reading its rows in steps, shared by the CSV and JSON readers.
 * The encoding comes from a byte order mark, else UTF-16 when the bytes look like it, else strict
 * UTF-8, else Windows-1252 (Excel's "CSV" on a Western Windows), so invalid bytes
 * switch the encoding instead of becoming replacement characters. A byte order mark is final: bytes
 * that do not fit its encoding become replacement characters (U+FFFD). Files that are no text (a
 * workbook, a PDF, binary data) are refused with what they look like. Part of pivotkit-core/import;
 * not part of the public API.
 */

import { bytesOf, fileError, fileName, readOptions } from "./import-table.js";
import { pause } from "./util.js";

/**
 * @typedef {(done: number, total: number, giveTurn?: boolean) => Promise<void> | undefined} RowStep
 * @callback ParseText
 * @param {ReturnType<typeof decodeText>} decoded
 * @param {string} name
 * @param {ReturnType<typeof readOptions>} options
 * @param {RowStep} rowStep
 * @returns {Promise<import("./import-table.js").ImportTable>}
 */

/**
 * Start parsing in the same turn as the read progress report. Each reader checks for an abort again
 * after its first synchronous work: decoding for CSV, JSON.parse for JSON.
 * @param {Blob | ArrayBuffer | Uint8Array} file
 * @param {import("./import-table.js").ReadOptions} options
 * @param {ParseText} parse
 */
export async function readText(file, options, parse) {
    const o = readOptions(options);
    const name = fileName(file, o);
    o.signal?.throwIfAborted();
    const bytes = await bytesOf(file, o.limits, name);
    o.onProgress?.({ phase: "read", done: bytes.length, total: bytes.length });

    // CSV reports characters and pauses between steps. JSON reports rows and pauses at every
    // full step, even the last one.
    function rowStep(done, total, giveTurn = true) {
        o.onProgress?.({ phase: "parse", done, total });
        if (giveTurn) return pause().then(() => o.signal?.throwIfAborted());
    }
    return parse(decodeText(bytes, name), name, o, rowStep);
}

/** What a file is by its first bytes, for the files a text reader is handed by mistake. */
const SIGNATURES = [
    { bytes: [0x50, 0x4b, 0x03, 0x04], what: "a ZIP archive (an Excel workbook .xlsx is one); load it with a spreadsheet reader, or save it as CSV" },
    { bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], what: "an old Excel workbook (.xls) or a password-protected file; save it as .xlsx or CSV" },
    { bytes: [0x25, 0x50, 0x44, 0x46], what: "a PDF document" },
    { bytes: [0x1f, 0x8b], what: "a gzip archive; unpack it first" }
];

const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);

/**
 * True when the bytes look like UTF-16 without a byte order mark: ASCII with a zero byte after each
 * character (little endian, `high` 1) or before it (big endian, `high` 0).
 * @param {Uint8Array} bytes
 * @param {0 | 1} high  the place of the zero byte in each pair
 */
function looksUtf16(bytes, high) {
    const n = Math.min(bytes.length, 4096) & ~1;
    if (n < 8) return false;
    let zeros = 0;
    for (let i = 0; i < n; i += 2) {
        if (bytes[i + high] === 0 && bytes[i + 1 - high] !== 0) zeros++;
    }
    return zeros > n / 2 * 0.9;
}

/**
 * The text of a file's bytes, and the encoding it was read in.
 * @param {Uint8Array} bytes
 * @param {string} file  for messages
 * @returns {{ text: string, encoding: string }}
 */
function decodeText(bytes, file) {
    for (const sig of SIGNATURES) {
        if (startsWith(bytes, sig.bytes)) {
            throw fileError("WRONG_TYPE", file, `this is ${sig.what}, not text.`);
        }
    }
    let encoding;
    let start = 0;
    if (startsWith(bytes, [0xef, 0xbb, 0xbf])) {
        encoding = "utf-8";
        start = 3;
    } else if (startsWith(bytes, [0xff, 0xfe])) {
        encoding = "utf-16le";
        start = 2;
    } else if (startsWith(bytes, [0xfe, 0xff])) {
        encoding = "utf-16be";
        start = 2;
    } else if (looksUtf16(bytes, 1)) {
        encoding = "utf-16le";
    } else if (looksUtf16(bytes, 0)) {
        encoding = "utf-16be";
    }
    const body = bytes.subarray(start);
    let text;
    if (encoding) {
        text = new TextDecoder(encoding, { fatal: false, ignoreBOM: true }).decode(body);
    } else {
        try {
            text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(body);
            encoding = "utf-8";
        } catch {
            text = new TextDecoder("windows-1252", { ignoreBOM: true }).decode(body);
            encoding = "windows-1252";
        }
    }
    // a zero character does not occur in text: the file is binary (or in an encoding not read here);
    // zeros at the end are padding and go. A scan from the end, not a regular expression: /\0+$/
    // would try every zero of a long run again
    let end = text.length;
    while (end > 0 && text.charCodeAt(end - 1) === 0) {
        end--;
    }
    const zero = text.indexOf("\0");
    if (zero !== -1 && zero < end) {
        throw fileError("BINARY", file, "this file holds binary data, not text.");
    }
    return { text: end === text.length ? text : text.slice(0, end), encoding: ENCODING_NAMES[encoding] };
}

const ENCODING_NAMES = { "utf-8": "UTF-8", "utf-16le": "UTF-16 (little endian)", "utf-16be": "UTF-16 (big endian)", "windows-1252": "Windows-1252" };
