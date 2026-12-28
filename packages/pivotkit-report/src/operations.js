/*
 * The operations of pivotkit's front ends without a browser, as one table: the command line
 * (pivotkit-cli), the MCP server (pivotkit-mcp) and a REST service. Each entry has its name, its
 * words (title, description), its input and output as JSON Schema, how it is reached over HTTP, what
 * it needs from its front end, and `run(input, env)`. A front end brings the `env` (where data comes
 * from, where a link points to) and decides what happens with a file `run` returns; the table holds
 * no file system, network or protocol code, so it runs in Node and in the browser alike.
 *
 *   const { result, file } = await OPERATIONS.render_view.run({ source: "sales", view, format: "xlsx" }, env);
 *
 * The JSON Schemas carry no "$schema" key: they are draft 2020-12 (what MCP's SDK and OpenAPI 3.1
 * read). Errors a front end must handle are OperationError with a code of OPERATION_ERRORS; a view
 * with errors is no error: `ok: false` with its findings.
 *
 * This entry, pivotkit-report/operations, lists the operations in order. Each has a module in
 * operations/ with its words, schemas and run. The same directory holds their shared parts.
 */

import { CREATE_LINK } from "./operations/create-link.js";
import { DESCRIBE_SOURCE } from "./operations/describe-source.js";
import { DESCRIBE_VIEW } from "./operations/describe-view.js";
import { DRAFT_SCHEDULE } from "./operations/draft-schedule.js";
import { GET_VIEW_GUIDE } from "./operations/get-view-guide.js";
import { LIST_SOURCES } from "./operations/list-sources.js";
import { RENDER_VIEW } from "./operations/render-view.js";
import { SUGGEST_VIEW } from "./operations/suggest-view.js";
import { VALIDATE_VIEW } from "./operations/validate-view.js";

export { checkInput } from "./operations/check-input.js";
export { OPERATION_ERRORS, OperationError } from "./operations/errors.js";
export { FINDING_TEXT, findingOf, findingText } from "./operations/findings.js";
export { LAYOUT_NOTE_SEVERITY, viewOfLayout } from "./operations/layout.js";
export { GROUP_MAX } from "./operations/schemas.js";
export { VIEW_GUIDE, exampleViews } from "./operations/view-guide.js";

/** @typedef {import("./operations/errors.js").OperationErrorDetails} OperationErrorDetails */
/** @typedef {import("./operations/findings.js").Finding} Finding */
/** @typedef {import("./operations/definition.js").OperationEnv} OperationEnv */
/** @typedef {import("./operations/definition.js").SourceData} SourceData */
/** @typedef {import("./operations/definition.js").SourceInfo} SourceInfo */
/** @typedef {import("./operations/definition.js").OperationOutcome} OperationOutcome */
/** @typedef {import("./operations/definition.js").Operation} Operation */

const entries = [LIST_SOURCES, DESCRIBE_SOURCE, SUGGEST_VIEW, GET_VIEW_GUIDE, VALIDATE_VIEW, DESCRIBE_VIEW, RENDER_VIEW, CREATE_LINK, DRAFT_SCHEDULE];

/** @type {Readonly<Record<string, Operation>>} */
export const OPERATIONS = Object.freeze(Object.fromEntries(entries.map((op) => [op.name, op])));

/** The operations' names, in the table's order. */
export const OPERATION_NAMES = Object.freeze(Object.keys(OPERATIONS));
