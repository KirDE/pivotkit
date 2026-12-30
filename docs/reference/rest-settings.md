---
title: REST service settings
description: Run pivotkit-server, check the configuration, set up a reverse proxy and choose access profiles, browser origins and limits for the REST service.
---

# REST service settings { #running }

`pivotkit-server` is one command for the [REST service](rest.md#routes), the MCP server and the command line. The
[container image](container.md) runs them the same way ([on Kubernetes](../getting-started/kubernetes.md)):

| Command | What it does |
| --- | --- |
| `pivotkit-server serve [flags]` | HTTP on one port: `/api/v1`, `/openapi.json` at the root, and with pivotkit-mcp installed `/mcp` and its quick-start page. Always `/healthz` and `/readyz`; in the container image `/docs/` ([its documentation](container.md#docs)) |
| `pivotkit-server check-config [flags]` | Whether `serve` would start and what it would expose, then exit. It shows the sources, each field's level and why, the fields the automatic values rule gives or would give `values`, delivery, auth, profiles and REST settings. Exit 1 when it finds a problem, whether or not the server would start with it ([reading it](#check-config)). A policy rule that names no column of the data is a warning (exit 0), with the name probably meant |
| `pivotkit-server check-source <id> [--param name=value ...] [flags]` | Load an [HTTP source](sources.md#check-source) once as the server would. It shows each page's status, content type and size, the rows, the fields with their types (never a value), when the data is from, and what a caller would get when it fails. Exit 1 when it fails, 2 when the id names no HTTP source |
| `pivotkit-server source-from-openapi <file or https URL> --operation <operationId or "GET /path"> [--id <id>] [--backend <name>]` | Propose an [HTTP source](openapi-sources.md#openapi) from one GET operation of an OpenAPI document (JSON). The block goes to stdout, what you must check and decide to stderr. The values you must fill in say `TODO`, and the server refuses them until you do. Exit 2 when the operation cannot be a source |
| `pivotkit-server mcp [flags]` | [pivotkit-mcp](mcp.md)'s runner (stdio by default) |
| `pivotkit-server cli <command> ...` | The [command line](cli.md) `pivotkit`, when pivotkit-cli is installed beside pivotkit-server. The container image has it. Without it, exit 2 with "npm install pivotkit-cli" (or `--global` for a global install) |
| `pivotkit-server healthcheck [url] [--port <port>]` | Exit 0 when `GET /healthz` answers, else 1, also for a usage error such as a url and `--port` together. Without a url it asks `http://127.0.0.1:<port>/healthz`. The port: `--port`, then `http.port` of `$PIVOTKIT_CONFIG`'s file, then `$PIVOTKIT_PORT`, then 3333 |
| `pivotkit-server token new [--file <path>] [--config <file> --add]` | Make a static token: on stdout, or into a file with mode 0600, and with `--add` into `auth.tokens` ([tokens and keys](tokens.md#credentials)) |
| `pivotkit-server token show <name>` | Print the value of a token of `auth.tokens`, as the server reads it. Exit 1 when it is missing or cannot be used, 2 for a name that is not there |
| `pivotkit-server token issue [--expires 1h] [--name <n>] [--profile <p>] [--scope <s>]` | Issue a [signed token](tokens.md#signed-tokens) that expires |
| `pivotkit-server token list` | List every token: ID, name, kind, profile, expiry and status, never a value ([list, revoke, remove](tokens.md#token-list)) |
| `pivotkit-server token revoke <id or name>` | Refuse a signed token from the next request on |
| `pivotkit-server token remove <id or name>` | Take a static token out of `auth.tokens`, or revoke a signed one and take it off the list |
| `pivotkit-server key new --for downloads\|audit [--file <path>] [--config <file> --add]` | Make a key for `output.downloads.key` or `audit.key` ([tokens and keys](tokens.md#credentials)) |
| `pivotkit-server key new --for signing`, `key remove <key id> --for signing` | Add or remove a key that signs tokens ([rotation](tokens.md#signed-keys)) |
| `pivotkit-server --version` | The version |

## Reading check-config { #check-config }

See also [a reader sends you a code](operations.md#support-codes), for a code from a live report.

`check-config`'s first line says whether the server starts:

- "the server does not start with this configuration"
- "the server starts, but not everything will work"
- "the configuration is valid"

The second line counts problems and warnings. Then come every `PROBLEM` line, every `WARNING` line
named by the section it belongs to, and the sections. The issuer's warnings go under `Auth`, where the sign-in is.

A `PROBLEM` ends with what it does:

- `-> the server does not start`: what `serve` refuses. That is an output directory it cannot use, a
  static token that is missing or too easy to guess, an address off loopback without auth, an issuer that is
  not https, an `audit.key` that cannot be read or has fewer than 16 characters (OAuth or an
  external issuer, with `audit.subject: hash`), or a print template the parser refuses.
- What does not work while the server runs: a source file that is not there, a backend secret, the
  download key, an upload header's secret, the download links' client secret, an issuer or upload
  target on an address the server refuses, or an output directory the server cannot write (also a
  warning at start, and 409 `NO_OUTPUT` for a report).

Any `PROBLEM` exits with 1. A `WARNING` does not change the exit code. An issuer whose metadata
cannot be loaded from where you run it is a warning, with the connection's error (for example
`ENOTFOUND`), since the server starts and keeps trying.

```text
pivotkit-server: the server starts, but not everything will work.
1 problem, 1 warning.

PROBLEM: httpSources.backends.platform.auth.clientCredentials.clientSecret:
    the file secrets/backend-secret cannot be read (no such file) -> the
    server starts; vms answers SOURCE_UNAVAILABLE

WARNING (Auth): the token export's scope "typo:scope" is named by no source,
    tool or required scope

Sources (1):
  no description: vms (a model chooses sources by it: sources.<id>.description)
  values listed per shown field: 20 (policy.items)
  results inline in the tool answer: up to 500 cells (policy.inline)
  vms: an HTTP source, described under HTTP sources
    policy: hide by default; name show, cpu show
    fields: known only after a load (pivotkit-server check-source vms loads
        it)
...
Auth: token
  token export from $PIVOTKIT_TOKEN: all scopes, profile export
```

A configuration with an unknown key, a value of the wrong type or a rule it breaks gets no report.
`check-config` and `serve` print why and exit 2. A number out of its range does not stop the check.
The message names every such number found, one per line. Any other broken rule stops the check
where it finds it:

```text
pivotkit-server: 2 problems in the configuration:
  rest.records.maxRows: from 1 to 10000000
  rest.records.concurrency: from 1 to 64
```

Each line holds one fact. A fact under another is two spaces further in, a wrapped line four. Lines are
wrapped at 78 columns at spaces. A path stands on a line of its own and is never cut, so a long one makes its line longer.

The output prints the limits and defaults that matter with their values: the exposure limits, the
output directory's size, CORS, where the OpenAPI document is and who may read it. A field's level
says whether it comes from a rule or the default. A secret is named by its variable or by its file,
as written and with its full path, never by its value.

Over stdio (`pivotkit-mcp` without `--http`), there are no download links and no signed-in person.
The `Transport:` section says which sources therefore cannot be used.

"New in this version" names the changes of this release that apply to the configuration, one per
line. Each links to its section of the [upgrading page](../getting-started/upgrading.md).

## Server flags and environment variables { #serve }

The flags of `serve` are the [MCP runner's](mcp.md#configuration) without `--http`, `--allow-dir`
and `--list-files`, plus `--enable rest,mcp`. `--enable` sets `http.enable`, what to serve. The
default is REST, and MCP when pivotkit-mcp is installed.

- The configuration file is `--config` or `$PIVOTKIT_CONFIG`.
- The one static token without `auth.tokens` is `$PIVOTKIT_TOKEN`. Set while auth is `none`, it gets
  a warning at start and in `check-config`, over HTTP only: "PIVOTKIT_TOKEN is set but auth is none;
  use --auth token (or auth.mode token)". A written `auth.mode: "none"` gives no warning.
- `$PIVOTKIT_PORT` sets the port when neither the flag nor the file does.
- An unknown flag is a usage error (exit 2) that points to `--help`.

It is one configuration for both endpoints. Only the REST service reads `rest.*`. Only the MCP
endpoint reads `http.allowOrigins` and shows the page of `http.page`. `http.page.url` sends `/` to
your own page on a REST-only server too ([your own name and links](branding.md#page)).

## Health checks { #health }

`/healthz` and `/readyz` answer `GET` and `HEAD`. `/healthz` answers `{ "ok": true }` while the
process runs. `/readyz` answers 200 when the server can take work, and 503 otherwise:

- The 200 answer is `{ "ok": true, "checks": { "auth": true, "workers": true, "output": true } }`:
  an OAuth issuer loaded ([of several](sign-in.md#issuers), one), workers up, the output directory
  writable.
- The 503 answer has `reason` in fixed words (`"the OAuth issuer's metadata is not loaded; see the log"`).
- Both name the OAuth issuers not loaded yet in `waiting`, by their option: `["auth.issuer"]` with
  one issuer, `["auth.issuers[1].issuer"]` with several.

## Stopping the service { #stopping }

On SIGTERM or SIGINT, the server takes no new connection. It lets running requests finish for up to
`http.graceMs` (25 seconds by default).

Windows has no SIGTERM. There, Ctrl+C stops the server this way, also the Ctrl+C event of a service
manager. CI does not test this stop on Windows.

Closing the console window sends SIGHUP instead. The server does not wait for running requests then,
and Windows ends the process about 10 seconds later at the latest. A forced end of the process, for
example in Task Manager, ends it at once.

## HTTP and output settings { #settings }

| Key | Default | What it is |
| --- | --- | --- |
| `http.enable` | `["rest"]`, plus `"mcp"` when installed | What `serve` serves |
| `http.trustProxy` | false | Read the client's address from `X-Forwarded-For` (the last entry) for the limits and the log's `address` (the proxy is then `peerAddress`, [correlation with the proxy](operations.md#correlation)) |
| `log.level`, `log.format`, `log.address` | info, auto, on | The log's level, its format (text on a terminal, JSON otherwise) and whether lines name the client's address. Flags `--log`, `--log-format`, `--log-address`. Variables `PIVOTKIT_LOG_LEVEL`, `PIVOTKIT_LOG_FORMAT`, `PIVOTKIT_LOG_ADDRESS` ([operations](operations.md#settings)) |
| `http.maxConnectionsPerAddress` | 32, none with `http.trustProxy` | Connections one address may hold (loopback excepted), counted by the socket's peer. `0` switches the bound off. Raise it where many clients share one address without a proxy, such as an office behind one NAT ([MCP](mcp-http.md#http) has the details) |
| `http.answerIdleMs` | 60000 | How long a client may stop reading a waiting answer before the server closes its connection (30000 to 3600000). `0`: no limit, and a client that hangs keeps its connection ([MCP](mcp-http.md#http) has the details) |
| `http.graceMs` | 25000 | How long a stop waits for running requests |
| `output.create` | true | [Create the output directory](#output-limits) at start if missing |
| `output.maxFiles`, `output.maxMb` | 1000, 1024 | [Limits on files and MiB](#output-limits) for reports and drafts |
| `output.maxAgeDays` | 30 | [Days to keep reports and drafts no longer awaiting approval](#output-limits) |
| `output.draftMaxAgeDays` | 0 (never) | [Days to keep drafts awaiting approval](#output-limits) |
| `output.template` | built-in | The [print template](print-template.md) of every html report whose source sets none, data sent in the request too. A source's `sources.<id>.template` wins. A missing file fails html reports only, with 502 `SOURCE_UNAVAILABLE` |
| `output.downloads` | on (plain links for open sources) | The server's own [download links](delivery.md): `enabled`, `expiresMinutes` (60), `bind` (`signIn`, `once`, `none`), `key`, `signIn` |
| `output.upload` | none | [Upload to your store](delivery.md#upload): `url` or `presign`, `headers`, `link`, `linkOrigins`, `method`, `timeMs`, `maxBytes`, `keepLocal`, `bind`, `intranet` |
| `rest.openapi` | `"auth"` | Who gets `/openapi.json`, at the server's root |
| `branding.name`, `.docsUrl`, `.schemaUrl`, `.icon`, `.colors`, `.support`; `docs.serve` | pivotkit's; `"auto"` | The name end users see, the base of the documentation links or `null` for none, the folder of the view file's schema, an icon, the pages' accent colour and the viewer page's support link ([your own name, colours and links](branding.md)); whether `/docs/` serves the [container image](container.md#docs)'s documentation: `"auto"` while `branding.name` is pivotkit's, `"on"`, `"off"` |

## Behind a reverse proxy { #proxy }

- Forward `/api/v1/`, `/openapi.json`, `/.well-known/oauth-protected-resource/api/v1` and
  `/downloads/`. With MCP, also forward `/mcp`, `/.well-known/` and `/`.
- Forward `/icon.png` with `branding.icon`, `/` with `http.page.url`, and `/docs/` in the [image](container.md#docs).
- Keep the `Host` header, or add the proxy's name to `http.allowHosts`.
- Set `http.publicUrl` to the origin people open, such as `https://reports.example.com`.
- `http.publicUrl` takes no path, user name, password, query or fragment. The server serves at the
  root of its host. On a shared host, give pivotkit a host name of its own, such as a subdomain, or
  route the paths above at the root. A prefix such as `/reports` in front of them does not work.
- Set `http.trustProxy` when the proxy adds the client's address to `X-Forwarded-For`. Otherwise
  every client has the proxy's address and shares one count of refused tokens (the [limit](#limits)
  per address).
- Set `http.trustProxy` only when the service is reachable through the proxy alone. A client that
  reaches the server directly can write any `X-Forwarded-For`.
- Let the proxy take bodies of 2 MiB (nginx's default is 1 MiB), or `rest.data.maxBytes` where
  callers [send data](rest.md#data).

For nginx:

```nginx
location ~ ^/(api/v1/|openapi\.json$|mcp$|\.well-known/|downloads/|healthz$|readyz$|icon\.png$|docs/|docs$|$) {
    proxy_pass http://127.0.0.1:3333;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_buffering off;
    proxy_read_timeout 60s;
    client_max_body_size 2m;
}
```

## Windows service { #windows }

Without containers, on Windows next to PowerShell Universal, `pivotkit-server serve` runs as a
service with a service manager of your choice. [PowerShell Universal](../getting-started/powershell-universal.md#psu)
has the steps: an account of its own, its file rights, the token from a PSU secret, a rotated log,
and IIS with ARR in front. CI runs the server's tests on Linux, macOS and Windows. Its tests of
file modes, owners, FIFOs, symbolic links and the stop on SIGTERM run on Linux and macOS only.
[#209](https://github.com/eizedev/pivotkit/issues/209) tracks junctions and hard links on Windows.

## Exposure policy and profiles { #profiles }

The exposure policy is the [MCP server's](mcp.md#policy). Each field has a level: `show`, `values`,
`summary` (default) or `hide`. A source's policy goes over the server's. The
[automatic values rule](mcp.md#auto-values) is opt-in.

A REST caller is a program, not a model, but the levels hold, and what they cannot keep from a
caller is the same: repeated requests can tell
[how many rows hold a value](../privacy.md#personal-data) of any field it may filter by.

[What reaches an AI model](../model-data.md#rest) shows the answers per token.

| Level | `GET /sources/{id}` | Findings | Results |
| --- | --- | --- | --- |
| `show` | values up to `items`, `complete`, smallest and largest | `itemCase`; `itemUnknown` and `sortNoItems` where the list is complete; `noRowsKept`, `filterEmpty`, `tableCut`, `chartCut`, `cellsCut` when every field of the view is `show` | inline where `rest.inline` and `inline` allow |
| `values` | every value, sorted, `complete: true` (`auto: true` from the automatic rule) | `itemCase`, `itemUnknown`, `sortNoItems` | file only, `withheld` |
| `summary` | name, type, counts | none about items | file only, `withheld` |
| `hide` | not listed | none | dropped |

A **profile** gives one caller more (or less) than the default. It is a named policy of the same
shape in `policy.profiles`. A caller gets one profile, the first of these that names one:

1. A static token's own (`auth.tokens[].profile`).
2. Its OAuth client's (`auth.clientProfiles`). A client's profile wins over a person's groups both
   ways. A restricted model client stays restricted, and a trusted client's profile applies to
   everyone using it.
3. The first entry of `auth.groupProfiles` whose group the person's token carries
   ([groups](mcp-http.md#groups)). When the token's groups are unknown, only step 5 follows. Without
   step 5, the answer is 403 `NOT_ALLOWED`.
4. The one profile its OAuth scopes name (`auth.scopeProfiles`). Scopes that name two different
   profiles name none.
5. `auth.defaultProfile`, for every signed-in caller (a static token without a profile too).

Without any of these, a caller gets the sources' own policy, never more. With `auth.groupProfiles`,
a signed-in person whom none of these names gets 403 `NOT_ALLOWED` instead
([groups](mcp-http.md#groups), `defaultProfile` below). Profiles are never merged.

The server lays the profile over each source's policy:

- A field the source's policy hides stays hidden in every profile. The server drops it when it
  reads the data.
- Any other field takes the profile's level for it, else the profile's `default`, else the source's
  level.
- `items`, `rows`, `counts`, `inline` and `results` are the profile's where it sets them. A profile
  with `results: true` may download from a source whose own policy says `results: false`.

A caller bound to a profile never gets the automatic values rule. It gets what its profile and the
source say. With `policy.autoValues: true`, a profile that only adds `results: true` (the `export`
profile below) therefore sees less than a plain token. A field the rule lists for the plain token is
`summary` for it. Give such a profile `values` where it needs them, in its `fields` or as its
`default`. `check-config` prints each profile's levels per source.

To give a group more, bind a profile to its OAuth scope. Here a plain token sees `Status` as a
complete list and nothing else. A token with the scope `pivotkit:analyst` sees every value but
`Customer`:

```json
{
  "sources": { "tickets": { "file": "data/tickets.csv", "policy": { "fields": { "Status": "values", "Customer": "hide" } } } },
  "policy": { "profiles": { "analyst": { "default": "show" } } },
  "auth": { "mode": "oauth", "issuer": "https://login.example.com", "resource": "https://reports.example.com/mcp",
    "scopeProfiles": { "pivotkit:analyst": "analyst" } }
}
```

| Caller | `Status` | `Priority` (no rule) | `Customer` |
| --- | --- | --- | --- |
| plain token | `values` | `summary` | hidden |
| token with `pivotkit:analyst` | `show` | `show` | hidden |

```json
{
  "sources": { "sales": { "file": "data/sales.csv", "policy": { "fields": { "Region": "show", "Customer": "hide" } } } },
  "policy": {
    "profiles": {
      "analyst": { "default": "show" },
      "export": { "results": true }
    }
  },
  "auth": { "mode": "token", "tokens": [
    { "name": "dashboard", "file": "/run/secrets/dashboard", "profile": "analyst" },
    { "name": "nightly-export", "file": "/run/secrets/export", "profile": "export" },
    { "name": "scripts", "file": "/run/secrets/scripts" } ] }
}
```

Here:

- The dashboard sees every value of `sales` except `Customer`.
- The nightly export may download files.
- The scripts get the default.

`results: true` means: this caller may read every value of every field that is not hidden, in a
file, whatever level the field has. Give it only to callers that may. Profiles apply to the MCP
endpoint too: a model's token with the `analyst` profile sees values. The exception is `results`,
which only the file route reads.

| Key | Default | What it is |
| --- | --- | --- |
| `policy.profiles.<name>` | none | A profile: `default` (show, values or summary), `fields`, `items`, `rows`, `counts`, `inline`, `results`, `records` ([rows route](records.md#records)), `data` ([data in the request](rest.md#data)) |
| `policy.results`, `sources.<id>.policy.results` | false | Downloads through the file route for callers without a profile, per source |
| `auth.tokens[].profile` | none | A static token's profile |
| `auth.clientProfiles` | none | OAuth client id (`azp` or `client_id`) to profile: `{ "report-bot": "export" }` |
| `auth.scopeProfiles` | none | OAuth scope to profile: `{ "pivotkit:export": "export" }` |
| `auth.groupProfiles` | none | A person's group to profile, the first match wins: `[{ "group": "finance", "profile": "finance" }, { "group": "staff", "profile": "staff" }]` |
| `auth.defaultProfile` | none | The profile of a signed-in caller that nothing above names |

Groups to profiles, with a narrow profile for everyone else:

```json
{
  "policy": { "profiles": { "finance": { "default": "show" }, "staff": { "fields": { "Region": "show" } }, "restricted": { "default": "summary" } } },
  "auth": { "mode": "oauth", "issuer": "https://login.example.com/realms/example", "resource": "https://reports.example.com/mcp",
    "groupProfiles": [ { "group": "finance", "profile": "finance" }, { "group": "staff", "profile": "staff" } ],
    "defaultProfile": "restricted" }
}
```

A person in both groups gets `finance`, since it comes first. `check-config` warns when a later entry
shows a field an earlier one holds back. It compares the levels in each source, with its policy.

Without `defaultProfile`, the server refuses a person with 403 `NOT_ALLOWED` when they are in none
of the groups and their client or scopes name no profile (the MCP endpoint answers
`access_denied`). Set `defaultProfile` to a narrow profile to
let such people in. `check-config` warns when it is missing.

## CORS { #cors }

CORS is off by default. The server refuses a request with an `Origin` header (from a browser) with
403 `FORBIDDEN_ORIGIN`. Programs send no `Origin` header.

`rest.cors.origins` lists the browser origins allowed to call. Write each exactly as a browser sends
it (`https://app.example.com`, never `*`). For these origins:

- The server answers a preflight (`OPTIONS`) before sign-in.
- Every answer, errors included, carries `Access-Control-Allow-Origin` with that origin and
  `Vary: Origin`.

The REST routes never read cookies, so no credentials mode is needed: the page sends the token in the
`Authorization` header. MCP's `http.allowOrigins` is a separate list, and so is `rest.browser.origins`
for pages with a browser token ([the browser path](../security.md#browser-path)).

| Key | Default | What it is |
| --- | --- | --- |
| `rest.cors.origins` | none | Browser origins allowed to call |
| `rest.cors.maxAge` | 600 | Seconds a browser may keep a preflight's answer |
| `rest.browser.*` | | The browser path's pages, lifetime, key, access levels and group titles ([settings](records.md#records-browser-settings)) |

## Limits { #limits }

The REST service applies [core limits](../concepts/limits.md), `compute.*` worker limits
([MCP](mcp.md#configuration)) and limits per caller. A caller is an OAuth issuer and subject,
a named static token or `local` without sign-in. A token without a subject counts for its client.
All users of one OAuth client share eight times `rest.rateLimit` and eight times `rest.concurrency`.
The log records refusals as `limit: clientRate` and `limit: clientShare`.

| Key | Default | What it is |
| --- | --- | --- |
| `rest.rateLimit.perMinute`, `.burst` | 120, 30 | Requests per minute, with up to `burst` at once after a pause |
| `rest.rateLimit.failedAuthPerMinute` | 30 | Refused tokens per address and minute. Beyond that, a wrong token from that address gets 429 instead of 401. A right one still works |
| `rest.concurrency` | 4 | Requests of one caller at once |
| `rest.inline` | false | csv and json results inline in the answer, where the policy allows |

The [rows route](records.md#records-limits) has limits of its own (`rest.records`).

Over a limit, the answer is 429 `RATE_LIMITED` with `Retry-After`. The MCP endpoint has the same
limits with counts of its own (`mcp.rateLimit`, `mcp.concurrency`, see [MCP](mcp.md#configuration)).

- The server checks a token once per request.
- The counts live in the memory of one process. Two instances behind a load balancer count on their
  own.

The server holds at most 256 connections, and 32 per address (`http.maxConnectionsPerAddress`, none
by default with `http.trustProxy`). It closes the connection of a client that stalls: 5 seconds for
its headers, 60 without reading a waiting answer (`http.answerIdleMs`). [MCP](mcp-http.md#http) has the
details. On a network you do not trust, put a reverse proxy in front.

### The output directory { #output-limits }

Without a configuration file, a relative `output.dir` starts in the working directory. The server warns
when it creates the directory and parents (0700, or 0755 subject to the umask with `output.baseUrl`).
With `output.create: false`, a missing directory is an error. `check-config` says whether it exists,
will be created or cannot be created (an unwritable parent, a name too long or a symbolic link loop).

Use a separate `output.dir`. If it holds the configuration, a source, print template or token file,
the server warns at start and deletes nothing. A full directory then returns 409 `NO_OUTPUT`.
The default age limit is off there. Setting either age limit above zero prevents the server from starting.

Only top-level reports (`<name>.pivotkit-out.<format>`) and schedule drafts
(`<name>.pivotkit-out.report.json`) count towards `output.maxFiles` and `output.maxMb` (MiB of
1,048,576 bytes). Files you mark by hand count too and may be deleted. Unmarked files, including
older releases' reports, and subdirectories stay untouched.

The server writes one file at a time and deletes the oldest reports to make room. It keeps drafts.
Waiting drafts may use at most half of each limit (none if `output.maxFiles` is 1). A draft over either
cap returns 409 `NO_OUTPUT`, leaving room for reports.

At start and hourly, the server deletes reports and drafts older than `output.maxAgeDays` days unless
`status` is `"draft"`. Waiting drafts follow `output.draftMaxAgeDays` independently. Zero disables
each limit. Either sweep removes temporary files from interrupted writes after one hour
(`.<name>.pivotkit-out.<format>.<pid>-<random>.tmp`). They neither count nor get deleted to make room.

All callers share the limits. A render can delete anyone's report, breaking its `output.baseUrl`
link (404) or server download link (410 `LINK_EXPIRED`). Files lose their owner on restart. With
`auth.mode: "none"`, all callers are the same. Use one process per directory. Each keeps its own count.
Set `output.maxFiles` well above the number of renders between clean-ups. Keep [rate limits](#limits) and the 30-day expiry.
Give `render_view` and `draft_schedule` separate `auth.toolScopes`. Remove unapproved drafts regularly.
