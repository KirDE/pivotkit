---
title: Access rules for MCP and REST clients
description: How to give clients different access to the same source with separate stdio configurations or HTTP profiles for tokens, OAuth clients, groups and scopes.
---

# Access rules for MCP and REST clients { #per-client }

Over stdio, give each client its own configuration. Over HTTP, use profiles to control what each
client can see on a shared server. The examples compare the answers to the
[same request for revenue by channel](../model-data.md#levels).

## A client on your machine (stdio) { #stdio }

A client that starts `pivotkit-mcp` itself signs in to nothing. The server has one caller, `local`,
and no profile applies. `auth` settings do nothing over stdio. This client sees the policy in the
configuration it starts. A client with file or shell tools can also read the report and source files
([what the policy does not cover](../model-data.md#beyond-policy)).

To give two clients different rules, give each its own configuration file:

- a `"default": "summary"` file for a client whose model runs at a provider
- a `"default": "show"` file for a client whose model runs on your machine

With `files.allowDirs`, the model may name any file in those directories as a source
(`file:q3.csv`), at the levels that `files.policy` sets. The first line of every such file becomes
field names the model sees, so put only data files there.

## Tokens and profiles over HTTP { #tokens }

Over HTTP (`pivotkit-mcp --http` or `pivotkit-server serve`), one server serves several clients.
Each client has its own [profile](rest-settings.md#profiles): a named policy laid over each
source's policy. This configuration gives:

- a cloud assistant names and counts, plus `Region` and `Channel`'s list
- a model on your own hardware every field but `Discount`
- PowerShell Universal the sources' policy
- a nightly export the file route

```json
{
  "sources": { "sales": { "file": "/srv/reports/sales.csv", "title": "Sales", "policy": { "fields": { "Discount": "hide" } } } },
  "output": { "dir": "/srv/reports/out" },
  "policy": {
    "profiles": {
      "cloud": { "default": "summary", "fields": { "Region": "show", "Channel": "values" }, "data": false },
      "local": { "default": "show" },
      "export": { "results": true }
    }
  },
  "auth": { "mode": "token", "tokens": [
    { "name": "claude-cloud", "env": "CLOUD_TOKEN", "profile": "cloud" },
    { "name": "local-model", "env": "LOCAL_TOKEN", "profile": "local" },
    { "name": "psu", "env": "PSU_TOKEN" },
    { "name": "nightly-export", "env": "EXPORT_TOKEN", "profile": "export" } ] }
}
```

`Discount` stands for a field no client may see, such as a column about people. The source hides it,
so it stays hidden in every profile. `check-config` prints what each profile gets per source:

```text
Profile cloud:
  policy: summary by default; Region show, Channel values
  sales: Region show, Country summary, Product summary, Category summary,
      Channel values, Month summary, Units summary, Revenue summary, Discount
      hide

Profile local:
  policy: show by default
  sales: Region show, Country show, Product show, Category show, Channel show,
      Month show, Units show, Revenue show, Discount hide
```

The same request, "Revenue by channel as CSV", over `/mcp`:

=== "claude-cloud"

    ```text
    Done: csv, saved as sales.csv; content withheld. Valid: 0 errors, 0 warnings. Data as of 2026-11-15 16:48 UTC.
    ```

    ```json
    { "withheld": ["rows", "columns", "bytes", "content"],
      "output": { "name": "sales.pivotkit-out.csv", "filename": "sales.csv", "note": "The report is saved on the server; ask the operator how to open it.", "format": "csv" },
      "message": "The report is saved on the server; ask the operator how to open it. Its content was not shown to the assistant: results over fields that are not fully shown (Channel, Revenue) stay in the file; open it to see them. Data as of 2026-11-15 16:48 UTC." }
    ```

    The server refuses a table it sends with `inline:`: "NOT_ALLOWED: this server takes no data sent
    in the request (the operator switched it off); use a source from list_sources (request id ...)".

=== "local-model"

    ```json
    { "summary": { "rows": 4, "columns": 2, "sourceRows": 2000, "keptRows": 2000, "truncated": false },
      "inline": { "format": "csv", "text": "Channel,Sum of Revenue\r\nDirect,1843744.5\r\nOnline,626768.25\r\nPartner,1985166.75\r\nGrand Total,4455679.5\r\n" },
      "output": { "name": "sales.pivotkit-out.csv", "filename": "sales.csv", "note": "The report is saved on the server; ask the operator how to open it.", "format": "csv" } }
    ```

    Its file gets no link either. The source's fields are `values` or `summary` for `claude-cloud`.
    A static token names no person to bind a link to.

How a profile combines with a source's policy:

- A field the source hides stays hidden in every profile.
- Any other field takes the profile's rule for it, else the profile's `default`, else the source's
  level. So a profile with a `default` replaces the source's levels for every field it does not
  name.
- `items`, `rows`, `counts`, `inline`, `results` and `data` are the profile's where it sets them.
  `records` is only a profile's ([rows route](records.md#records)).
- A caller bound to a profile never gets the [automatic values rule](mcp.md#auto-values).
- A caller without a profile gets `auth.defaultProfile` where it is set. Otherwise it gets the
  server's and the source's policy.

## OAuth: clients, groups and scopes { #oauth }

With [OAuth](mcp-http.md#oauth) a caller gets the first profile of these that names one:

1. Its OAuth client's profile (`auth.clientProfiles`, by `azp` or `client_id`). A client's profile
   wins over the person's groups. So a cloud assistant's client stays restricted whoever uses it,
   and a trusted client's profile applies to everyone who uses it.
2. The first entry of `auth.groupProfiles` whose group the person's token carries. A token whose
   groups are cut, missing or elsewhere (an overage marker) skips to step 4.
3. The one profile its scopes name (`auth.scopeProfiles`).
4. `auth.defaultProfile`. Without it, a person whom nothing above names is refused (403) where
   `auth.groupProfiles` is set. Where it is not set, that person gets the sources' policy.

The profiles of the configuration above, bound this way:

```json
{ "auth": { "mode": "oauth", "issuer": "https://login.example.com/realms/example", "resource": "https://reports.example.com/mcp",
    "requiredScopes": ["pivotkit"],
    "clientProfiles": { "cloud-assistant": "cloud", "local-model": "local" },
    "groupProfiles": [ { "group": "finance", "profile": "finance" }, { "group": "staff", "profile": "staff" } ],
    "scopeProfiles": { "pivotkit:analyst": "local" },
    "defaultProfile": "cloud" } }
```

The profiles also hold `"finance": { "default": "show" }` and
`"staff": { "fields": { "Region": "show" } }`. This is what `describe_source` said to tokens of a
test issuer:

| Token | Profile | `Region` | `Channel` | `Revenue` |
| --- | --- | --- | --- | --- |
| client `cloud-assistant`, person in `finance` | cloud | show | values | summary |
| client `local-model` | local | show | show | show |
| another client, person in `finance` | finance | show | show | show |
| another client, person in `staff` | staff | show | summary | summary |
| another client, no group, scope `pivotkit:analyst` | local | show | show | show |
| another client, no group | cloud (the default) | show | values | summary |
| another client, groups elsewhere (overage) | cloud (the default) | show | values | summary |

A source's `scopes` keep the source from callers without them. `auth.toolScopes` does the same for
a tool: a token without `render_view`'s scopes gets `NOT_ALLOWED` from it. With OAuth, it gets a
challenge for the scopes. Groups and scopes come from the access token, so a change takes effect
with the person's next token. Keep the token's lifetime short.

## Programs over REST { #rest }

REST callers are programs, not models. They get the [same profiles](rest-settings.md#profiles) by
the same rules. What differs:

- **No inline results** unless the operator sets `rest.inline: true`, because a program could
  enumerate through them.
- **Downloads**: `POST /api/v1/views/render/file` returns the file only where the caller's policy
  has `results: true`. Such a caller may read every value of every field that is not hidden, in a
  file, whatever level the field has. A caller with `data: true` also gets the file of a report over
  its own `inline:` table this way.
- **Data in the request** is off until a profile has `"data": true`.

The request above over REST, with the tokens of the configuration above:

| Token | `POST /views/render` | `POST /views/render/file` |
| --- | --- | --- |
| `psu` (no profile, no `auth.defaultProfile`) | 200, `withheld`, "Its content is not part of this answer: results over fields that are not fully shown (Channel, Revenue) stay in the file." | 403 `NOT_ALLOWED`, "your token may not download files; ask the operator for a token whose profile has results: true" |
| `nightly-export` (`results: true`) | 200, `withheld` | 200, the CSV file |
| `local-model` | 200, `summary` with the counts, no inline result | 403 `NOT_ALLOWED` |

You may give a model the REST API, for example through a tool that calls it or an agent with a
token. Then the model reads what the program reads. Give its token a profile as you would on MCP,
without `results: true`.

PowerShell Universal scripts and apps call the REST service with a token of their own. See
[PowerShell Universal](rest.md#psu). Give that token the profile its use needs. Give it
`results: true` only where the script hands files to people who may see every value.
