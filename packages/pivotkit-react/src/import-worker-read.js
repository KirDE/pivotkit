/*
 * What the import worker (import-worker.js) does with a message: reads its file with
 * pivotkit-core/import's built-in readers and posts "progress", then one "done" (the table) or
 * "error" (code, message, details). A module of its own, so test/import.test.js runs this code in
 * place of a worker.
 */

import { readFile } from "pivotkit-core/import";

/**
 * @param {{ data?: { file?: any, options?: object } }} event  { file, options } (plain data)
 * @param {(message: object) => void} post
 */
export async function handle(event, post) {
    const { file, options } = event.data ?? {};
    try {
        const table = await readFile(file, { ...options, plugins: [], onProgress: (/** @type {any} */ progress) => post({ type: "progress", progress }) });
        post({ type: "done", table });
    } catch (error) {
        const e = /** @type {any} */ (error);
        post({ type: "error", error: { code: typeof e?.code === "string" ? e.code : undefined, message: String(e?.message ?? e), details: e?.details && typeof e.details === "object" ? { ...e.details } : {} } });
    }
}
