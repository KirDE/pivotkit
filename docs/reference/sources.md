---
title: Data sources
description: The kinds of data source pivotkit-server and pivotkit-mcp read - files and HTTP sources the operator configures with typed parameters. Code sources of a library host have a page of their own.
---

# Data sources

A caller names a source with `source`: an id from `sources`, a `file:` path or `inline:`
([what a source is](mcp.md#sources)). A configured source is one of these kinds:

| Kind | Configured with | Where it is read |
| --- | --- | --- |
| File | `file`: a CSV, TSV, TXT, JSON or XLSX file | In a worker thread, with the file limits ([options](mcp.md#configuration)) |
| HTTP | `http`: an operator's backend, its address with typed parameters | Requested in the server's thread, a JSON answer parsed there, a CSV answer in a worker; computed in a worker; see [HTTP sources](#http) |
| Code | `load`: a function of a library host | Loaded in the host's thread, computed in a worker; see [Code sources](code-sources.md#code) |

Every kind has the same exposure policy, scopes, field descriptions and [named views](named-views.md#views){ #views },
and its results carry `dataAsOf` ([pivotkit-mcp](mcp.md), [REST](rest.md)).

Files may be on an NFS or SMB share: [Files on a network drive](network-drives.md) says what happens when it
stops answering.

A person may read the rows of any kind of source where a profile names it in `records`
([rows route](records.md#records)). `sources.<id>.records.maxRows` gives one source a lower row limit
than `rest.records.maxRows`. It cannot be higher.

## HTTP sources { #http }

An HTTP source asks an operator's backend for its rows. You write the address once in the
configuration. A parameter in braces marks where a caller's value goes. A caller, such as a model or a
program, passes only the values. pivotkit checks them against their declared type, pattern or list
before it sends anything. A caller never gives an address. When the API has an OpenAPI document,
[`source-from-openapi`](openapi-sources.md#openapi){ #openapi } proposes the block for one of its operations.
See [what the command reads](openapi-sources.md#openapi-input){ #openapi-input },
[what it writes](openapi-sources.md#openapi-output){ #openapi-output } and
[which `TODO` values to fill in](openapi-sources.md#openapi-todo){ #openapi-todo }.

```json
{
  "httpSources": {
    "backends": {
      "platform": {
        "url": "https://api.example.com/v1",
        "headers": { "accept": "application/json" },
        "timeMs": 15000
      }
    }
  },
  "sources": {
    "vms": {
      "title": "Virtual machines",
      "http": {
        "backend": "platform",
        "path": "/customers/{customer}/vms",
        "query": { "state": "{state}", "limit": "500" },
        "rows": "/items",
        "asOf": "/generatedAt",
        "paging": { "next": "/next" },
        "maxPages": 10
      },
      "params": {
        "customer": { "type": "string", "required": true, "pattern": "^[a-z0-9-]{1,40}$", "description": "The customer's short name", "example": "acme" },
        "state": { "type": "string", "enum": ["running", "stopped"] }
      },
      "ttl": 300,
      "policy": { "default": "hide", "fields": { "name": "show", "cpu": "show", "state": "show" } }
    }
  }
}
```

A call with `"params": { "customer": "acme", "state": "running" }` does this:

1. It requests `https://api.example.com/v1/customers/acme/vms?state=running&limit=500`.
2. It follows the `next` pages.
3. It reads the rows at `/items` of each answer.

`list_sources` names the parameters with their type, description, example, list of values, pattern,
format, lengths and range.

A call without a required parameter answers `INVALID_INPUT`. The message names the parameter and
how to call again: "the source vms needs params.customer (The customer's short name,
for example acme); re-run with params.customer=acme". On the command line it says `--param
customer=acme`.

A value of the wrong form is refused. The message gives the parameter's description, its example
and, when short, its pattern in one parenthesis: "params.customer is not in the expected form (The
customer's short name, for example acme; pattern ^[a-z0-9-]{1,40}$)".

A value must have the parameter's type. pivotkit refuses a number for a `string` parameter, and a
text with lone surrogates. The fields of a source with required parameters are known only after a
load with values, so `describe_source` needs the values too.

A link from `create_link` carries only the parameters in `sources.<id>.linkParams`. Their values go
into the query string of the source's page ([link parameters](../concepts/sharing.md#link-params)).

### Options { #http-options }

| Key | Default | Meaning |
| --- | --- | --- |
| `httpSources.enabled` | `true` | `false` leaves every HTTP source out (not listed, `SOURCE_NOT_FOUND`); `check-config` says how many are ignored |
| `httpSources.allowIpLiterals` | `false` | An IP address as the host of a backend's or a source's address |
| `httpSources.backends.<name>` | none | A backend many sources share: `url` (an `https://` address and path prefix, no query), `intranet`, `headers`, `auth`, `timeMs`, `maxBytes`, `ttl`, `maxStale`; a source's own value wins |
| `httpSources.backends.<name>.auth` | none | The backend's sign-in for all its sources ([backend sign-in](http-auth.md#http-auth)) |
| `httpSources.backends.<name>.intranet` | `false` | The backend may be on a loopback or private address (an internal API); `check-config` lists each such backend |
| `sources.<id>.http.backend` + `.path` | - | A backend and the path after its `url`, with `{name}` for a parameter |
| `sources.<id>.http.url` | - | Instead of `backend` and `path`: a whole `https://` address template |
| `sources.<id>.http.intranet` | `false` | With `url`: as a backend's `intranet` |
| `.http.query` | none | Query parameters: each value a literal or exactly one `{name}`; a parameter without a value is left out |
| `.http.auth` | the backend's | The source's own sign-in: a header from a secret, client credentials or a token exchange ([backend sign-in](http-auth.md#http-auth)) |
| `.http.headers` | none | Static headers, over the backend's (literal values: no secret). `authorization` and `cookie` go to `http.auth`; `host`, `content-length`, `transfer-encoding`, `connection`, `te`, `trailer`, `upgrade`, `keep-alive`, `accept-encoding`, `forwarded`, `proxy-*` and `x-forwarded-*` are refused |
| `.http.rows` | `""` (the body is the list) | A JSON Pointer (RFC 6901) to the rows: `"/items"`, `"/data/rows"` |
| `.http.format` | `"json"` | `"csv"`: the body is a CSV file, one page, read as a file is |
| `.http.asOf` | none | A JSON Pointer to the body's own time (ISO 8601 text or epoch seconds): the results' `dataAsOf`; else the time the last page arrived |
| `.http.paging` | none | How further pages are found (see [Paging](#http-paging)) |
| `.http.maxPages` | 10 | 1 to 100; a source with more pages answers `LIMIT_EXCEEDED` |
| `.http.maxBytes` | 20 MiB | All pages together, after decompression; over it `LIMIT_EXCEEDED`. A load reads at most `limits.fileBytes` (50 MiB unless set): a larger value is refused when `limits.fileBytes` is set, and a `check-config` warning otherwise |
| `sources.<id>.params` | none | The values a caller passes: `type` (`string`, `integer`, `number`, `boolean`), `required`, `title` (the name a live report shows for it: one line, at most 80 characters, [live rows](live-rows.md); `check-config` prints it below the source under `Sources`, as `parameter region: Sales region`), `description`, `example`, `enum`, `pattern`, `minLength`, `maxLength` (strings: default 64, at most 256), `minimum`, `maximum`, `format: "date"`, `default`, `claim` (filled from the sign-in, [claims](http-auth.md#http-claims)) |
| `sources.<id>.linkParams` | none | The parameters a link from `create_link` may carry, in the page's query string ([link parameters](../concepts/sharing.md#link-params)) |
| `sources.<id>.timeMs` | 15000 ms | All pages of one load, at most 600000 |
| `sources.<id>.ttl` | 60 s | Seconds a load is reused for the same caller and values; `0` only shares loads that run at the same time |
| `sources.<id>.maxStale` | 3600 s | How old the last good data may be to stand in after a transient failure; `0` turns it off |

An HTTP source's policy needs a `default` that is not `show`, under the server's policy and every
profile. Otherwise the server does not start. The reason: a field the backend adds later would be
shown without anyone deciding. Set `policy.default` to `hide` and list the fields to show.

A backend's sign-in goes to `http.auth`, never to `http.headers`. Its secret is a reference to a
variable or a file ([backend sign-in](http-auth.md#http-auth){ #http-auth }). `check-config` warns about a header with a
literal value whose name looks like a secret's: `key`, `token`, `secret`, `auth`, `pass`. Everyone
who can read the configuration file reads that value too.

Compare the examples for a
[header](http-auth.md#http-auth){ #__tabbed_1_1 },
[client credentials](http-auth.md#http-auth){ #__tabbed_1_2 } and
[token exchange](http-auth.md#http-auth){ #__tabbed_1_3 }.
See [how long tokens are kept](http-auth.md#http-auth-cache){ #http-auth-cache },
[what happens when sign-in fails](http-auth.md#http-auth-errors){ #http-auth-errors } and
[how to bind a parameter to a claim](http-auth.md#http-claims){ #http-claims }.

[What the provider must allow](http-auth.md#http-auth-provider){ #http-auth-provider } covers
[client credentials in Authentik](http-auth.md#http-auth-provider){ #__tabbed_2_1 } and token exchange in
[Authentik](http-auth.md#http-auth-provider){ #__tabbed_2_2 } and [Keycloak](http-auth.md#http-auth-provider){ #__tabbed_2_3 }.

### The address { #http-address }

- The address is `https://` only. It has no user name or password, no fragment and no `?`. Query
  values go to `query`.
- An expression is allowed in the path only, never in the host or the port. Otherwise the message is
  "expressions in the URL are allowed in the path only; for a query value use http.query".
- A path segment holds at most one `{name}`. Text around it is allowed (`{id}.json`, `v{version}`).
  Each `{name}` names a declared parameter. A parameter in the path must be `required` or have a
  `default`. A segment `.` or `..`, also percent-encoded, is refused.
- pivotkit encodes a value as RFC 6570 simple string expansion. It percent-encodes everything but
  letters, digits, `-`, `.`, `_` and `~`. So `/`, `?`, `#`, `&`, `=`, `+`, `;` and a space (`%20`)
  stay inside their segment or value.
- pivotkit writes numbers and booleans itself, never as the caller typed them.
- The address must keep the template's host and its number of path segments. No value may make a
  segment empty, `.` or `..`.
- A `string` parameter without `pattern` or `enum` takes letters, digits and `. _ ~ -` only, because
  some backends decode `%2F` before they route. No value may hold `..` or a control character.
- A `pattern` matches the whole value: it is anchored. pivotkit refuses at start a pattern that can
  take long on some values.
- Write no secret into the address or `query`. The configuration file holds them in plain text. A
  backend's sign-in goes to [`http.auth`](http-auth.md#http-auth). The log and `check-source` write each literal
  query value as `...`, but the path as it is.
- Callers see a parameter's `title`, `description`, `example`, `enum`, `pattern`, `format`, lengths and
  range, in `list_sources` and in the message of a refused value. Write no internal names or secrets
  there.
- Each query name appears once, without regard to case. A name the paging fills cannot also be a
  parameter or a query value. `check-config` warns about a parameter that no part of the address
  uses.

### Reading the answer { #http-rows }

- The server reads the body as JSON in its own thread, while it arrives. Each row becomes a row of
  the table at once. See [memory](#http-memory) for what the server holds meanwhile.
- All pages together are at most `maxBytes`. A body nested deeper than 64 levels, or one that is no
  JSON, answers `SOURCE_UNAVAILABLE`. So does a body that repeats a key on the way to the rows
  after them.
- The rows' pointer reads the body's own keys only.
- Rows are objects or lists. In objects, the keys are the fields, in the order first seen. In lists,
  the first list is the header.
- A value that is an object or a list becomes its JSON text. Texts are cut at `limits.textLength`.
- Field names lose control and direction characters. A name that repeats another without regard to
  case gets " (2)".
- The rows have the limits a file has: `limits.rows` (counted while paging), `limits.columns` and
  `limits.importCells`. Over them, the answer is `LIMIT_EXCEEDED`.
- A worker drops hidden fields before it encodes the data. The operation runs in that worker too.

### Paging { #http-paging }

| `paging` | The next page |
| --- | --- |
| `{ "next": "/next" }` | The address at this pointer of the body (absolute or relative); none, `null` or `""` ends |
| `{ "link": true }` | The `Link` header's `rel="next"` |
| `{ "page": "page", "start": 1 }` | The query parameter `page`, counted up from `start` until a page has no rows |
| `{ "offset": "from", "limit": "size", "size": 100 }` | `from` counted up by `size` (sent as `size`) until a page has fewer rows |

A `next` or `link` page must be on the same host and path as the page before, or the load fails.
Only its query may differ. A page named again ends the paging. pivotkit fills the names `page`,
`offset` and `limit` itself. They are never a parameter and never offered to a caller. A source
whose pages reach `maxPages` and still name a next page answers `LIMIT_EXCEEDED`.

### What a caller gets { #http-errors }

| Backend | Caller gets | `retryable` |
| --- | --- | --- |
| 2xx | the data | |
| 400, 422 | `INVALID_INPUT` "the backend did not accept these parameters" | false |
| 401, 403, 404 on a source with parameters | `DATA_NOT_AVAILABLE` (404) "nothing you may see for customer=xyz: check the value", one answer for all three so other customers' names cannot be probed | false |
| 401, 403 on a source without parameters | `SOURCE_UNAVAILABLE` "the source's backend refused this server's access; ask the operator and give the request id" | false |
| 404 on a source without parameters, a redirect, an address it may not reach, an answer the settings do not fit | `SOURCE_UNAVAILABLE` "the source is not set up correctly; ask the operator and give the request id" | false |
| 429, 502, 503, 504, a timeout, a network error | `SOURCE_UNAVAILABLE` "the source is not available right now; ...", `Retry-After` passed on | true |
| anything else | `SOURCE_UNAVAILABLE` | false |

The texts are pivotkit's, the same on REST and MCP. MCP adds the source's id and whether trying
again may work. Every error names the request id. A backend's body never reaches a caller or the
log.

The log has:

- the status, the address template and the source's id
- a warning with the failure's `cause` (`timeout`, `connection`, `tls`, `dns`, `blocked_address`,
  `http_status`, `bad_body`, `setup`), the backend's name, its status and the time it took
  ([operations](operations.md#lines))
- with `log: "debug"`, also each request's path with every value written as `{name}`, and why a
  request failed

### The network { #http-network }

Every request goes through the server's guarded fetch:

- `https://` only.
- It follows no redirect.
- It checks the address on the connection's own name lookup. A name that answers differently a
  second time cannot pass.
- It counts the body while it arrives.
- It refuses loopback and private addresses unless the backend is marked `intranet`.
- It always refuses link-local and cloud metadata addresses (169.254.0.0/16, `fd00:ec2::254`,
  `100.100.100.200` and others).

A request has its own connection and uses no proxy of the environment.

A backend whose certificate comes from an internal certificate authority needs that authority's
certificate in `NODE_EXTRA_CA_CERTS`. That is a file of PEM certificates, which the server reads when
it starts. The container image takes it as an environment variable too. On a certificate error,
[`check-source`](#check-source) says whether to set the variable or what its file lacks.

### Memory while a source loads { #http-memory }

What the server holds while it reads an answer depends on its format:

- **JSON**: one row's bytes at a time, the body around the rows, and the table built so far. A row
  becomes a list of plain values when it arrives, without the columns the caller's policy hides.
  The whole body and its parsed objects are never held at once. The read stops at the first row
  over `limits.rows`.
- **JSON whose `asOf` or `next` points into the rows**: each page's whole body and its parsed value
  while the server reads the page. Point `asOf` and `next` outside the rows to avoid this.
- **CSV**: the whole body, up to `maxBytes`. A worker then reads it into the compact table. The CSV
  reader needs the whole text to find the encoding, the separator, and the header.

The rows of a kept load stay in memory for `ttl`, bounded as for code sources. Keep `maxBytes` near
what a source needs. [Memory and workers](operations.md#sizing) has measurements.

### Kept data { #http-cache }

HTTP sources keep data as [code sources](code-sources.md#code-cache) do:

- pivotkit keeps data for `ttl` seconds per caller and set of values. The caller is the person, a
  static token's name, or `local`.
- Calls that need the same data while it loads share one load.
- A caller that goes away stops waiting. pivotkit cancels the requests when nobody waits any more.
- At most 4 loads of one source and 2 of one person run at once.
- Last good data stands in only after a transient failure, with `stale: { since }`. A refusal drops
  it.
- A load aborted because every caller went away keeps nothing. The next call loads again.
- A caller without an identity, an OAuth token without a usable subject, gets nothing kept and
  shares no load.
- For a source with a token exchange or a claim, pivotkit keeps the data per person, client and
  scopes, as it keeps the token.

pivotkit keeps an answer without the columns the caller's policy hides. A caller whose profile shows
more gets its own copy. It keeps a JSON answer's rows. It reads a CSV answer once in a worker into a
compact table and keeps that, as it keeps a [code source's](code-sources.md#code-thread) data. That read runs within
`compute.timeMs` and `compute.memoryMb`, after the source's `timeMs`. A kept answer goes to a worker
once. Later calls send its key only. The key holds the values and the caller only as a keyed
digest.

What a CSV answer takes in memory:

- The compact table holds each distinct text of a column once, as UTF-8. Each row takes a code of
  one, two or four bytes. Whole numbers take one, two or four bytes. Other numbers and dates take 8
  bytes.
- The table is about the size of the answer or smaller. Two examples:
    - A million rows of four columns with a distinct text in one (27.5 MB of CSV) take about 28 MB.
    - A million rows of eight small whole numbers (19 MB) take 8 MB.
- Packing costs the first call some time. For that million rows with a distinct text it takes
  about 1.2 s instead of 1.1 s, measured on a laptop. Later calls are as fast.
- The table counts against `sourceCache.maxMb` as a code source's table does (see
  [code sources](code-sources.md#code-cache)). pivotkit does not keep a table over a quarter of it. Then every call
  asks the backend again, and the log says so once an hour per source, naming `sourceCache.maxMb`.
- When reading the answer fails or waits too long (`BUSY`, `TIMEOUT`, `LIMIT_EXCEEDED`), pivotkit
  drops the answer. The next call asks the backend again. pivotkit never keeps the raw answer, which
  includes the hidden columns.
- For a caller without an identity, pivotkit keeps nothing. The answer goes straight to the worker
  that computes the call, and that worker drops the hidden columns.

### check-config and check-source { #check-source }

`check-config` prints each HTTP source without calling its backend:

```text
HTTP sources (1):
  vms: backend platform (https://api.example.com/v1)
    GET /customers/{customer}/vms?state={state}&limit=...
    rows at /items
    next page at /next
    up to 10 pages / 20 MiB / 15 s
    kept 300 s per caller
    last good data: up to 3600 s
    create_link: none (no sources.<id>.link)
    draft_schedule: drafts with the caller's params
    params: customer (string, pattern, required), state (running|stopped)
    backend authentication: client credentials as pivotkit-backend at
        https://auth.example.com/application/o/token/, scope platform:read
        (httpSources.backends.platform.auth)
      client secret from the file secrets/backend-secret
          (/etc/pivotkit/secrets/backend-secret)
```

The `backend authentication` lines say how the sign-in works and where its secrets come from: a
variable's name, or a file as written and with its full path. They never show a value or its
length.

A variable that is not set, or a file that cannot be read, is a `PROBLEM`. The server still starts.
The sources that use it answer `SOURCE_UNAVAILABLE` until it is there.

`check-config` warns about:

- a secret file other users of the machine can read, on Linux and macOS (Windows has no such modes)
- a token endpoint on a loopback or private address without `intranet: true`
- a token exchange's `tokenUrl` on another host than its issuer's, since the person's token goes
  there
- a token exchange without `scope`, since some providers, Authentik among them, then issue a token
  without scopes
- a backend's `auth` that no source uses, because each source has its own `http.auth`

In the `Sources` and profile lines, an HTTP source's fields are known only after a load
([reading check-config](rest-settings.md#check-config)).

`pivotkit-server check-source <id> [--param name=value ...] [--config file]` loads a source once as
the server would, without an AI client. The id and the options go in any order. It prints:

- each page's status, content type and size
- the rows and the fields with their types
- when the data is from
- what a caller would get when it fails

Where there is one, it adds the operator's hint:

- the `--param` to re-run with when a required value is missing or a value is refused. It fills in
  the declared example, else `<value>`.
- when the backend answers 401 or 403: the secret behind `http.auth` (its variable or file, never
  the value), or where to set one
- `intranet` for a private address
- `NODE_EXTRA_CA_CERTS` for a certificate. When the variable is set, it says that its file holds no
  authority that signed the backend's certificate.

On success, the last line names the values it loaded with (`OK with customer=acme`). It exits 1 when
the load fails. It exits 2 when the id names no HTTP source, or when the command line is wrong.

It prints no cell value and no secret. Each value in the address is `{name}`, and each literal query
value is `...`. It prints field names, and the keys where the rows' pointer finds no list. These can
be the backend's data, so treat the output as you treat the backend's answers. A load without rows
prints a warning.

With a sign-in, it prints the token endpoint's status, its error code, the scope it granted and
`expires_in`. It never prints a token. A token exchange needs a person's token, which a command line
does not have. For a token exchange, `check-source` asks the token endpoint with the client's
credentials only. It says whether the endpoint answers and takes the client, and does not load the
source. A `--param` for a parameter bound to a claim stands in for the sign-in's claim.

`check-source` uses the same configuration, address rules and limits as the server:

```text
$ pivotkit-server check-source vms --param customer=acme --config pivotkit.json
source vms: GET https://api.example.com/v1/customers/{customer}/vms?state={state}&limit=...
  page 1: 200 application/json, 18342 bytes
  1 page, 18342 bytes, 42 rows, 180 ms
  fields: name (text), cpu (number), state (text), owner (text), tags (text)
  data as of 2026-11-15T08:00:00Z (from the body)
OK with customer=acme
```

With a pointer that matches nothing:

```text
source vms: GET https://api.example.com/v1/customers/{customer}/vms?state={state}&limit=...
  page 1: 200 application/json, 18342 bytes
  pointer /items matched nothing; the body has the keys: results, next
  a caller gets: SOURCE_UNAVAILABLE: the source is not set up correctly; ask the operator and give the request id
FAILED
```

## Code sources { #code }

<span id="code-options"></span><span id="code-load"></span><span id="code-errors"></span><span id="code-cache"></span><span id="code-thread"></span>

A library host gives a source a `load` function instead of a file. [Code sources](code-sources.md)
has its options, what `load` gets and returns, its errors, kept data and where it runs.
