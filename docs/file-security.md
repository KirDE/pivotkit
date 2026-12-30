---
title: Views and files
description: How pivotkit checks a saved view, displays text, writes exports and limits the work of reading a file.
---

# Views and files

A report can use a view or a file from someone else. These checks apply to that input.
They do not decide who may see the data: [pivotkit is not access control](security.md#pivotkit-is-not-access-control).

## Views are untrusted input

- A view holds **names only**, and values chosen in it: in its filters, sort, collapsed groups, and
  chart. Those are plain values of the data, and a shared view gives them away. See [Privacy](reference/view-file.md#privacy).
    - Field names are resolved against the data's columns.
    - Aggregators, formats, filter operators, "show as" calculations and chart types are resolved
      against fixed lists.
    - Colours are checked against `#rgb` and `#rrggbb`.
    - A name is never evaluated as code. It is never used as an object key without an own-property
      check.
- A view from a link, a pasted text, a file or the tab's storage is the same input. It goes through
  `normalize()` against the data, and pivotkit says in plain words what it left out.
- A link is capped at 32,000 characters and its view at 1,000,000 characters. pivotkit enforces the
  caps while it inflates the link, 1 KiB of input at a time. So a small crafted link can neither make
  a large allocation nor keep the page busy ([Sharing](concepts/sharing.md)).
- The tips' list in `localStorage` holds dismissed tips and the help switches. pivotkit reads it as
  JSON and keeps only entries that are one of the known ids. Anything else, or text that is no JSON,
  reads as an empty list.
- Templates are views too ([Templates and shared views](concepts/templates.md)):
    - Every name in the Views menu, the host's `templates` included, is plain text. Control, bidi and
      zero-width characters are removed. A name has at most 120 characters.
    - `parseTemplates` reads a list from a server, the browser store or an OpenAPI document's
      `x-pivotkit-views`. It caps the list's text at 5,000,000 characters and its entries at 500
      before it reads them, and reads own properties only.
    - The browser store's text is not parsed at all above 500,000 characters.
    - Every view is normalized when it is loaded. A published view leaves the report normalized.
    - `templatesFromSchema` follows local references only and fetches nothing.
    - The report only shows what the host allows (`canPublish`, `deletable`). The host's server must
      check who may save, publish or delete, and validate every view it receives.
- `chartOptions` belongs to the host, but is often JSON from a server. pivotkit cleans it, so nothing
  in it is markup, an address or run ([Charts](concepts/charts.md#chartoptions-for-developers)):
    - Only plain JSON values pass, up to a depth and a size. Prototype keys and functions are dropped.
    - The ECharts options that are markup or addresses are dropped too: a string `formatter`, `rich`,
      `link`, `image` and the tooltip's element.
    - Colours, fonts, the cursor and the tooltip's settings pass only as plain CSS, without `url()`.
- A bad view does not throw. pivotkit drops what it cannot use and reports it. See
  [Views and saved views](concepts/views.md#a-view-is-user-input).
- A filter's values are checked like its names:
    - A `compare` value is a number or a calendar day: `"2022-03-01"` or wall-clock milliseconds,
      within what a `Date` holds.
    - A `relative` count is capped at 500.
    - Today, for a relative range, is `options.now` of `computePivot` or the current time, read in the
      data's time zone. So a saved relative view gives different results on different days, by design
      ([Filters](concepts/filters.md#relative-date-ranges)).
- A view cannot ask for unbounded work:
    - Its size and its parts are capped: 8 fields per axis, 16 values.
    - The work of a pivot is computed before it starts.
    - The groups, the aggregated cells, the text of lists and of exports, and every dense structure are
      counted against [limits](concepts/limits.md#limits) before or while they are allocated. Dense structures are
      the rows x columns of a table and the data points of a chart.
    - Over a limit, pivotkit throws `PivotkitError` with `LIMIT_EXCEEDED`. The UI shows a message
      that says which limit was hit and what to change.

## Data is text, never markup

Field names, values and labels are rendered as text: by React, or by `textContent` in your own
renderer. A value like `<img src=x onerror=alert(1)>` shows as those characters. A browser test checks it with a
data set of labels that look like HTML.

Field labels and descriptions (`fieldDefaults`) are plain text too, capped in length. A "Learn more"
link is shown only for an absolute `https:` URL, and it opens with `rel="noopener noreferrer"`.

`fieldDefaultsFromSchema` treats a JSON Schema or OpenAPI document as data:

- It follows references inside the document only.
- It fetches nothing and runs nothing.
- It caps the fields, texts, enum entries, reference depth and the number of schema objects it reads.

## Exports

- **CSV for Excel** (every CSV file, unless the unchanged one is asked for): text that a spreadsheet
  would run as a formula gets a `'`. A spreadsheet need not split a file at its own separator: a German
  Excel splits a file with `,` at `;`. The guard holds for `,`, `;`, `|` and a tab alike.

    | Text | Written | Why |
    | --- | --- | --- |
    | starts with `=`, `@`, `+` or `-`, also as `＝`, or with a tab or a carriage return | `'=2+3` | it starts a formula, in a field's name too, also after spaces and invisible characters |
    | `-5%`, `-1.234,5`, `+49 30 123`, `-10 – 0` | as it is | the whole text is a number or a number range |
    | `Meet;=2+3`, `a;-F(1)` | `Meet;'=2+3`, `a;'-F(1)` | a cell can start after another separator or a line break. There `+`, `-` and `@` count only before a call, a reference to another sheet written with `!`, or a program: `Milk; - Bread` stays. A later cell of the line counts too, since another program's cell can go on there: next to `Great!` it gets the `'` |
    | `a,;` | `"a,;'"` | the closing quote would open a cell that takes in the next lines. In a file of one column only a text with a line break gets this `'` |
    | `sep=;` or `ID` first in the file | `'sep=;`, `"ID"` | Excel reads them as the separator or as another format. `ID` only without a byte order mark |

- **Not covered**: a program that splits at a space or ignores quotes, and `-A1` inside a text (it only computes).
- **CSV, unchanged** (in the menus by default, also on pivotkit-server's viewer page; `formulaGuard: false`; `--formula-guard off`):
  no guard, for programs. A CSV rendered by the REST service or an MCP tool is always guarded. [Turn it off](use/export.md#csv-for-excel-or-unchanged)
  where readers open every CSV in a spreadsheet or the data holds texts from strangers: a spreadsheet runs them.
- **Copies** (Copy table, the drill-down's Copy): the `'` at a text's start only. Excel can split pasted
  text where "Text to Columns" last did, and a formula inside a text can start there. They and the CSV for
  Excel leave bidi controls out (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to U+206F).
- **JSON**: every text as it is, since programs read it. One that turns it into CSV applies its own guard.
- **XLSX**: text is written as inline strings, never as formulas, and without bidi controls.
  pivotkit-core writes the XML itself. Excel's sheet limits are checked before writing.
- **HTML report and SVG** ([pivotkit-report](reference/report.md)):
    - Every text is escaped and loses its bidi controls, in the SVG also a numeric reference to one.
    - A [print template](reference/print-template.md) is trusted like code. It may hold placeholders
      only in text and in a few attributes. pivotkit checks that before it renders anything.
    - The report's Content-Security-Policy loads and runs nothing. Its chart is an image.
    - The SVG is checked element by element: no script, event attribute, link or style attribute.
    - Printing from the page fills a frame sandboxed without scripts.
- Downloads use a blob URL on an `<a download>`. Nothing is sent anywhere. File names are made safe:
  path separators and characters a file system refuses are replaced, bidi controls removed. With
  `onExport`, or the cancelable `pivot-export` event, your page gets every file and every copy of the
  report's data first, and can keep it instead.
- **Copy link** and **Copy view as JSON** in the Views menu do not pass `onExport`. They hold no rows,
  but the view with its name and [the values chosen in it](reference/view-file.md#privacy), such as a
  filter's, and the data's id and parameters. The JSON also has the data's name and the fields' types.

## Loaded files are untrusted input

The browser reads a file a person loads ([Loading files](reference/import.md)). Nothing is uploaded,
and a hostile file affects only that person's tab. Its readers treat it as hostile:

- **Limits before the expensive step**:
    - The file's size is checked before a byte is read.
    - Rows, columns and values are checked while they are read.
    - For a workbook, the number of ZIP parts and the size they unpack to are checked from the ZIP's
      directory, before anything is unpacked.
    - Each part is unpacked as a stream. The stream stops when the part would grow beyond the size
      the directory states. So a ZIP bomb or a forged directory cannot unpack more than the limits
      allow.
    - What a workbook may still cost: [Untrusted workbooks](#untrusted-workbooks).
    - A sheet's values are checked against `rows`, `columns` and `importCells` by the row and column
      they stand in, as each cell is read. So a file of a few hundred bytes with a value in row
      300,000 and column XFD never becomes a table of billions of cells.
    - A host can give loaded files lower limits than its own data
      ([`importLimits`](concepts/limits.md#limits-of-a-loaded-file)).
- **Nothing in a file runs**:
    - No formula is evaluated. pivotkit reads a workbook's saved values.
    - A workbook with macros (`.xlsm`, `vbaProject.bin`) is refused.
    - An XML part that declares a document type or entities (`<!DOCTYPE`, `<!ENTITY`) is refused.
      That rules out entity expansion ("billion laughs") and external entities.
    - Nothing is fetched.
- **Names and values are text**:
    - Control characters, invisible format characters and the characters that turn text around
      (U+202E) are removed from column names and values. These are then shown as text, like any
      data.
    - The `params` of a table's notes and the messages of errors quote the file too, for example a
      sheet name or a JSON key. They are cleaned the same way and cut to 256 characters, an error's message to
      1,024. They are still the file's text: show them as text (`textContent`), never as HTML.
    - Text that a spreadsheet would run as a formula stays as it is in the table.
      [Exports](#exports) says which files guard it.
- **Clear refusals**: a file that is something else is refused with what it is and what to do. Such
  files are an `.xls`, a password-protected workbook, or a workbook named `.csv`.
- **Plugins** run with the rights of the page. Use [plugins](reference/plugins.md) whose source you
  can read, pinned to an exact version.
- **In the report** (`allowImport`):
    - The file is read only after a person picked or dropped it. It is shown first in a preview.
    - Only **Load data** replaces the data. The host can refuse it (`onDataLoad`, `pivot-data-load`).
    - Names and values from the file are shown as text in the preview, the field list and the table.
    - A loaded file's table lives only in the tab's memory. A reload brings the host's data back.
    - A view that a person saves or shares holds the values chosen in it, such as a filter's, its
      column names and the file's name (up to 120 characters and a hash). While the file is
      shown, `persistView` [stores nothing](concepts/sharing.md#keeping-the-view-per-tab).
    - Undo keeps at most three data sets, so loading one file after another does not keep every one
      in memory.

### Untrusted workbooks

`unpackedBytes` (500 MiB) bounds how much of a workbook is unpacked, not the memory a read takes.

pivotkit-xlsx is strict. It refuses the whole workbook as `DAMAGED` instead of guessing at a value:

- a part whose tags do not fit: one that is not closed, one closed by another name, a `<` inside a tag
- a cell with two values, a row or cell in the wrong place or order, a type or a cell format the
  workbook does not have, a number cell with anything but a decimal number
- a cell read as empty that holds a value where its type has no place for one, or a text outside the
  elements for one, and an element inside a value
- a cell whose address names another row, a second list of cells, a shared string, a format or a sheet in
  markup for some versions of Excel only, and formats the workbook names but does not hold
- text that is not valid UTF-8 in what is read: the chosen sheet, the shared strings, the formats and the
  list of sheets. The message names the first five cells with such text and how many more there are.
  Other sheets are not checked.
- a day the calendar does not have, such as 30 February, in a date written as text
- a sheet, shared strings and styles that together unpack to more than 64 MiB and 100 times their size
  in the file, before they are unpacked. Sheets of everyday data unpack to 5 to 20 times.
- a file whose parts share bytes, or a part that is read and is in the file twice, in any case of its name

These limits bound what one text, tag or name costs, however many cells, sheets or elements use it. Over
one of them, the workbook is refused as `DAMAGED`:

| What | At most |
| --- | --- |
| One text written in a cell | 1 MiB |
| One tag | 256 KiB |
| One comment or CDATA section | 1 MiB |
| Elements inside each other | 256 |
| The name of an element or a part, a prefix, a namespace, an attribute that is read | 1,000 characters |
| A number format | 255 characters |
| Number formats, cell formats | 5,000 and 150,000 |
| Sheets | 10,000 |

A shared string of more than 1 MiB is cut, not refused. What cells add by naming one text again counts
against `repeatedText` ([Limits](concepts/limits.md#limits)). The shared strings and the formats count
together against `importCells`, plus 1,000 rows for a title block. More stop the read with
`LIMIT_EXCEEDED`. Strings are numbered across the whole workbook, so a small sheet can be refused too.

The time grows with what the sheet unpacks to, the memory with the cells that hold a value. An everyday
sheet takes about 5 times as much memory as it unpacks to, a sheet full of dates about 12 times. At the
default `unpackedBytes` that can be 6 GB, more than a browser tab or Node's default heap holds.
Approximate, with Node 26 on an Apple M4, as the peak memory of the whole process, files of up to 1 MB with
a heap of at most 1 GB. The second row is the worst file of up to 1 MB that we built:

| Workbook | Unpacked | Time | Memory |
| --- | --- | --- | --- |
| 3 MB, 464,000 rows x 20 dates | 200 MB | 10 s | about 2 GB |
| 1 MB, 602,000 rows x 10 dates | 98 MB | 7 s | about 1.2 GB |
| 270 KB, 212,000 rows x 20 dates | 66 MB | 5 s | about 1 GB |
| 157 KB, rows that each declare namespaces | 66 MB | 1 s | about 200 MB |
| 100 KB, texts full of `&amp;` | 66 MB | 2 s | about 280 MB |

For workbooks from people you do not trust:

- Lower `unpackedBytes` and `importCells` to what your workbooks need. Use `importLimits` in the
  report, and `--limit unpackedBytes=104857600` on the [command line](reference/cli.md#files).
- Run a server-side read with a time and memory limit of its own, in a worker or a container.
