/** The worker URLs of another origin said once in the console. */
const refusedWorkers = new Set();

/** Where the worker is from the module this code lands in (build.js: the bundle's layout). */
const IMPORT_WORKER = typeof __PIVOTKIT_IMPORT_WORKER__ === "string" ? __PIVOTKIT_IMPORT_WORKER__ : "./import-worker.js";

/**
 * Starts the import worker: the package's (dist/import-worker.js, next to this module's chunk), or
 * the app's own copy at `url` (importWorkerUrl, relative to the page) where a bundle moved the module
 * away from it (#194). CSV and JSON files are read off the page. A file of the page's origin, never
 * blob:, so a policy with script-src 'self' allows it; a URL of another origin is refused here (a
 * browser would refuse it too, Firefox with a SecurityError in the console). Where it cannot start,
 * the report reads on the page.
 * @param {string | URL | null | undefined} url
 */
export const startImportWorker = (url) => {
    const at = url ? new URL(String(url), document.baseURI) : new URL(IMPORT_WORKER, import.meta.url);
    if (url && at.origin !== location.origin) {
        if (!refusedWorkers.has(at.href)) {
            refusedWorkers.add(at.href);
            console.warn(`pivotkit: importWorkerUrl ${JSON.stringify(at.href.slice(0, 80))} is not of the page's origin; files are read on the page`);
        }
        throw new Error("import worker of another origin");
    }
    return new Worker(at, { type: "module" });
};
