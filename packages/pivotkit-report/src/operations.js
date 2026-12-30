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
import { defineOperation } from "./operations/definition.js";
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

/**
 * What an operation gets from its front end. Each operation lists the members it uses in `needs`;
 * a front end that lacks one cannot offer the operation.
 * @typedef {object} OperationEnv
 * @property {(source: string) => Promise<SourceData>} [data]  the data of a source (encoded, or only its fields)
 * @property {() => Promise<SourceInfo[]>} [sources]  the sources this caller may use
 * @property {(source: string) => Promise<{ url: string, key?: string | null } | null>} [link]  where a link to the source's report goes
 * @property {(source: string) => Promise<string | undefined>} [template]  the print template of a source (the operator's, never the caller's)
 * @property {{ init: Function }} [echarts]  the ECharts module, for svg and a report with its chart
 * @property {Partial<import("pivotkit-core").Limits>} [limits]
 * @property {string} [locale]
 * @property {string} [timeZone]
 * @property {Date | number | string} [now]
 * @property {Record<string, unknown>} [renderOptions]  a front end's own render options (the CLI's template, bom, size)
 * @property {boolean} [countShownZeros]  render_view: count numbers rounded to zero in the file without requesting its text as well
 * @property {boolean} [unknownItems]  add itemUnknown findings: an item of an "in" filter on a text field (up to UNKNOWN_ITEMS_DISTINCT distinct values) that is none of the field's values, with the closest one as the suggestion; a front end with an exposure policy passes them on only for fields whose values it lists completely
 * @property {(field: string, code: "itemCase" | "itemUnknown" | "sortNoItems") => boolean} [exposesItems]  whether the caller may learn about the items of a field (its name as the data spells it) by a finding of this code: needed by a front end with an exposure policy. Asked after `data` is read, before an item is looked up, so neither the findings, their count nor the time tells whether an item exists. Only true is a yes. Default: every field
 * @property {(description: { rows: number | null, fields: any[] }) => { rows: number | null, fields: any[] }} [drafting]  what a draft (suggest_view, a layout) may read of the data's description: a front end with an exposure policy takes out the counts and spans it does not show
 */

/**
 * @typedef {object} SourceData
 * @property {import("pivotkit-core").Encoded | Array<{ name: string, type: string }>} data  encoded data, or only the fields (a view file's source.fields)
 * @property {string} name  how a report names the data, as the front end gives it (a source's title, a file's name)
 * @property {boolean} [nameIsFile]  name is a file's name ("quarter.csv"): a report's file named after the data drops its extension ("quarter"); a source's own name ("orders.v2") keeps its dots
 * @property {Finding[]} [notes]  what reading it noticed
 * @property {boolean} [schedulable]  a schedule may run over it (false for a file a person handed in)
 * @property {string} [asOf]  when the data is from: ISO 8601 in UTC to the second ("2026-11-15T08:00:00Z"), made by the front end, never a source's own text
 * @property {{ since: string }} [stale]  the data is the last good one, kept since then, because a fresh load failed
 */

/**
 * @typedef {object} SourceInfo
 * @property {string} id
 * @property {string} title
 * @property {string} [description]
 * @property {"source" | "file"} kind
 * @property {boolean} link  create_link works for it
 * @property {string[]} [linkParams]  the params a link to it may carry, in the page's query string
 * @property {boolean} schedulable
 * @property {Array<{ name: string, type: string, required: boolean, title?: string, description?: string, example?: string | number | boolean, enum?: Array<string | number>, pattern?: string, format?: string, minLength?: number, maxLength?: number, minimum?: number, maximum?: number }>} [params]  the values the source takes (params)
 */

/**
 * @typedef {object} OperationOutcome
 * @property {Record<string, any>} result  what the output schema describes
 * @property {{ bytes: Uint8Array, mediaType: string, extension: string, name: string }} [file]  a file the front end writes, sends or shows
 * @property {number} [cellsCut]  render_view: the count behind the workbook's cellsCut warning
 * @property {number} [shownZeros]  render_view with countShownZeros, for CSV or JSON with numbers shown
 * @property {{ text: string, zeros: number }} [inline]  render_view with input.inline: the result as text for a reader (inlineOf)
 */

/**
 * @typedef {object} Operation
 * @property {string} name
 * @property {string} title
 * @property {string} description  one paragraph: an MCP tool's description, an OpenAPI operation's, a CLI command's help line
 * @property {string | null} cli  the CLI command it is, or null
 * @property {{ method: "GET" | "POST", path: string }} http
 * @property {Readonly<Partial<Record<keyof typeof import("./operations/errors.js").OPERATION_ERRORS, string>>>} [conflicts]  HTTP 409 codes and their reasons on the server, including saving the result
 * @property {Array<keyof OperationEnv>} needs
 * @property {{ readOnly: boolean, idempotent: boolean, writesFile: boolean }} annotations
 * @property {Record<string, unknown>} input  JSON Schema of the input (draft 2020-12)
 * @property {Record<string, unknown>} output  JSON Schema of `result`
 * @property {(input: any, env: OperationEnv) => Promise<OperationOutcome>} run
 */

const entries = [LIST_SOURCES, DESCRIBE_SOURCE, SUGGEST_VIEW, GET_VIEW_GUIDE, VALIDATE_VIEW, DESCRIBE_VIEW, RENDER_VIEW, CREATE_LINK, DRAFT_SCHEDULE];

/** @type {Readonly<Record<string, Operation>>} */
export const OPERATIONS = Object.freeze(Object.fromEntries(entries.map((op) => [op.name, defineOperation(op)])));

/** The operations' names, in the table's order. */
export const OPERATION_NAMES = Object.freeze(Object.keys(OPERATIONS));
