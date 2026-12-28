/*
 * The output directory: pivotkit writes reports and schedule drafts there under names marked as its
 * own (OUTPUT_MARK), one write at a time per directory. output-retention.js counts the files,
 * removes expired reports and drafts and makes room before a write.
 */

import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { writeNew } from "pivotkit-node/files";
import { nameSlug } from "./upload.js";
import { OUTPUT_MARK, makeRoom, outputDir, outputErrorOf, prune } from "./output-retention.js";

export { OUTPUT_MARK, draftBytesCap, draftCap, expiredIn, makeRoom, outputDir, outputErrorOf, prune, reportsIn, waitingDrafts } from "./output-retention.js";

/** Latin letters NFKD does not take apart, written as their base letters ("Ærø" is "AEro"). */
const LATIN_LETTERS = Object.freeze({ ß: "ss", Æ: "AE", æ: "ae", Ø: "O", ø: "o", Œ: "OE", œ: "oe", Ł: "L", ł: "l", Þ: "TH", þ: "th", Đ: "D", đ: "d", Ð: "D", ð: "d", Ħ: "H", ħ: "h", ı: "i", Ŀ: "L", ŀ: "l", Ŧ: "T", ŧ: "t", ĸ: "q", Ŋ: "NG", ŋ: "ng" });
const LATIN_LETTER = new RegExp(`[${Object.keys(LATIN_LETTERS).join("")}]`, "g");

/** Names Windows keeps for devices, also with an extension ("nul.txt", "con.pivotkit-out.csv"). */
const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/;

/** The most characters of a slug before its hash: nameSlug's 80, less "-" and 8 hex characters. */
const HASHED_MAX = 71;

/**
 * The name of a file the services make, from a report's title, so a link and a shell take it as it
 * is: upload.js nameSlug (the store's name part) in lower case, after the Latin letters NFKD keeps
 * whole ("Ærø Łódź" is "aero-lodz"). Where letters of another script are left out, "-" and 8 hex
 * characters of the title's SHA-256 follow ("日本語2" is "2-cf1c61f6"; one without anything left is
 * "report-1b501f78"), so two such titles get two names. A Windows device name gets a "_" first.
 * The title stays the report's own (resource_link's title).
 * @param {unknown} title
 */
export function fileSlug(title) {
    const text = String(title ?? "");
    const latin = text.replace(LATIN_LETTER, (c) => LATIN_LETTERS[/** @type {keyof typeof LATIN_LETTERS} */ (c)]);
    const slug = nameSlug(latin).toLowerCase();
    // a letter that is not A to Z once accents are taken off: nameSlug leaves it out
    const dropped = /\p{L}/u.test(latin.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[A-Za-z]/g, ""));
    const named = dropped ? `${slug === "report" ? "report" : slug.slice(0, HASHED_MAX).replace(/[-.]+$/, "")}-${createHash("sha256").update(text).digest("hex").slice(0, 8)}` : slug;
    return WINDOWS_DEVICE.test(named) ? `_${named}` : named;
}

/** The write running per output directory: one at a time, so a count checked is the count written. */
const writing = new Map();

/** Runs fn after the write before it in this directory has finished. */
async function oneAtATime(dir, fn) {
    const before = writing.get(dir) ?? Promise.resolve();
    const mine = before.then(fn);
    const done = mine.catch(() => undefined);
    writing.set(dir, done);
    try {
        return await mine;
    } finally {
        if (writing.get(dir) === done) {
            writing.delete(dir);
        }
    }
}

/**
 * The modes of the output directory the server makes and of each file it writes there. Reports may
 * hold what a model may not see: only the server's user reads them (0700, 0600), unless a web server
 * serves the directory (output.baseUrl): 0755 and 0644, which the umask can only narrow.
 * @param {{ baseUrl?: string | null }} output  the options' output
 */
export const outputModes = (output) => (output.baseUrl ? { dir: 0o755, file: 0o644 } : { dir: 0o700, file: 0o600 });

/**
 * Writes a file an operation made into the output directory; its name, path and address.
 * @param {boolean} [draft]  a schedule draft (draftCap holds), not a report
 * @param {{ prefix?: string }} [how]  prefix: the start of the stored name (delivery.js: a link's nonce); default 22 random characters under output.baseUrl, else none
 */
export async function writeOutput(context, file, draft = false, how = {}) {
    const dir = outputDir(context);
    if (!dir) {
        return null;
    }
    await prune(context);
    // a directory a web server serves gets names nobody can guess
    const prefix = how.prefix ?? (context.output.baseUrl ? `${randomBytes(16).toString("base64url")}-` : "");
    const name = await oneAtATime(dir, async () => {
        const deleted = await makeRoom(context, dir, file.bytes.length, draft);
        if (deleted) {
            context.log.info("output directory full: the oldest reports deleted", { deleted });
        }
        return writeNew(dir, fileSlug(file.name), `${OUTPUT_MARK}.${file.extension}`, file.bytes, { prefix, mode: outputModes(context.output).file }).catch((e) => Promise.reject(outputErrorOf(e)));
    });
    return {
        name,
        ...(context.output.showPath ? { path: join(dir, name) } : {}),
        ...(context.output.baseUrl ? { url: new URL(encodeURIComponent(name), context.output.baseUrl.endsWith("/") ? context.output.baseUrl : `${context.output.baseUrl}/`).href } : {}),
        mediaType: file.mediaType
    };
}
