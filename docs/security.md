---
title: Security
description: Why pivotkit is not access control, every network request it can make, how it treats views and loaded files as untrusted input, keeps memory use bounded, renders no markup from data, writes safe exports, what its MCP server lets a model see and its REST service lets a program fetch, and runs under a strict Content-Security-Policy.
---

# Security

The people who use reports build them. Views travel: they are saved on servers, shared as templates
and passed in URLs. pivotkit is built for that. To report a vulnerability, use the private channel
described in the repository's
[security policy](https://github.com/eizedev/pivotkit/blob/main/SECURITY.md).

## pivotkit is not access control

pivotkit shows every row and column it is given:

- in the table and the chart
- in the drill-down
- in the exports of the source rows
- in what `onCellClick` and the events pass on

Filters, the start view and templates are not permissions. A person can remove a filter, load another
view or open a link, and then sees the rest of the data. `drillDownLimit` caps how many rows a
drill-down holds, for memory. It does not decide who sees them.

- Send only the rows and columns this viewer may see. Filter them on your server for this user,
  before they reach the browser. Whatever the browser holds, the person can read with its developer
  tools.
- A link or a view file names its data by a source id ([Sharing](concepts/sharing.md#opening-a-link-on-another-page)).
  Load the data behind that id with the rights of the person who opens it, not of the person who
  shared it. Answer a source they may not see as you answer an unknown one. Check the link's allowed
  `params` the same way: they come from the link, not from you.
- A shared view holds the values chosen in its filters, so a view can show a value to someone who
  could not see the rows ([Privacy](reference/view-file.md#privacy)).

### Source data { #source-data }

Export → **Source data** downloads every row and every column of the data the report holds, as CSV or
JSON. It is off by default. `exportData` turns it on, `export-data` on the element. The download also
holds:

- the columns no view places
- the rows the report's filters leave out
- a field the host only relabels or describes. `fieldDefaults` changes how a field is shown, not
  whether it is there.

It puts into one click what the browser's developer tools already reach, so turn it on only where
the viewer may take every row home. Keep rows the viewer must not have off the page: aggregate them
on your server. `exportData={{ columns }}` limits the files to the columns you name. It does the same
for the drill-down's copies and files.

The drill-down hands out rows too. It shows up to `drillDownLimit` rows behind a value, with every
column, in its panel and in `onCellClick`. The grand total's drill-down holds every row. Its copy
and download follow `exportData`: with it off, the panel has none. `drillDownExport` turns them on
alone. This removes the Export menu, not the rows on screen. A person can still select and copy
the panel's text in the browser, and `onCellClick` still gets the rows. Where rows must stay in,
turn the drill-down off with `drillDown={false}`.

`onExport` sees the file first, with `kind` `"data-csv"` or `"data-json"`. On the element it is
`pivot-export`. Your code can log the file, upload it or refuse it (`false`). It is a hook for your
own code, not a barrier against a person with developer tools.

Nothing is stored or sent: the browser makes the file. Its size counts against `limits.cells`, rows
times fields, default 2,000,000. pivotkit checks it before it builds the file. While the browser makes
the file, it holds about twice the CSV's size. For JSON it holds a few times the file's size.

## Network requests { #network }

pivotkit sends nothing home. It has none of these:

- telemetry or usage statistics
- update or version checks
- error reporting
- fonts, scripts or images from another host

Each part makes only the requests below. A request to a host name looks up that name first. The
server and the command line ask the system's resolver, the browser its own. An IP address needs no
lookup.

Two tests run the main paths of the server, the command line and the image, not every request
above. A guard fails on any outbound connection or name lookup on the paths of the server and the
command line that it runs (`tests/no-outbound.test.js`, whose header names the rest). The image
runs its main paths in a container without a network and fails when one does not work
(`docker/offline-check.mjs`). No test checks the browser's requests yet
([#1478](https://github.com/eizedev/pivotkit/issues/1478)).

The report in the browser, pivotkit-react and pivotkit-element:

- its own code chunks, such as the chart and the exports, from where you serve your app or `dist/`
- the import worker that reads a person's file: pivotkit-element's own, from the page's origin
  ([the import worker](reference/element.md#the-import-worker)), or the one a React app starts
  through [`importWorker`](reference/react.md#prop-importworker)
- with [live rows](reference/live-rows.md) only: `POST /api/v1/sources/records` to the server the
  page names, with the browser token of the page's `getToken()`. Otherwise the host passes the rows.

The REST service and the MCP server request only addresses that the operator writes in the
configuration or on the command line:

- an [HTTP source](reference/sources.md#http) and its backend sign-in
- the metadata and key set of each OAuth issuer
- the token endpoint of a token exchange, and that of the
  [sign-in links](reference/delivery.md#sign-in) of downloads. Each is the issuer's, or the address
  the operator sets with `tokenUrl`. The sign-in links use the first issuer; an issuer of their
  own is not supported yet ([#441](https://github.com/eizedev/pivotkit/issues/441)).
- an [upload store](reference/delivery.md#upload) and its presign service
- the OpenAPI document that `pivotkit-server source-from-openapi` reads

[HTTP sources and outbound requests](server-security.md#http-sources) says how the server guards these requests.
The server's commands for the operator add these:

- `check-config` asks the issuer for its metadata. It looks up the host names of the issuer and the
  upload store, without a request to the store.
- `check-source` loads one HTTP source with its backend sign-in. For a token exchange it asks the
  token endpoint only. Without `tokenUrl`, it reads the issuer's metadata first.
- `pivotkit-server healthcheck` asks `/healthz` on 127.0.0.1 by default. Given an address, it asks
  that address ([health](reference/container.md#health)).

The command line, `pivotkit`:

- the server named with `--url` or `PIVOTKIT_URL`, for its REST service
  ([with a server](reference/cli.md#with-a-server))
- `pivotkit login`: the server's sign-in metadata, then its issuer's metadata, device code and token
  endpoints ([sign in](reference/cli.md#sign-in))
- `pivotkit token`: the issuer's token endpoint
- `pivotkit logout`: the issuer's revocation endpoint, where the issuer offers one

A request to a loopback address never goes through a proxy. Other requests of the command line use
`HTTP_PROXY` and `HTTPS_PROXY` only where Node is told to, with `NODE_USE_ENV_PROXY=1` or
`--use-env-proxy`. The server's requests to other servers use no proxy.

Without a server, the command line reads and writes local files only.

Some addresses only appear in output. pivotkit never requests them:

- `$schema` and `$id` in view files and JSON Schemas ([your own address](reference/branding.md#schema) for `$schema`)
- the `type` of a REST error, which names its entry in the [REST reference](reference/rest.md)
- documentation links in messages, on the MCP server's start page and in its OAuth metadata
- **Read more in the docs** and **Documentation** in the report's help, which a click opens in a new tab, without a referrer

The last three name pivotkit.eize.dev by default. The report's [`docsUrl`](reference/help.md) (`docs-url`),
its [`helpLink`](reference/help.md) (`help-link`) and the servers' [`branding.docsUrl`](reference/branding.md#docs) name your own address, or none.

The `User-Agent` header of each request:

| Request | `User-Agent` |
| --- | --- |
| the command line to a server's REST service, and its sign-in to the server and the issuer | `pivotkit-cli/<version>` |
| the server's request for the issuer's key set | the jose library's, `jose/v<version>` |
| `pivotkit-server healthcheck` | Node's default, `node` |
| every other request of the server | none, unless the operator sets the header for a source |
| the report in the browser | the browser's own |

## Views and files

- [How pivotkit checks a view](file-security.md#views-are-untrusted-input){ #views-are-untrusted-input }
  and [displays data as text](file-security.md#data-is-text-never-markup){ #data-is-text-never-markup }.
- [What goes into an export](file-security.md#exports){ #exports }.
- [How pivotkit reads a file](file-security.md#loaded-files-are-untrusted-input){ #loaded-files-are-untrusted-input }
  and [what a workbook can cost](file-security.md#untrusted-workbooks){ #untrusted-workbooks }.

## The command line

`pivotkit` ([pivotkit-cli](reference/cli.md#files)) handles files like this:

- It reads a file once, as a regular file, after it checked its size.
- It writes through a temporary file.
- It never replaces a link or a directory.
- With `--allow-dir`, it reads and writes only inside the directories named, by real path.

`--allow-dir` is not a sandbox. A hard link inside an allowed directory reaches the file it names.
Another process of the same user can change the directories while the CLI runs.

Its messages hold no more of a file than field names and one value, cut at 20 characters. `describe`
shows a data file's values only when asked (`--items`).

With a server (`--url`, `--source`):

- The token comes only from `--token-file` or `PIVOTKIT_TOKEN`, and is never printed.
- The CLI speaks https. It speaks http only to loopback.
- It follows no redirect.
- It refuses to send the token with `NODE_TLS_REJECT_UNAUTHORIZED=0`.
- It caps and checks every answer.
- It writes a downloaded report with mode 0600.

A token whose profile has `results: true` exports every field that is not hidden. Keep it out of an
environment an AI agent controls ([With a server](reference/cli.md#with-a-server)).

## Server security

- [The MCP server](server-security.md#mcp){ #mcp } covers what a model can read and do.
- [The REST service](server-security.md#rest){ #rest } covers callers and their rights, including
  how to run [the container image](server-security.md#container){ #container }.
- [HTTP sources and outbound requests](server-security.md#http-sources){ #http-sources } covers
  the requests the server makes on a caller's behalf.

## The browser path { #browser-path }

A page can read a report's rows with a short-lived [browser token](reference/records.md#records-browser)
instead of the person's own token. That page says what the token reads, how long it lives and how
it ends. What it means for an operator:

- Your backend makes the exchange, so the page never holds the person's token. A stolen browser
  token reads one report until it expires.
- `rest.browser.origins` is a CORS list of its own. Keep `rest.cors.origins` for pages that send a
  person's token.
- A link's [access level](reference/records.md#records-access) is advisory. Everyone reads with
  their own rights.

### The viewer page { #viewer-page }

The [viewer page](reference/records.md#records-viewer) is a page of the server's own origin. It
holds a browser token, so what may run in it matters:

- Its `Content-Security-Policy` header ([the server's pages](#server-pages)) allows only the
  server's own files: no inline script or style, no frames.
- It escapes every stored text: `branding.name`, `branding.support` and a source's title. Its data
  is a JSON block with `<`, `>` and `&` escaped. Tests run with stored texts that try to break out.
- It serves only its own script, style and colours and pivotkit-element's built files, from a list
  made at start. Its sign-in returns only to a `/live/` page of this server.
- The page gets the browser token alone, never the person's tokens
  ([how it signs in](reference/records.md#records-viewer)). The token is never in an address, a
  cookie or the log.
- With the sign-in client's ID in `rest.audience`, every access token of that client is a REST
  bearer with the person's rights. Give that client no scopes beyond `rest.requiredScopes`.

## Parameters in a link { #link-params }

A link from `create_link` carries the values of the parameters in `sources.<id>.linkParams` in the
page's query string ([link parameters](concepts/sharing.md#link-params)). The view stays in the
fragment, which the browser keeps to itself. A query string travels:

- into the access logs of the page's server and of every proxy on the way
- into the browser's history
- into the `Referer` header of requests the page makes, also to other sites

So:

- List only parameters whose values may show up there. A customer's short name may. A person's name
  or an account number usually may not.
- The host page sends `Referrer-Policy: same-origin` or `no-referrer`. Set it as a response header
  of the page, or as `<meta name="referrer" content="same-origin">` in its `<head>`. pivotkit does
  not serve that page, so the host sets it. Current browsers default to
  `strict-origin-when-cross-origin`: other sites get the origin only. Same-origin requests still get
  the full address, and a page or browser with a weaker policy sends it everywhere.
- A value in a link proves nothing. Anyone can write the address by hand. The host loads the rows
  with the viewer's own rights, and pivotkit-server checks the values on every request.
- A parameter bound to a sign-in claim never goes into a link. The server does not start with such a
  list, and `check-config` names it.

`check-config` warns about a listed parameter:

- whose name the configured page address already holds in its query. A link replaces that value.
- of type `string` without `pattern`, `enum` or `format`. Any value of the server's safe characters
  then goes into the address. Set a pattern that allows only what may show up there.

## Content-Security-Policy

The web component was measured in the browser tests (`tests/browser/element.spec.js`) in Chromium,
Firefox and WebKit of the Playwright version pinned in `package.json`, with this policy in a `<meta>` element:

```text
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'
```

- The report renders and is styled. `style-src 'self'` does not block its constructed stylesheet. It
  does not block the inline styles React sets through the CSSOM either.
- The chart works. ECharts loads from its chunk and draws on a canvas. Nothing needs
  `'unsafe-eval'`.
- The chart's tooltip shows on hover without a violation. ECharts' default is an HTML string with
  inline `style` attributes, which `style-src-attr` would refuse. Instead, pivotkit-react builds the
  tooltip as DOM nodes, with styles set through the CSSOM and the data's texts as `textContent`.
- The XLSX and PNG exports download through a blob URL on an `<a download>`. There is no `fetch` of
  `data:`. CSV takes the same path as XLSX.
- No violation is reported (`securitypolicyviolation`), and nothing is logged. The test checks that
  the policy is in force: it adds an inline `<style>`, which is refused.
- The `<style>` fallback is tested on its own page, with constructable stylesheets removed and
  without CSP.

Not covered:

- Browsers without constructable stylesheets fall back to a `<style>` element. That needs
  `style-src 'unsafe-inline'`, since the element has no nonce option.
- The HTTP header form was measured on the [viewer page](#viewer-page) (`tests/browser/viewer.spec.js`).
- `script-src` must allow the origin that serves `dist/` and its chunks.
- A report with [live rows](reference/live-rows.md), React or the element, needs the server's origin
  in `connect-src`. The browser tests measured a server of the page's own origin (`'self'`) only.
- A page script that sets the element's properties must be a file or carry a nonce.

pivotkit-react has no measured policy of its own. What it needs depends on how your app is built and
served.

The readers of `pivotkit-core/import` and pivotkit-xlsx start no worker and evaluate no code, so the
policy above is enough for them. This was measured for pivotkit-xlsx in Chromium, Firefox and
WebKit (`tests/browser/xlsx.spec.js`). A host that runs them in a module worker of its own needs
`worker-src 'self'`.

Loading data in the element (`allow-import`) was measured with the same policy
(`tests/browser/import.spec.js`):

- Its import worker, `dist/import-worker.js`, is a file of the page's origin, started by URL, never
  `blob:`. `script-src 'self'` allows it, since `worker-src` falls back to it.
- pivotkit-xlsx's `dist/` reads workbooks as a plugin.
- The drop overlay and the preview set their places through the CSSOM.

Chromium, Firefox and the WebKit of Playwright 1.65 (build 2388) report no violation. The WebKit of
Playwright 1.64 (build 2370) reports one `style-src-attr` violation, with a console error, for every
native `<select>`. That covers the preview's type and sheet lists and a page's own `<select>` alike.
The violation comes from the control's own inner parts, not from the report's code. The lists work.
Which Safari releases behave like which build was not measured.

A policy whose `worker-src` does not allow the worker's origin makes the report read on the page
instead. The browser logs the refusal.

### The server's own pages { #server-pages }

pivotkit-server and pivotkit-mcp send each page and report file they serve with a
`Content-Security-Policy` header. This table is the one place that lists them. `/icon.png` is an
image and carries none. No page allows inline script or style without its hash
([record 0027](decisions/0027-the-operators-colours-and-support-line-on-the-servers-pages.md)).

| Page | Its policy |
| --- | --- |
| The [viewer page](#viewer-page), `/live/<source>` | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| The [download pages](reference/delivery.md) | `default-src 'none'; style-src <hash>; script-src <hash>; img-src data:; form-action 'self'; frame-ancestors 'none'` |
| A report file, from a download link or the [REST service](reference/rest.md#downloads) | `sandbox; default-src 'none'` |
| The [MCP page](reference/mcp-http.md#http) at `/` | `default-src 'none'; style-src <hash>; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| The [documentation](reference/container.md#docs) under `/docs/`, each page and file | `default-src 'none'; script-src 'self' <hash>; style-src 'self' 'unsafe-hashes' <hash>; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; frame-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'` |

- `<hash>` is the hash of the page's own style or script. The style holds the operator's
  [colours](reference/branding.md#colors), so its hash follows the configuration.
- On the documentation, `<hash>` stands for the hashes of the site's inline scripts, its style
  attributes and the stylesheet its search writes. The server reads them from the site's files at
  the start. `'unsafe-hashes'`, there when the site has a style hash, lets a hash match a style
  attribute too.
- The download and MCP pages allow `img-src data:` for their favicon: the operator's
  [icon](reference/branding.md#icon) or an empty image. Without a favicon, Firefox asks for
  `/favicon.ico`, which `default-src 'none'` refuses with an error in its console
  ([record 0028](decisions/0028-the-download-and-mcp-pages-allow-a-data-favicon.md)).

## Loading from another origin

The browser fetches module scripts from another origin, such as a CDN, with CORS. The server must
send `Access-Control-Allow-Origin` for `index.js` and every chunk. Subresource Integrity covers only
the `<script integrity>` of the entry. The chunks it imports later cannot carry a hash, so pin a
version in the URL, or host `dist/` yourself.

## This documentation site

The theme's script in the header of this site asks api.github.com for the repository's stars, forks and
latest release, from the reader's browser. pivotkit in your app makes no such request: see
[Network requests](#network).

## Dependencies

- pivotkit-core has one runtime dependency: [fflate](https://github.com/101arrowz/fflate) for the XLSX
  zip and the compressed view links.
- pivotkit-xlsx depends on pivotkit-core and fflate. `dist/` bundles fflate, its license is in
  `dist/THIRD_PARTY_LICENSES.txt`.
- pivotkit-react depends on pivotkit-core, pivotkit-report and @dnd-kit/dom. React, ReactDOM and
  ECharts come from your app, so their security updates stay with you.
- pivotkit-element bundles everything it needs and has no runtime dependency. The licenses of the
  bundled packages are in its `dist/THIRD_PARTY_LICENSES.txt`.
- Beside pivotkit's own packages, pivotkit-cli and pivotkit-server bring ECharts, pivotkit-server [jose](https://github.com/panva/jose)
  (signed tokens, OAuth), and pivotkit-mcp the MCP SDK `@modelcontextprotocol/server`.
- Every third-party package is pinned to an exact version in the repository, and CI installs without
  install scripts.
