// Public types of the element's properties and events. The element ships its own declarations,
// so its users need neither pivotkit-core nor pivotkit-react for their types.
export {};

/**
 * A view of pivotkit-core (the report template): plain JSON with field names only, normalized against
 * the data by the report; anything unknown is dropped. The full type is pivotkit-core's `View`.
 * @typedef {{ rows?: string[], cols?: string[], values?: Array<{ field?: string | null, agg?: string, format?: string | null, [key: string]: unknown }>, [key: string]: unknown }} PivotView
 */

/**
 * @typedef {object} Template  a saved view of the Views menu: a view, or a view file (its text or object)
 * @property {string} [name]  shown in the menu; default the view file's name
 * @property {PivotView} [view]
 * @property {Record<string, unknown> | string} [file]  a view file ("pivotkit-view") instead of `view`
 * @property {"shared" | "user"} [scope]  the group: "Shared views" or "My views"; default "user"
 *   for a deletable entry, else "shared"
 * @property {boolean} [deletable]  offers a delete button (pivot-template-delete)
 */

/**
 * @typedef {object} FieldDefaults  the host's settings for a field, as pivotkit-react's
 * @property {string} [agg]  aggregator of a new value, when it fits the field's type ("average" for durations)
 * @property {string} [format]  a format of pivotkit-core ("duration:h", "currency:EUR") for a new value,
 *   and for the field's own numbers in the drill-down unless `drillFormat` is set
 * @property {string} [drillFormat]  the format of the field's values in the drill-down ("text": an identifier as it is)
 * @property {Array<string | number | boolean | null>} [order]  the field's own order of items on Rows or Columns
 * @property {string} [label]  the name shown for the field; views keep the field's own name
 * @property {string} [description]  plain text shown with an "i" next to the field, in its menu and on its headers
 * @property {string} [href]  an https link shown as "Learn more" with the description
 * @property {"string" | "number" | "date" | "boolean"} [type]  the type the field's column is read as
 */

/**
 * @typedef {object} TipDismiss  the detail of pivot-tip-dismiss
 * @property {string | null} id  the tip dismissed, "*" when every tip was switched off, null when tips came back
 * @property {string[]} dismissed  every dismissed id now: set it as `dismissedTips` next time
 */

/**
 * @typedef {object} CellClick  the detail of pivot-cell-click
 * @property {any[]} row  key path of the row ([] is the grand total)
 * @property {any[]} col  key path of the column
 * @property {unknown} value  the raw value of the cell
 * @property {number | undefined} valueIndex
 * @property {string | undefined} text  the value as shown
 * @property {number} count  source rows behind the cell
 * @property {object[]} rows  the first `drillDownLimit` of them: the host's row objects
 */

/**
 * @typedef {object} ExportFile  the detail of pivot-export: a file before its download, or a text
 *   before it goes on the clipboard
 * @property {"xlsx" | "csv" | "png" | "html" | "svg" | "print" | "json" | "data-csv" | "data-json" | "copy-table" | "copy-json" | "copy-chart" | "drill-copy" | "drill-json" | "drill-csv" | "drill-xlsx"} kind
 *   "html": the HTML report; "svg": the chart as SVG; "print": the HTML report before it is printed
 *   (respondWith(false) prints nothing); "json": the view file (Views, "Download view"); "data-csv",
 *   "data-json": Export → Source data, every row of the data shown as it is; "copy-table",
 *   "copy-json": Export → Copy table, Copy data as JSON; "copy-chart": Export → Copy chart image, the
 *   PNG before it goes on the clipboard; "drill-*": the drill-down panel's Export menu
 * @property {boolean} [formulaGuard]  a CSV file ("csv", "data-csv", "drill-csv"): false for "CSV,
 *   unchanged", whose texts a spreadsheet may run as formulas
 * @property {string} fileName  with the extension ("pivot.xlsx"); for a copy the name it would have as a file
 * @property {Blob} blob
 * @property {string} [text]  a copy's text
 * @property {{ shown: number, count: number }} [rows]  a drill-down export: the rows it holds and the rows behind the value
 */

/**
 * @typedef {object} TemplateSave  the detail of pivot-template-save
 * @property {string} name
 * @property {PivotView} view  the normalized view to store
 * @property {"shared" | "user"} scope  where it goes: "user", the user's own views
 * @property {{ id: string, name?: string, params?: Record<string, string> } | null} source  the data
 *   shown, as a view file names it (a loaded workbook's sheet in `params.sheet`); null without a source id
 * @property {(result: unknown) => void} respondWith  call it in the listener with the promise of the
 *   host's save: "Saved" shows when it resolves, the error's message when it rejects
 */

/**
 * @typedef {object} TemplateDelete  the detail of pivot-template-delete
 * @property {string} name
 * @property {"shared" | "user"} scope  the entry's group
 * @property {(result: unknown) => void} respondWith  as for pivot-template-save: the entry goes when
 *   the promise resolves (the host then sets `templates` without it)
 */

/**
 * @typedef {object} TemplatePublish  the detail of pivot-template-publish (with `can-publish`)
 * @property {string} name
 * @property {PivotView} view  the user's view to publish as a shared view
 * @property {{ id: string, name?: string, params?: Record<string, string> } | null} source  the data shown, as for pivot-template-save
 * @property {(result: unknown) => void} respondWith  as for pivot-template-save: "Published" shows
 *   when the promise resolves (the host then sets `templates` with the new shared entry)
 */

/**
 * @typedef {object} SourceEntry  data the page can show (`sources`), as the report names it
 * @property {string} id
 * @property {string} [name]
 */

/**
 * @typedef {object} DataLoad  the detail of pivot-data-load: the data shown changed (with allow-import)
 * @property {"load" | "original" | "undo" | "redo" | "restore"} cause  a file loaded ("load": preventDefault()
 *   refuses it, the data stays), the page's data shown again, one of those undone or redone, or the
 *   file shown again by an element with storage-key put back into the page ("restore")
 * @property {{ id?: string, name?: string } | null} source  the data shown now: the file's (its id names
 *   the views kept for it), or the element's source-id and source-name
 * @property {{ name: string, size: number, type: string, pasted?: true } | null} file  `pasted`: pasted text, not a file
 * @property {string | null} sheet  the sheet of a workbook
 * @property {number} rows
 * @property {Array<{ name: string, type: string }>} columns
 * @property {Array<{ code: string, params: Record<string, unknown>, message: string }>} notes  the readers' notes ("load")
 */

/**
 * @typedef {object} ServerState  the detail of pivot-server-state: a report with server-url, what it does now
 * @property {"loading" | "ready" | "refused" | "linkRefused" | "linkInvalid" | "unfit" | "expired" | "signIn" | "signInLarge" | "large" | "unreachable" | "busy"} state
 *   the failed states as docs/reference/live-rows.md lists them
 * @property {string} source
 * @property {boolean} shown  the report shows rows from an earlier read meanwhile
 * @property {string} [code]  the server's error code
 * @property {number} [status]
 * @property {string} [requestId]  to quote to IT support
 * @property {number} [rows]  "ready": the rows read
 * @property {string} [dataAsOf]  "ready": as the server says
 */

/**
 * @typedef {object} ReaderPlugin  a reader plugin of pivotkit-core/import, contract version 1 (pivotkit-xlsx)
 * @property {1} apiVersion
 * @property {"reader"} kind
 * @property {string} name
 * @property {string} label
 * @property {readonly string[]} accept
 * @property {() => Promise<unknown>} load
 */

/**
 * @typedef {{ columns: string[], types?: Array<"string" | "number" | "date" | "boolean" | null>, data: unknown[][] }} ColumnarData
 *   one array per column, as pivotkit-core's encode takes it
 */

/**
 * @typedef {object} SourceSwitch  the detail of pivot-source-switch: the user chose to switch to the
 *   data a loaded view was made for; show that data and set `defaultView` to `view`
 * @property {SourceEntry} source  the entry of `sources`
 * @property {PivotView} view  the view as the file has it (made for that data, not normalized here)
 * @property {string} [name]  the view's name in the file
 */

/**
 * @typedef {string | { en: string, de?: string }} HelpText  one text for every language, or English and German
 * @typedef {object} HelpTopicInput  a question of the page's own in the help
 * @property {string} id  letters, digits, "-" and "_"; not a built-in question's id
 * @property {HelpText} question
 * @property {HelpText} answer  shown as text; a line break starts a paragraph
 * @property {HelpText} [group]  a heading of its own, or a built-in group's id; without it "General"
 * @property {string | false} [docs]  the address "Read more" opens, or false for none
 * @property {{ target: string, text?: HelpText }} [show]  "Show me" rings the page's element with the id `target` (like `id`) and its card says `text`, else the answer's first paragraph
 * @typedef {object} HelpTopicsInput  the help's questions (helpTopics)
 * @property {boolean | string[]} [builtIn]  true (default) every built-in question, false none, a list of ids only those
 * @property {HelpTopicInput[]} [own]  the page's own questions, listed first
 */
