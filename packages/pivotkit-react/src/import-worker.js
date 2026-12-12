/*
 * The import worker (pivotkit-react/import-worker, dist/import-worker.js): reads a file with
 * pivotkit-core/import's built-in readers (CSV, TSV, text, JSON) off the page, so a large file does not
 * stop the report. import-run.js starts it per file through the host's `importWorker` and ends it when
 * the file is read or the read is cancelled. Protocol: "ready" once loaded; then { file, options }
 * (plain data) in, "progress" and one "done" (the table) or "error" (code, message, details) out. A
 * plugin's reader never runs here: plugins are functions of the page. What a message does is
 * import-worker-read.js.
 */

import { handle } from "./import-worker-read.js";

const scope = /** @type {any} */ (globalThis);

scope.onmessage = (/** @type {MessageEvent} */ event) => handle(event, (message) => scope.postMessage(message));

scope.postMessage({ type: "ready" });
