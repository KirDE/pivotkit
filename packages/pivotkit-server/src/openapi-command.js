/*
 * The runner loads this module only for pivotkit-server source-from-openapi.
 * It reads the flags and branding, writes the proposed block to stdout and tells the
 * operator on stderr what to review. The reader and generators live behind
 * openapi-source.js.
 */

import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { OpenApiError, cleanText, loadDocumentText, readDocument, shown, sourceFromOpenApi, sourcesDocs } from "./openapi-source.js";
import { TODO_MARK, todoEntries } from "./options/base.js";
import { DOCS_SITE, docsOf, docsUrlProblems } from "./options/branding.js";

/** What the operator reads first on stderr, when the block has a token URL, and when not. */
export const CHECK_FIRST = "The API host and the token URL come from the document; check them before adding credentials.";
export const CHECK_HOST = "The API host comes from the document; check it before adding credentials.";

/**
 * What the command prints on stderr: the check first, then the TODO values, the notes and the texts
 * to review. Every text from the document in it is cleaned already.
 * @param {import("./openapi-source.js").Generated} generated
 * @param {string | null} [docs]  the documentation's base (branding.js docsOf)
 */
export function operatorText(generated, docs = DOCS_SITE) {
    const tokenUrl = Object.values(generated.config.httpSources.backends).some((b) => b.auth?.clientCredentials?.tokenUrl);
    const todos = todoEntries(generated.config);
    const lines = [tokenUrl ? CHECK_FIRST : CHECK_HOST, ""];
    lines.push(`Still to decide: ${todos.length} ${todos.length === 1 ? "value says" : "values say"} ${TODO_MARK}, and the server refuses the configuration until none does:`);
    lines.push(...todos.map(([path, text]) => `  ${path}: ${text}`));
    if (generated.notes.length) {
        lines.push("", "Notes:", ...generated.notes.map((n) => `  - ${n}`));
    }
    if (generated.review.length) {
        lines.push("", "Review these as text the model will read:", ...generated.review.map((r) => `  ${r.path}: ${JSON.stringify(r.text)}`));
    }
    lines.push("", `Add the block to your configuration, fill in every ${TODO_MARK}, then run pivotkit-server check-config and check-source ${generated.id}.${docs === null ? "" : ` Docs: ${sourcesDocs(docs, "openapi")}`}`, "");
    return lines.join("\n");
}

/** The command's usage line. */
const USAGE = 'pivotkit-server source-from-openapi <file or https URL> --operation <operationId | "GET /path"> [--id <source id>] [--backend <name>] [--config <file>]';

/** The command's help. */
export const HELP = `Usage: ${USAGE}

Proposes an HTTP source block from one GET operation of an OpenAPI 3.0 or 3.1 document in JSON
(a file, or an https:// URL fetched without credentials). The block goes to stdout, what you must
check and decide to stderr; every value you must fill in starts with "TODO: ", and the server
refuses the configuration until none does.

Options:
  --operation <id>    the operation: its operationId, or its method and path ("GET /pets/{id}")
  --id <source id>    the source's id (default: the operationId, else the path)
  --backend <name>    the backend's name under httpSources.backends (default: from info.title, else api)
  --config <file>     the server's configuration: the notes link its branding.docsUrl
  -h, --help          this help

Exit: 0 when it wrote a block; 2 on a usage error, a document it does not read, or an operation
that cannot be a source.
Docs: ${sourcesDocs(DOCS_SITE, "openapi")}
`;

const OPTIONS = /** @type {const} */ ({
    operation: { type: "string" },
    id: { type: "string" },
    backend: { type: "string" },
    config: { type: "string" }
});

/**
 * The command: prints the block (JSON) on stdout and what the operator must decide on stderr; 0 on
 * success, 2 on a usage error or a document that gives no source.
 * @param {string[]} argv
 * @param {{ stdout: { write(t: string): unknown }, stderr: { write(t: string): unknown } }} io
 * @param {Parameters<typeof loadDocumentText>[1]} [means]
 */
export async function sourceFromOpenApiCommand(argv, io, means = {}) {
    // A single dash starts no option here. Keep parseArgs from splitting a name like -open-api.json
    // into short options, and read the original words at the tokens' indices.
    const args = argv.map((arg) => (/^-[^-]/.test(arg) ? "-" : arg));
    const { tokens } = parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: false, tokens: true });
    /** @type {Record<string, string>} */
    const flags = {};
    /** @type {string[]} */
    const rest = [];
    for (const token of tokens) {
        if (token.kind === "positional") {
            rest.push(argv[token.index]);
            continue;
        }
        if (token.kind !== "option" || !Object.hasOwn(OPTIONS, token.name)) {
            return usage(io, `unknown option ${shown(argv[token.index])}`);
        }
        const value = token.inlineValue ? token.value : argv[token.index + 1];
        if (!value || (!token.inlineValue && value.startsWith("--"))) {
            return usage(io, `--${token.name} needs a value`);
        }
        if (Object.hasOwn(flags, token.name)) {
            return usage(io, `--${token.name} is given twice`);
        }
        flags[token.name] = value;
    }
    if (rest.length !== 1 || !flags.operation) {
        return usage(io, rest.length !== 1 ? "name one OpenAPI document, a file or an https:// URL" : '--operation names the operation (its operationId, or "GET /path")');
    }
    const read = flags.config === undefined ? { docs: DOCS_SITE } : await configDocs(flags.config);
    if ("problem" in read) {
        return usage(io, read.problem);
    }
    const docs = read.docs;
    try {
        const doc = readDocument(await loadDocumentText(rest[0], means));
        const documentUrl = /^https?:\/\//i.test(rest[0]) ? rest[0] : undefined;
        const generated = sourceFromOpenApi(doc, { operation: flags.operation, id: flags.id, backend: flags.backend, documentUrl, docs });
        io.stdout.write(`${JSON.stringify(generated.config, null, 2)}\n`);
        io.stderr.write(operatorText(generated, docs));
        return 0;
    } catch (e) {
        if (e instanceof OpenApiError) {
            io.stderr.write(`pivotkit-server source-from-openapi: ${cleanText(e.message, 2000)}\n`);
            return 2;
        }
        // anything else (a stack too deep, memory) gets a fixed text: never a stack or a path
        io.stderr.write(`pivotkit-server source-from-openapi: the document could not be read (${cleanText(String(/** @type {any} */ (e)?.name ?? "error"), 40)}); it may be too large or built to exhaust whoever reads it\n`);
        return 2;
    }
}

/**
 * The documentation's base a configuration file names (branding.docsUrl), or what is wrong with the
 * file. Only that key is read: the configuration may still hold the TODO values of an earlier block,
 * which the server refuses.
 * @param {string} file
 * @returns {Promise<{ docs: string | null } | { problem: string }>}
 */
async function configDocs(file) {
    let options;
    try {
        options = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, ""));
    } catch (e) {
        return { problem: `--config: ${/** @type {any} */ (e)?.code === "ENOENT" ? "not found" : /** @type {any} */ (e)?.code ? "cannot be read" : "not valid JSON"}` };
    }
    const given = options?.branding?.docsUrl;
    const problems = given === undefined ? [] : docsUrlProblems(given);
    return problems.length ? { problem: `--config: branding.docsUrl: ${problems.join("; ")}` } : { docs: docsOf(options) };
}

/** A usage error: the message and the usage line, exit 2. */
function usage(io, message) {
    // the pointer to the help in the form every program of pivotkit ends a usage error with
    io.stderr.write(`pivotkit-server source-from-openapi: ${message}; run "pivotkit-server source-from-openapi --help"\nUsage: ${USAGE}\n`);
    return 2;
}
