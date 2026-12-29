import { normalize } from "node:path";

/** The benchmark's root URL opens the page. Other URLs name files below dist/. */
export function filePath(url, normalizePath = normalize) {
    const { pathname } = new URL(url, "http://x");
    return normalizePath(decodeURIComponent(pathname)).replace(/^[/\\]+/, "") || "index.html";
}
