---
title: pivotkit-server (REST)
description: The pivotkit REST API for listing sources, checking views and downloading reports. Routes, request data, response headers, errors and the OpenAPI 3.1 document.
---

# pivotkit-server (REST)

`pivotkit-server` serves pivotkit's reports to programs over HTTP. A script, a PowerShell Universal
endpoint, a scheduler or a web app can list data sources, check a [view](view-file.md), render it
into a file and make links. The server runs the same operations as the [MCP server](mcp.md) and the
[command line](cli.md), with the same exposure policy. A program sees of a source what the operator
allows.

The command line is also a client of the server. `pivotkit render`, `validate`, `describe` and
`sources` with `--url` and `--source` run on the server's sources
([With a server](cli.md#with-a-server)).

The package also holds what the MCP server is built on. `pivotkit-server serve` runs the REST
service. When `pivotkit-mcp` is installed beside it, the same command also serves the MCP endpoint
on the same port.

- To try it step by step, see [Getting started: REST service](../getting-started/rest.md).
- To run it as a container, see [Container image](container.md).
- To update it, see [Update an installation](../getting-started/upgrading.md#update).

[REST service settings](rest-settings.md#running){ #running } lists the commands and explains how to
[read the output of `check-config`](rest-settings.md#check-config){ #check-config }.
Use [profiles](rest-settings.md#profiles){ #profiles } to control what each caller may see and
[CORS](rest-settings.md#cors){ #cors } to allow requests from a browser.
See the limits [per caller](rest-settings.md#limits){ #limits } and
[on the output directory](rest-settings.md#output-limits){ #output-limits }.

The REST service is at `/api/v1`, for example `https://reports.example.com/api/v1`. Its
[OpenAPI document](#openapi) is at the server's root.

```bash
npm install --global pivotkit-server pivotkit-mcp
PIVOTKIT_TOKEN=... pivotkit-server serve --config pivotkit.json --auth token   # http://127.0.0.1:3333/api/v1
```

Node 24 or later. It brings [pivotkit-report](report.md), pivotkit-xlsx, ECharts 6 and jose; for
`pivotkit-server cli`, install pivotkit-cli beside it; for the [viewer page](records.md#records-viewer), pivotkit-element. The MCP SDK comes with pivotkit-mcp.

## Routes { #routes }

Every route is under `/api/v1` and answers JSON. The [viewer page](records.md#records-viewer) under `/live/` is a page, no route, and so is the documentation the [container image](container.md#docs) serves under `/docs/`. A `GET` route answers `HEAD` too, without the body.
The routes are RPC-style (`POST /views/validate`), one per operation of the
[operation table](report.md#operations), and the [rows route](records.md#records):

| Route | Operation | What it does |
| --- | --- | --- |
| `GET /sources` | `list_sources` | The sources the caller may use: id, title, whether a link or a schedule works, the parameters a source takes, its [named views](named-views.md#views), and where known its row count and data date ([below](#source-list)) |
| `GET /sources/{id}`, `POST /sources/describe` | `describe_source` | A source's fields with their type, level and counts, the aggregators and filters each works with, example views, its named views. The POST takes `{ "source": "<id>" }` |
| `GET /sources/{id}/views/{name}` | none (REST only) | A [named view](named-views.md#views) itself, for a page's start layout ([below](#named-views)) |
| `POST /views/suggest` | `suggest_view` | A draft view from the source's fields, with the fields it picked (`picks`). A `layout` replaces the parts it gives |
| `GET /views/guide` | `get_view_guide` | How to write a view: its keys, the vocabulary, example views |
| `POST /views/validate` | `validate_view` | Errors and warnings of a view against a source, each with its place and, for a misspelt name, the name meant (`suggestion`) |
| `POST /views/describe` | `describe_view` | A view in plain parts with the same findings |
| `POST /views/render` | `render_view` | The report as `xlsx` (default), `html`, `csv`, `json` or `svg`, saved in the output directory |
| `POST /views/render/file` | `render_view` | The same report as the answer itself, a download ([below](#downloads)) |
| `POST /views/link` | `create_link` | A link that opens the view in the source's report page, with the source's link parameters in the page's query string ([link parameters](../concepts/sharing.md#link-params)). `access` says who opens a live link ([access levels](records.md#records-access)) |
| `POST /schedules/draft` | `draft_schedule` | A draft of a scheduled report for a person to approve. It runs and sends nothing |
| `POST /sources/records` | none (REST only) | The rows of a source for a person who signed in, where a profile allows it ([below](records.md#records)) |
| `POST /sources/records/token` | none (REST only) | A short-lived browser token for the rows of one source, in exchange for a person's token ([browser path](records.md#records-browser)) |

`GET /sources/records` and `GET /sources/describe` answer 405 with `Allow: POST`. A source with the
id `records` or `describe` is still described there for a caller who may use it.

A POST takes its input as JSON (`Content-Type: application/json`), at most 2 MiB. A caller that may
[send its own data](#data) can also send multipart, up to `rest.data.maxBytes`. The
[OpenAPI document](#openapi) holds the input and the answer of each route.

A view with errors is no error. The answer is 200 with `ok` or `valid` false, so check that first.
Its `findings` say what to fix. The [file route](#downloads) answers 422.

`validate`, `render`, `render/file`, `link` and `schedules/draft` take a `layout` instead of a
`view`. A layout is the view by field names (rows, columns, values, groupings), as the command line's
layout flags write it ([layout](report.md#operations)). `validate` and `render` then answer with the
`view` it made. `suggest` takes a layout too, and its parts replace those of the draft.

`render`, `render/file`, `link` and `schedules/draft` also take the name of a
[named view](named-views.md#views) as `view`, such as `"view": "by-region"`. `GET /sources` lists the
names. `GET /sources/{id}/views/{name}` gives the view itself ([below](#named-views)).

`source` is the id of a source the operator configured, or `inline:` for
[data sent in the request](#data). Over REST, the server refuses files by path (`file:`) with
`FILES_NOT_ALLOWED`, whatever `files.allowDirs` allows the MCP server.

The render of [Getting started](../getting-started/rest.md#render) sends this to `POST /views/render`:

```json
{ "source": "sales", "view": { "rows": ["Region"], "values": [{ "field": "Revenue", "agg": "sum" }] }, "format": "xlsx" }
```

Over a source whose fields are `summary` (the default), the report gets no link, and the answer
withholds its content:

```json
{ "ok": true, "findings": [], "uses": ["Region", "Revenue"], "format": "xlsx",
  "mediaType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "dataAsOf": "2026-11-16T00:19:40Z",
  "withheld": ["rows", "columns", "bytes", "content"],
  "output": { "name": "sales.pivotkit-out.xlsx", "mediaType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "filename": "sales.xlsx", "note": "The report is saved on the server; ask the operator how to open it.", "format": "xlsx" },
  "message": "The report is saved on the server; ask the operator how to open it. Its content is not part of this answer: results over fields that are not fully shown (Region, Revenue) stay in the file. Data as of 2026-11-16 00:19 UTC.",
  "requestId": "Ab3_xY9-k2Q" }
```

Over an open source (`"policy": { "default": "show" }`, title Sales), the same request gets a
[download link](delivery.md) and the table's size in `summary`. The token in `url` is shortened here:

```json
{ "ok": true, "findings": [], "uses": ["Region", "Revenue"], "format": "xlsx",
  "mediaType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "dataAsOf": "2026-11-16T00:19:40Z",
  "summary": { "rows": 6, "columns": 2, "sourceRows": 2000, "keptRows": 2000, "truncated": false },
  "output": { "name": "LBYgghNzgES9CtH50Kz7nQ-sales.pivotkit-out.xlsx", "mediaType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "filename": "sales.xlsx", "url": "http://127.0.0.1:3333/downloads/eyJ2IjoxLC...qjt4hRZV3X", "expiresAt": "2026-11-16T01:19:54Z",
    "bound": "none", "note": "Open the link in your browser; it works for 60 minutes.", "format": "xlsx" },
  "message": "The report is saved as \"sales.xlsx\". Open the link in your browser; it works for 60 minutes. Data as of 2026-11-16 00:19 UTC.",
  "requestId": "Ab3_xY9-k2Q" }
```

Every answer that works carries `requestId`, and so does every [problem](#errors). It is the id of
the request's [log lines](operations.md#lines) and its `X-Request-Id` header. Give it to the operator when an
answer looks wrong: they [find its lines and what to change](operations.md#support-codes).

Every answer over a source's data carries `dataAsOf`. `GET /sources` gives it per source where it is
known ([below](#source-list)). `GET /views/guide` reads no data and has none. `dataAsOf` says when
the data is from, in UTC to the second. It is a file's modification time, or a code source's own
time or the time it gave the data. The server parses the time and writes it again in this one form.

A source with parameters takes their values as `params` with its id in a POST body
(`{ "source": "vms", "params": { "customer": "acme" } }`). Such a source is an
[HTTP source](sources.md#http) in the configuration, or a library host's code source.

- Describe such a source with `POST /sources/describe`. `GET /sources/{id}` carries no params, so it
  answers `INVALID_INPUT` for a source with required ones. Its `detail` names
  `POST /sources/describe`.
- `GET /sources` lists the parameters. Its `linkParams` names those a link may carry.
- `POST /views/link` takes only the parameters in `linkParams`, where the source has the list. It
  writes their values into the page's query string
  ([link parameters](../concepts/sharing.md#link-params)). Any other answers `INVALID_INPUT`.
  Without the list, the link carries none, and the answer warns with `paramsNotCarried`.
- The routes take `params` only when a configured source declares any
  ([parameters](mcp.md#configuration)). Otherwise a request with `params` answers `INVALID_INPUT`
  with the `detail` "this server has no source that takes params; leave params out (GET /sources
  lists the sources)".
- Where another source declares parameters, a source without them answers `params` with
  `INVALID_INPUT`, for example "the source sales takes no params".
- A parameter's pattern runs under a time limit. A value it cannot check in time, also on a busy
  server, answers 503 `BUSY` with `retryable: true` ([the limits](mcp.md#configuration)).

`render_view` saves the file in the server's output directory (`output.dir`) and says where in
`output`, which is `null` for a view with errors:

- `output.name` is the stored name.
- `output.filename` is the name a person sees.

Where the report gets a [download link](delivery.md), the link is in `output.url`, with `expiresAt`,
`bound` and `note`, one sentence on how to open it. A report gets a link:

- always, over an [open source](delivery.md): hidden by default with its shown fields listed, or
  every field shown
- over another source only with `results: true` and a bound link

The file's name is `name` from the input, else `title`, else the view's name, else the source's or
the sent data's name with its dots (`orders.v2`), else `report`. The server rewrites it, `name` too,
to lower case with `-` for spaces (`Sales by region` is `sales-by-region`), as
[delivery](delivery.md#configuration) describes. `.pivotkit-out.` goes before the format
(`sales-by-region.pivotkit-out.xlsx`): the mark by which the server knows its own files. A name that is taken gets `-2`, `-3` and so on, since the
server never replaces a file. The [file route](#downloads) saves nothing, and its download keeps the
title as its name.

The field names in these examples are those of the `sales.csv` that `pivotkit example` writes, or
made up. `GET /sources/{id}` lists the fields of your source and views built from them (`fields`,
`examples`).

A csv result is the report's layout, as the HTML report and the workbook show it: a header row per
column field, a row of labels, then a row per group with a total row and column. The file starts
with a UTF-8 byte order mark, so a spreadsheet opens it as UTF-8. The inline `inline.text` has no
byte order mark.

These inputs change how a csv or json result reads:

- `numbers`: how numbers are written.
    - `shown` rounds each number to the decimals the view shows. A sum of 0.1 and 0.2 values is
      `9.6`, not `9.59999999999999`. A format without plain decimals (compact, bytes, a duration)
      keeps about 12 significant digits.
    - `full` keeps 15 significant digits.
    - Without `numbers`, the inline text (`inline.text`) is `shown`. The saved file and the
      [file route](#downloads)'s download are `full`. `numbers` sets both.
    - Where `shown` writes a value as 0 that is not 0, such as a sum of 0.000000001 at two
      decimals, the answer's `message` says so.
- `locale`: the language of the labels and the number format, such as `de-DE`, for a view or layout
  that names none. A csv in `de-DE` uses `;` and the decimal comma, and says "Gesamtergebnis".
    - The labels ("Grand Total", "Sum of") come in the languages pivotkit ships
      ([localisation](localisation.md#built-in-languages)), else in English.
    - Numbers are written in Latin digits, with the decimal mark the locale uses with Latin digits.
      `ar-EG` writes `9.6`, with `,` between cells.
    - A locale that chooses a numbering system (`-u-nu-`, such as `ar-EG-u-nu-arab`) is refused
      with `INVALID_INPUT`, as is a tag the server has no number format for.
- `flatHeader: true`: csv with one header row. Each column says its labels joined with ` / `, without
  the value's name when the view has one value: `Product,East,North,Grand Total`.

xlsx, html and svg ignore `numbers` and `flatHeader`, and json ignores `flatHeader`. The answer's
`message` then says which were ignored.

The inline json is on one line. The saved json file keeps its indentation. In both, every row and
column has `total`: 0 data, 1 subtotal, 2 grand total.

A csv or json result comes back inline (`inline.text`) only when the operator sets
`rest.inline: true` and every field the view uses is `show`.

With `"save": false`, `/views/render` saves nothing (no file, no upload, `output: null`) and answers
inline only, as [inline only](mcp.md#inline-only) describes for `render_view`. The format is then csv
when none is given. Where the result cannot come back inline, the route answers an error, never a
file:

- 400 `INVALID_INPUT` for xlsx, html or svg
- 403 `NOT_ALLOWED` without `rest.inline`, with the policy's `inline: false`, or for a view of a
  field that is not `show`
- 413 `LIMIT_EXCEEDED` over the profile's `inline` limits

The file route sends the file and saves none, so it takes no `save` (400 `INVALID_INPUT`).

`withheld` lists what the answer leaves out because the view uses a field that is not `show`
(`values` included).

You get a finding about a field's items only where you may learn them. It has the field in `field`:

- For a `show` or `values` field: an item spelt differently (`itemCase`, the item meant is in
  `suggestion`, not in `message`).
- Where the field's list is complete: an item that is none of its values (`itemUnknown`, with the
  closest one), and a `custom` sort without `items` where the field has no order of its own
  (`sortNoItems`).

A filter on an item of a `summary` field that does not exist validates and renders an empty report.
Nothing says why, since saying so would tell that the item does not exist. Only for a view of `show`
fields does a render whose filters keep no rows have the warning `noRowsKept`.

### A named view itself { #named-views }

`GET /sources/{id}/views/{name}` answers the view itself, `{ name, title, description, view }`, for
a page's start layout. `description` is at most 500 characters, and the answer leaves it out when
the view has none. The route reads no data and takes the scopes of `describe_source`. A page
handles these [errors](#errors):

- 400 `INVALID_INPUT`: no view of that name, a view that uses a field hidden from the caller (it
  answers alike), or a name with other characters than letters, digits, `-` and `_`, or over 80.
- 403 `NOT_ALLOWED`: the view holds values of a field the caller sees at `summary`, or at
  `values` only by the [automatic rule](mcp.md#auto-values) ([what a caller learns](named-views.md#views)).
- 403 `INSUFFICIENT_SCOPE`: the token lacks a scope `auth.toolScopes` gives `describe_source`.
- 404 `SOURCE_NOT_FOUND`: no such source, or one the caller lacks the scopes for.
- As on other routes: 401 `INVALID_TOKEN` without a sign-in, 403 `FILES_NOT_ALLOWED` for a
  `file:` id, 429 and 503. A POST answers 405 `METHOD_NOT_ALLOWED`.

### Row count and data date in the list { #source-list }

`GET /sources` gives a source's `rows` and `dataAsOf` once the server has read its data. A host page
can show the row count and the data date from the list alone. The list never reads data itself.

```json
{ "id": "sales", "title": "Sales", "kind": "source", "link": false, "schedulable": true,
  "rows": 2000, "dataAsOf": "2026-11-16T00:19:40Z" }
```

- Both values come from the source's last read: any REST route or MCP tool over its data, by any
  caller. The rows route counts too.
- Before the first read, both are absent. They are kept in memory only, so a restart clears them.
  To fill them after a start, read the source once, for example with `POST /sources/describe`.
- After the data changes, the list keeps the last read's values until a route reads the data again.
  `dataAsOf` says which data the count is from.
- A read whose data is older than the list's never replaces it. So after a file is restored with
  an older modification time, the list shows the old values until a restart.
- Only a source whose rows are the same for every caller gets them: a `file` source, and a code
  source with `cacheShared` and without parameters.
- A source with parameters, an HTTP source, a source bound to a person and a `perPerson` code source
  get neither: their rows depend on who asks or on the values.
- `rows` follows the caller's policy. With [`rows: false`](mcp.md#policy), the caller gets
  `dataAsOf` without `rows`, as `describe_source` keeps the count back.

## Data in the request { #data }

A program that has the data already, such as a script or a scheduled job, can send it with the
request. The operator then does not need to configure a source for it. Sending data is off by
default. The operator turns it on per profile with `data: true`, or for every caller with
`policy.data: true`.

The source id is then `inline:`, on every route that takes a source: describe, suggest, validate,
describe a view, render and the file route.

A caller without `data: true` that sends `inline:` gets 403 `NOT_ALLOWED`:

- Where no profile has `data: true`: "this server takes no data sent in the request (the operator
  allows it per profile: data: true); use a source from GET /sources".
- Where other profiles have it: "your token may not send data (the operator allows it per profile:
  data: true)".

As JSON, the table goes into `data`:

- `columns`, the column names, at most 1000 and at most `limits.columns`
- `rows`, the rows as lists in the columns' order, at most `limits.rows` and `limits.importCells` cells
- `rowCount`, the number of rows of the whole table

`rowCount` must match the rows sent, else the answer is 422 `DATA_MISMATCH`. This way the server
refuses a table cut short on the way.

`$ETL_TOKEN` in the examples is a token whose profile has `data: true`:

```bash
curl -s -H "Authorization: Bearer $ETL_TOKEN" -H "Content-Type: application/json" \
  -d '{"source":"inline:","data":{"columns":["Region","Sales"],"rows":[["North",10],["South",20]],"rowCount":2,"name":"Weekly sales","asOf":"2026-11-15T06:00:00Z"},"view":{"rows":["Region"],"values":[{"field":"Sales","agg":"sum"}]},"format":"csv"}' \
  http://127.0.0.1:3333/api/v1/views/render/file
```

| Key of `data` | Required | What it is |
| --- | --- | --- |
| `columns` | yes | The column names, each once (compared without case and with whitespace collapsed), no control or direction characters, at most 1000 |
| `rows` | yes | One list per row, one value per column (text, number, true, false or null) |
| `rowCount` | yes | The number of rows of the whole table |
| `name` | no | What the data is: the report's name (default "Data sent with the request") |
| `asOf` | no | When the data is from, as you state it (ISO 8601). The answer says it as `suppliedAsOf`. `dataAsOf` is when it arrived |

A file goes as `multipart/form-data` with these parts:

- `data`: the file, as csv, tsv, json or xlsx. The server takes the format from the file name's
  extension, else from the part's content type.
- `input`, optional: the route's input as JSON, without `source`, or with `"inline:"`.

The input's `data` holds only `name`, `asOf`, `sheet` (a workbook's sheet) and `sha256`, the SHA-256
of the file's bytes in hex. The server refuses a file that differs (422 `DATA_MISMATCH`). The body has
at most these two parts. The server writes nothing to disk and uses the file's name for its
extension only:

```bash
printf 'Region,Sales\nNorth,10\nSouth,20\nNorth,5\n' > sales.csv
curl -s -o report.xlsx -H "Authorization: Bearer $ETL_TOKEN" \
  -F data=@sales.csv -F 'input={"view":{"rows":["Region"],"values":[{"field":"Sales","agg":"sum"}]},"data":{"sha256":"'"$(shasum -a 256 sales.csv | cut -d' ' -f1)"'"}}' \
  http://127.0.0.1:3333/api/v1/views/render/file
```

- **No exposure policy.** The rows are the caller's own: every field is `show` to it, whatever the
  server's or its profile's policy says of fields of that name. The profile's `inline` limits still
  apply. A report over such data is no proof that its content came from the operator's data.
- **Size.**
    - A caller with `data: true` may send a body of up to `rest.data.maxBytes` (default 10 MiB, 2 to
      64 MiB) on the POST routes that take a source. Every other request keeps 2 MiB, and a 413 says
      which cap applied.
    - The larger cap applies only once the token is checked. The server refuses a body declared
      larger than any caller may send before that.
    - The server reads at most two bodies over 2 MiB at once over all callers, one per caller.
      Another caller gets 503 `BUSY` with `Retry-After` and `retryable: true`. A caller here is a
      person (an OAuth subject, or a static token's name), else the OAuth client of a token without a
      subject. Two people of one OAuth client may hold both places. Programs that share one token send one such body at a time between them.
    - The server refuses a JSON body nested deeper than 64 levels before it parses it. It refuses a
      multipart body with more than two parts before it reads the parts.
    - The server parses a JSON body in its main thread. A `data: true` token is trusted with that
      time and memory ([security](../server-security.md#rest)).
    - The server's import limits (`limits.rows`, `limits.importCells`, `limits.fileBytes`) apply as
      to a file source. The server reads a file in a worker under `compute.timeMs` and
      `compute.memoryMb`.
- **Downloads.** The file route over `inline:` needs `data: true` only, not `results: true`, since
  there is no operator data to protect. `results` still decides for configured sources.
- **Not kept.** The server never caches the data, and the data is gone after the request. A report
  rendered over it is saved in the output directory like any other and counts against its quota. A
  link (`/views/link`) answers 409 `NO_LINK`, and a schedule (`/schedules/draft`) 409
  `NOT_SCHEDULABLE`.
- `GET /sources` adds `"data": { "maxBytes": 10485760 }` for a caller that may send data.

| Key | Default | What it is |
| --- | --- | --- |
| `policy.data`, `policy.profiles.<name>.data` | false (REST) | The caller may send its own data. A source's policy and `files.policy` do not take it |
| `rest.data.maxBytes` | 10485760 (10 MiB) | The largest body of a caller that may send data: 2097152 (2 MiB) to 67108864 (64 MiB) |

## Downloads { #downloads }

`POST /views/render/file` takes the input of `/views/render`. It logs each download and saves no file.

- **403** `NOT_ALLOWED` unless the profile, source or server allows `results: true`. For
  [data the caller sends](#data), `data: true` suffices. Permission is independent of the view's
  fields because a refusal based on a field could reveal what it holds.
- **422** `VIEW_HAS_ERRORS` gives the view's `findings`. For all findings, use `POST /views/render`.
- **200** gives the file as an attachment, with these headers besides the [usual ones](#headers).

| Header | Value |
| --- | --- |
| `Content-Type` | the format's: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `text/csv;charset=utf-8`, `application/json`, `text/html;charset=utf-8`, `image/svg+xml` |
| `Content-Disposition` | `attachment; filename="..."; filename*=UTF-8''...` (the name without path or control characters, at most 80 characters) |
| `Content-Security-Policy` | a sandboxing [policy](../security.md#server-pages): an HTML or SVG report runs nothing when a browser opens it |
| `Pivotkit-Warnings` | a JSON array of warnings about the file, omitted when there are none to report |

For XLSX, look for a warning with `code` equal to `cellsCut`. Its `count` is the number of cells cut to
Excel's limit of 32,767 characters. Its `message` names the first. Only a view with every field at
`show` gets this warning. Older servers omit the header even for a cut cell.

[Getting started](../getting-started/rest.md#policy) shows curl, PowerShell and the
[command line](cli.md#with-a-server), which checks the view first.

## Rows of a source { #records }

<span id="records-setup"></span><span id="records-who"></span><span id="records-fields"></span><span id="records-limits"></span><span id="records-host"></span><span id="records-log"></span><span id="records-sizing"></span>

`POST /api/v1/sources/records` gives the rows of a source to a person who signed in, where a profile
allows it. [Rows of a source](records.md) says how to turn it on, its limits and its sizing.

## Sign-in { #auth }

<span id="sign-in-cli"></span><span id="sign-in-cli-operator"></span><span id="sign-in-cli-manual"></span>

[Sign-in to the REST service](sign-in.md) has the sign-in modes, OAuth with the REST resource and
its scopes, and the command line's sign-in with `pivotkit login`.

## Errors { #errors }

Every error is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem document,
`application/problem+json`:

```json
{ "type": "https://pivotkit.eize.dev/reference/rest/#error-source-not-found", "title": "Source not found",
  "status": 404, "code": "SOURCE_NOT_FOUND", "detail": "no source \"salse\"; did you mean \"sales\"?; GET /sources lists them" }
```

`code` is stable. `type` is the error's row in the [table below](#errors) under
`branding.docsUrl`, or `about:blank` when it is `null` ([documentation links](branding.md#docs)).
`detail` says what went wrong and what to do. It names a file by its base name at
most, never its content. A 5xx answer carries a fixed text, never an error's message. 429 and 503
carry `Retry-After`.

These errors add `retryable`: whether the same request may work when tried again. `Retry-After` says
when, where it is known.

- `SOURCE_UNAVAILABLE`:
    - `true` for a failure that may pass: an error with a network code (`ECONNRESET`, `ETIMEDOUT`
      and the like), the source's time limit, a backend's 429, 502, 503 or 504, a `SourceError`
      marked `transient`, or too many loads of the source running.
    - `false` for any other error: the backend refused this server's access or answered another status
      such as 500, a source not set up correctly, an error of a code source's `load` without a
      network code, or a [print template](print-template.md) the server cannot read.
- `NOT_ALLOWED`, `INVALID_INPUT` and `DATA_NOT_AVAILABLE` from a source: `false`. These come from a
  code source's `SourceError`, or from an HTTP source's backend that answered 400 or 422, or 401,
  403 or 404 for a source with parameters.
- `UPLOAD_FAILED`: as the store's failure is.
- 503 `BUSY` for a [large body](#data) while two are read already, for a parameter's pattern that
  could not be checked in time, or for a [rows request](records.md#records-limits) beyond the limit: `true`.

Every other error carries no `retryable`. This includes a limit of a source's settings
(`LIMIT_EXCEEDED`, `http.maxBytes` or `http.maxPages`).

```json
{ "type": "https://pivotkit.eize.dev/reference/rest/#error-source-unavailable", "title": "Source unavailable",
  "status": 502, "code": "SOURCE_UNAVAILABLE", "detail": "the source is not available right now; if it stays so, give the operator the request id",
  "requestId": "Ab3_xY9-k2Q", "retryable": true }
```

Rows go by status, then by code. The answers of the download links come last.

| Status | Code | When |
| --- | --- | --- |
| 400 | <a id="error-invalid-input"></a>`INVALID_INPUT` | The body is not valid JSON, is no JSON object, or does not fit the route's schema (an unknown key, a wrong type, nested deeper than 64 levels, also inside a view given as JSON text) |
| 401 | <a id="error-invalid-token"></a>`INVALID_TOKEN` | No token, an unknown or expired one, another scheme, a token in the address. An expired [browser token](records.md#records-browser) adds `expired: true` |
| 403 | <a id="error-files-not-allowed"></a>`FILES_NOT_ALLOWED` | A `file:` source |
| 403 | <a id="error-forbidden-host"></a>`FORBIDDEN_HOST` | A `Host` the server does not answer to (DNS rebinding protection; `http.allowHosts`, `http.publicUrl`) |
| 403 | <a id="error-forbidden-origin"></a>`FORBIDDEN_ORIGIN` | A browser origin not in `rest.cors.origins`, or one of `rest.browser.origins` without a browser token or off the rows route ([browser path](records.md#records-browser-origins)) |
| 403 | <a id="error-insufficient-scope"></a>`INSUFFICIENT_SCOPE` | The token lacks a scope the service or the operation needs |
| 403 | <a id="error-not-allowed"></a>`NOT_ALLOWED` | The file route without `results: true`; `inline:` data from a caller without `data: true`; a code source that refuses the caller (its `SourceError`); `save: false` where the result may not come back inline; the [rows route](records.md#records) for a caller without a person or the right, or for a field below `show` (with `notShown`) |
| 404 | <a id="error-data-not-available"></a>`DATA_NOT_AVAILABLE` | A code source has no data the caller may see for these values (its own `SourceError`, [code sources](code-sources.md#code-errors)); an HTTP source's backend answered 401, 403 or 404 for the values given ([HTTP sources](sources.md#http-errors)) |
| 404 | <a id="error-file-not-available"></a>`FILE_NOT_AVAILABLE` | The source's file is missing or changed while read |
| 404 | <a id="error-not-found"></a>`NOT_FOUND` | No such route. With REST on, the `detail` names the REST service and the OpenAPI document |
| 404 | <a id="error-source-not-found"></a>`SOURCE_NOT_FOUND` | No such source, or one the caller lacks the scopes for |
| 405 | <a id="error-method-not-allowed"></a>`METHOD_NOT_ALLOWED` | A method the route does not take, such as GET for a POST route (`Allow` names the methods it takes) |
| 409 | <a id="error-no-link"></a>`NO_LINK`, <a id="error-not-schedulable"></a>`NOT_SCHEDULABLE` | A link for a source without a page or over data sent in the request; a schedule over a source that cannot have one: a `file:` source, data sent in the request, a source with a token exchange or a parameter bound to a claim ([backend sign-in](http-auth.md#http-claims)) |
| 409 | <a id="error-no-output"></a>`NO_OUTPUT` | No output directory for a file, the directory not writable by the server's user, or full where the server deletes nothing (it holds the operator's own files) |
| 413 | <a id="error-body-too-large"></a>`BODY_TOO_LARGE`, <a id="error-limit-exceeded"></a>`LIMIT_EXCEEDED` | The body over 2 MiB (over `rest.data.maxBytes` for a caller that may send data); a file, the data sent, a view or the work over a limit; with `save: false`, a result over the `inline` limits; [rows](records.md#records-limits) over `rest.records` |
| 415 | <a id="error-unsupported-media-type"></a>`UNSUPPORTED_MEDIA_TYPE`, <a id="error-unsupported-format"></a>`UNSUPPORTED_FORMAT` | A POST whose `Content-Type` is not `application/json` (curl's `-d` alone sends a form) nor, where data may be sent, `multipart/form-data`; a file sent in no data format; a source file in no data format |
| 422 | <a id="error-data-mismatch"></a>`DATA_MISMATCH` | [Data sent in the request](#data) whose `rowCount` differs from the rows sent, or a file whose SHA-256 differs from `sha256` |
| 422 | <a id="error-invalid-file"></a>`INVALID_FILE`, <a id="error-not-regular-file"></a>`NOT_REGULAR_FILE`, <a id="error-hard-link"></a>`HARD_LINK`, <a id="error-invalid-template"></a>`INVALID_TEMPLATE` | The source's file cannot be used, or its print template (`sources.<id>.template` or `output.template`, a [print template](print-template.md) whose `--pk-*` colours reach the chart, [options](mcp.md)) holds what the parser refuses |
| 422 | <a id="error-view-has-errors"></a>`VIEW_HAS_ERRORS` | The file route for a view with errors (with `findings`) |
| 429 | <a id="error-rate-limited"></a>`RATE_LIMITED` | A [limit](rest-settings.md#limits) |
| 500 | <a id="error-internal"></a>`INTERNAL` | Anything else. The details are only in the log, with `--log debug` |
| 502 | <a id="error-source-unavailable"></a>`SOURCE_UNAVAILABLE` | A code or HTTP source's load failed, took longer than its `timeMs` or has too many loads running. An html render whose print template the server cannot read. `detail` is one of pivotkit's fixed texts: not available right now, the source's backend refused this server's access, the source is not set up correctly, or the server's print template is not available now. `retryable` says whether trying again may work ([HTTP sources](sources.md#http-errors)) |
| 502 | <a id="error-upload-failed"></a>`UPLOAD_FAILED` | The report was made but could not be stored in the [operator's store](delivery.md#upload) (`retryable` says whether trying again may help); the report stays in the output directory |
| 503 | <a id="error-busy"></a>`BUSY`, <a id="error-not-ready"></a>`NOT_READY`, <a id="error-auth-not-ready"></a>`AUTH_NOT_READY` | No worker free, two [large bodies](#data) read already (not on the rows and token routes), a parameter's pattern not checked in time, or too many [rows requests](records.md#records-limits) ([which one](operations.md#support-codes)); starting or stopping; no OAuth issuer loaded yet, or not the one that issued the token |
| 504 | <a id="error-timeout"></a>`TIMEOUT` | A report over `compute.timeMs` |
| 400, 403, 409, 410, 503 | <a id="error-link-expired"></a>`LINK_EXPIRED`, <a id="error-link-used"></a>`LINK_USED`, <a id="error-link-not-yours"></a>`LINK_NOT_YOURS`, <a id="error-sign-in-failed"></a>`SIGN_IN_FAILED`, <a id="error-sign-in-not-ready"></a>`SIGN_IN_NOT_READY` | Answers of the server's own [download links](delivery.md#answers) (`/downloads/`), not of `/api/v1` |

## Headers of every answer { #headers }

Every answer of `/api/v1` carries these headers, errors included. The one exception is the answer
to a CORS preflight (`OPTIONS`), which carries no body:

| Header | Value | Why |
| --- | --- | --- |
| `Cache-Control` | `no-store` | No proxy or browser keeps an answer. The [rows](records.md#records) are a person's |
| `X-Content-Type-Options` | `nosniff` | A browser takes the type as sent |
| `Referrer-Policy` | `no-referrer` | No address leaves with a link |
| `X-Request-Id` | the request's id | The same id as `requestId` and the [log lines](operations.md#lines) |
| `Content-Type` | `application/json`, or `application/problem+json` for an error | A download has its format's type ([downloads](#downloads)) |

For an origin in `rest.cors.origins` every answer adds `Access-Control-Allow-Origin` and
`Vary: Origin` ([CORS](rest-settings.md#cors)). A 429 and a 503 add `Retry-After`. A 401 adds `WWW-Authenticate`.

## The OpenAPI document { #openapi }

A running server serves its OpenAPI 3.1 document at the server's root, not under `/api/v1`. For a
server at `https://reports.example.com` the address is `https://reports.example.com/openapi.json`.
On your machine it is `http://127.0.0.1:3333/openapi.json`. A 404 and `check-config` name this full
address when `http.publicUrl` is set. Without it, they say that the document sits at the root.

The document has the server's own origin (`http.publicUrl`) and sign-in: bearer for tokens, the
issuer's OAuth endpoints, and the scopes per operation as `x-pivotkit-scopes`.

- By default, only signed-in callers get it (`rest.openapi: "auth"`).
- `"public"` serves it to anyone.
- `"off"` serves it to nobody.

The view's JSON Schema ([view-2.json](view-file.md)) is bundled into the document, so a client
fetches nothing else. The document of a server with static tokens is also published at
[pivotkit.eize.dev/openapi.json](https://pivotkit.eize.dev/openapi.json).

The server generates the document from the operation table and the schemas it presents, the same
ones the MCP tools have, so routes, docs and checks cannot drift apart. `/api/v1` changes only with a
breaking change of the operations' contracts, which is a breaking change for MCP too.
`info.version` is pivotkit-server's.

## Tokens and keys { #credentials }

<span id="credentials-if-missing"></span><span id="credentials-force"></span><span id="credentials-add"></span><span id="token-expires"></span><span id="signed-tokens"></span><span id="signed-keys"></span><span id="external-issuers"></span><span id="token-list"></span><span id="first-start"></span>

[Tokens and keys](tokens.md) has `token new` and `key new`, tokens that expire, signed tokens,
tokens from another system, how to list, revoke and remove tokens, and what the server makes at its
first start.

## Logging { #logging }

The server writes one line per event on stderr: a `request` line per REST request, a `download` line
per file handed out. [Operations and logs](operations.md) has the settings, every event and field,
the levels and how to ship the log. The person who called is on a line only with
[`audit.subject`](operations.md#audit-subject).

## In your own server { #embed }

`pivotkit-server` is a library too: `createContext` and `createRestHandler` put the REST service into
a server of your own. [In your own server](service-exports.md#embed) has the example.

## PowerShell Universal { #psu }

PSU scripts, endpoints and apps call the REST service with `Invoke-RestMethod`.
[Services next to PowerShell Universal](../getting-started/powershell-universal.md#psu-rest) has
the calls and the setup.

## Security { #security }

See [Security: the REST service](../server-security.md#rest) for what the service protects against and what
it does not, and [Privacy](../privacy.md) for what an operator decides about the data it serves.
