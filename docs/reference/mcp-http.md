---
title: MCP over HTTP
description: The Streamable HTTP endpoint of pivotkit-mcp, its request checks and proxy settings, static tokens and OAuth 2.1, with examples for Authentik, Keycloak and Microsoft Entra ID.
---

# MCP over HTTP { #http }

[pivotkit-mcp](mcp.md) uses Streamable HTTP for its `/mcp` endpoint.
The [configuration table](mcp.md#configuration) lists the settings and their command-line flags.

`--http` serves the MCP endpoint at `/mcp`. From the headers, before it reads
the body, it refuses a declared size that is too large and runs these checks in order:

1. **Host**: only the localhost names, the public URL's host and `--allow-host`. This protects
   against DNS rebinding, as the [transport spec](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http#security-%26-endpoint)
   asks. It cannot be switched off.
2. **Origin**: a request with an `Origin` header (a browser) is refused with 403 unless its host name
   is in `--allow-origin`. A client that sends none (every non-browser client) passes.
3. **Authentication** for `/mcp` ([below](#auth)).

`/mcp` takes `POST` only, since the server keeps no sessions. A browser's `GET` goes to the
page below. Any other request, `HEAD` included, answers 405 with `Allow: POST` after the token check.

- At most 256 connections are open at once. 16 of them are kept for loopback clients, such as the
  health check or a proxy on the same host, so clients on the network that hold connections without
  sending cannot lock them out. A process on the same host can.
- A client has 5 seconds for its headers and 30 for its request.
- A client that stops reading a waiting answer for `http.answerIdleMs` (60 seconds) loses its
  connection, and the log has a warning. The server's own time for the answer does not count. A
  rows answer ends by [its own times](records.md#records-limits), `rest.records.idleMs` and `writeMs`.
- Raise it for paused downloads or very slow networks: progress shows only in large steps. On macOS,
  a client reading 10 KB/s showed one every 52 seconds, and one reading 5 KB/s every 102 seconds, so
  the default cuts the second off. Linux is not measured and can differ.
- With `http.answerIdleMs: 0`, a client that hangs keeps one of the 256 connections, the memory of its
  answer and one of its caller's places (`mcp.concurrency`) until it leaves.
- `http.maxConnectionsPerAddress` caps the connections of one address, the socket's peer. An IPv6
  address counts as it is, not by its network. The default is 32. With `http.trustProxy` every client
  has the proxy's address, so there is no bound by default. `0` switches it off. Raise it where many
  clients share one address without a proxy: an office behind one NAT, or a port published by
  [Docker](container.md#per-address).
- Refused connections are logged at most once a minute: the first at once, the rest when the minute
  ends. The line names each bound that refused a connection since the last line (`total`,
  `loopbackReserve`, `perAddress`), the last address and the counts.
- Behind a proxy (`http.trustProxy`), the protection comes from the proxy: its header and body
  timeouts, its limits per client, and the server's port reachable from the proxy only.
- A request target must be a path, or the absolute form `http://host/path`, read by its path.
  `OPTIONS *` answers 400.

Without authentication, the server answers:

- `/healthz` (`{ "ok": true }`, for a supervisor or a proxy)
- the OAuth discovery documents
- the **quick-start page** at `/`: what the server is, its endpoint, client configurations to copy,
  the auth mode and the tools. A browser that opens `/mcp` is sent there. With `http.page.url`,
  both go to your own page instead ([your page](branding.md#page)).
- the operator's icon at `/icon.png` with `branding.icon` set, and the image's [documentation](container.md#docs) at `/docs/` where it is on

The page lists source ids only when `http.page.sources` is true (default only with auth `none`), and
only sources without scopes. It never lists paths, fields or data. It loads nothing from elsewhere
and has no script ([its Content-Security-Policy](../security.md#server-pages)).

The server listens on 127.0.0.1 unless `--host` says otherwise. It refuses another address without
authentication unless `--allow-unauthenticated` says the network is trusted.

Behind a reverse proxy:

- Forward `/mcp`, `/.well-known/`, `/downloads/` ([download links](delivery.md)) and `/`, and
  the further paths [the REST service's list](rest-settings.md#proxy) names.
- Keep the `Host` header, or add the proxy's name with `--allow-host`.
- Set `--public-url` to the origin people open. It takes no path, so a prefix such as `/reports`
  does not work.
- Keep the server on 127.0.0.1 when the proxy runs on the same machine, and terminate TLS at the
  proxy.
- Turn response buffering off for `/mcp`.
- The server reads no `X-Forwarded-Proto` or `X-Forwarded-Host`: its own origin is `--public-url`.
  Without `http.trustProxy`, client addresses are in the proxy's log only.
- For IIS with ARR, see [PowerShell Universal](../getting-started/powershell-universal.md#psu-iis).

The [REST service's list](rest-settings.md#proxy) has the rest: a host name of its own on a shared host,
`http.trustProxy`, the body size, and an nginx example that also serves `/mcp`.

## Authentication { #auth }

| Mode | For | How |
| --- | --- | --- |
| `none` | stdio, HTTP on loopback | No check. stdio always: the [authorization spec](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#protocol-requirements) says a stdio server takes credentials from its environment. |
| `token` | a team, a proxy, PowerShell Universal | `Authorization: Bearer <token>` |
| `oauth` | any OAuth 2.1 / OpenID Connect provider | The server is an OAuth protected resource |

### Static tokens { #token }

The token comes from `$PIVOTKIT_MCP_TOKEN`, or several named tokens come from `auth.tokens`, each
from an environment variable or a file, each with its own `scopes`. `pivotkit-mcp --http` with
`$PIVOTKIT_MCP_TOKEN` set but auth `none` warns at start and in `--check-config`: "PIVOTKIT_MCP_TOKEN
is set but auth is none; use --auth token (or auth.mode token)". A written `auth.mode: "none"` gives
no warning.

- A token file is read on every request, so a token is rotated without a restart. `"create": true`
  makes a missing file at start.
- A token without `scopes` holds every scope.
- A token has at least 32 characters, only those a bearer token can carry: letters, digits,
  `-._~+/`, and `=` at the end. The start refuses another.
- Make one with `npx -y pivotkit-server token new`, or into a file with `--file <path>`
  ([tokens and keys](tokens.md#credentials)).
- Tokens are compared as SHA-256 digests in constant time and never logged. The server refuses them
  in the address (`?access_token=`) and when a request carries two `Authorization` headers.
- The token's name is the client in the log.
- `auth.tokens[].expires` ends a token at a date ([expiry](tokens.md#token-expires)).
- The server can also issue tokens that expire on their own, with `pivotkit-server token issue`.
  The MCP endpoint takes them like a static token ([signed tokens](tokens.md#signed-tokens)).
- It takes tokens another system issues for its signed-in person, checked with that system's
  public key ([tokens from another system](tokens.md#external-issuers)).

With `--http` and a state directory (`--state-dir`, `$PIVOTKIT_STATE_DIR`), a server that has no
token and listens off loopback makes the token `admin` there at its first start. It does this
instead of refusing to start: `auth.mode` unset off loopback then means `token`
([made at the first start](tokens.md#first-start)).

A token file that is missing, empty or shorter than 32 characters while the server runs refuses
every request with that token (401). The server then writes a warning naming the token and the
cause, at most once a minute.

```json
{ "auth": { "mode": "token", "tokens": [
    { "name": "analysts", "env": "PIVOTKIT_TOKEN_ANALYSTS", "scopes": ["sales", "hr"] },
    { "name": "viewers", "file": "/run/secrets/pivotkit-viewers", "scopes": ["sales"] } ] } }
```

Rotating a token without a break:

1. Add a second entry to `auth.tokens` for the new token, with the same `scopes` and `profile`, from
   a file of its own (`pivotkit-server token new --file <new file> --config <file> --add --name <new
   name>`, with `--scope` and `--profile` as the old one). Restart once, since the list of tokens
   is read at start.
2. Give the clients the new token, one after the other. Both work meanwhile.
3. Remove the old entry (`pivotkit-server token remove <old name>`) and restart.

You can also overwrite a token file in place, without a restart. Every client still on the old value
gets 401 from that moment, so do it only after steps 1 and 2, or when you mean to cut the old value
off. `pivotkit-server token new --file <its file> --force` writes the new value to a temporary file
in the same directory and renames it over the old one, so the server never reads a half-written
file. The warning for a file that cannot be used names the cause (the file is missing, empty, or has
N characters), never the value or the path.

### OAuth 2.1 { #oauth }

The server follows the [MCP authorization spec](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
(revision 2026-07-28) as a protected resource:

- It serves **Protected Resource Metadata** ([RFC 9728](https://datatracker.ietf.org/doc/html/rfc9728))
  at `/.well-known/oauth-protected-resource/mcp`, naming the issuer as its authorization server, and
  the issuer's own metadata at `/.well-known/oauth-authorization-server` for older clients.
- A request without a valid token gets **401** with
  `WWW-Authenticate: Bearer resource_metadata="..." scope="..."`. A token without the required scopes
  gets **403** `insufficient_scope`, naming every scope the call needs.
- An access token must be a **JWT** signed by a key of the issuer's JWKS. The default algorithms are
  RS256, PS256, ES256 and EdDSA, never `none`, never HMAC. The token must carry this issuer, an
  audience of this server (the `resource`, [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707)) or
  one of `audience`, and an expiry. 30 seconds of clock difference are allowed. Why a token failed
  stays on the server. The token is never passed on.
- At start, the server reads the issuer's metadata: RFC 8414, then OpenID Connect discovery. Its
  `issuer` must match exactly. Its `jwks_uri` must be on the issuer's origin unless `jwksUri` is
  set. The read has a time limit and follows no redirects. Until the server has the metadata, `/mcp`
  answers 503 and the server keeps trying.
- Every request to the issuer follows the rules of the server's other outbound requests. That
  covers the metadata, the keys and a download link's sign-in. The sign-in's token endpoint must be
  on the issuer's origin unless `output.downloads.signIn.tokenUrl` names it.
- These requests go to `https://` only, follow no redirects and use no proxy from the environment.
  The address is checked where the connection goes. They read at most 256 KiB of metadata and
  256 KiB of keys. A larger key set is refused, and no token verifies against it.
- Link-local and cloud metadata addresses are never reached. Loopback and private addresses are
  reached only with `auth.intranet: true`, for an issuer in your LAN or cluster (Keycloak,
  Authentik). An IP address as the host works only in an issuer or a `jwksUri` the operator wrote.
- A refused request is a warning in the log that names the setting. `check-config` prints a PROBLEM
  for an issuer on such an address. For a certificate of your own authority, set
  `NODE_EXTRA_CA_CERTS` to its file.
- The server reads the metadata again every hour, and when a token names a key the JWKS does not
  hold, so a moved `jwks_uri` works without a restart. After a read that found nothing new, or that
  failed and kept what is loaded, the next such read waits a minute, so made-up key ids cannot
  hammer the issuer. A made-up key id sent just before a rotation can delay picking up the moved
  `jwks_uri` by up to that minute.
- Keys are fetched from the JWKS and kept for 10 minutes. A new key is fetched at most every 30
  seconds. A token stays valid until it expires: there is no revocation check.

| Key | Default | What it is |
| --- | --- | --- |
| `auth.issuer` | - | The issuer, exactly as its metadata writes it (required, unless `auth.issuers` is set) |
| `auth.issuers` | none | More than one issuer, instead of `auth.issuer` and `auth.jwksUri` ([more than one issuer](sign-in.md#issuers)) |
| `auth.resource` | - | The canonical address of the MCP endpoint, for example `https://reports.example.com/mcp` (required) |
| `auth.audience` | `[resource]` | The `aud` values accepted, for providers that put a client id or an `api://` URI there |
| `auth.requiredScopes` | none (a warning at start) | Scopes every request needs, for example `["pivotkit"]`, with OAuth only. Also the scopes the 401 asks for. With `auth.mode` `"token"`, `check-config` warns |
| `auth.toolScopes` | none | Scopes per tool: `{ "render_view": ["pivotkit:render"], "draft_schedule": ["pivotkit:schedule"] }` |
| `sources.<id>.scopes`, `files.scopes` | none | Scopes a caller needs to see a source (without them it is not listed and is `SOURCE_NOT_FOUND`) |
| `auth.scopesSupported` | `requiredScopes` | What the metadata lists, taken as it is when set ([which scopes](#scopes)) |
| `auth.offerSourceScopes` | false | `true`: the metadata lists the sources' scopes too |
| `auth.scopeClaim` | `scope`, else `scp` | The claim the scopes are read from |
| `auth.subjectClaim` | `sub` | [Claim identifying the person](#subject-claim) for cached data, downloads and limits |
| `auth.algorithms` | RS256, PS256, ES256, EdDSA | Accepted signature algorithms |
| `auth.jwksUri` | the issuer's | Another place for the keys (with `auth.issuers`, each entry's `jwksUri`) |
| `auth.requireTyp` | none | Require a token type, for example `at+jwt` (rejects ID tokens where the provider marks access tokens) |
| `auth.clockTolerance` | 30 | Seconds of clock difference |
| `auth.intranet` | false | The issuer (and `jwksUri`) may be on a loopback or private address: an issuer in your LAN or cluster |
| `auth.allowInsecureIssuer` | false | Accept an `http://` issuer on a loopback address: for a test issuer on this machine only |
| `auth.clientProfiles`, `auth.scopeProfiles` | none | The policy profile of an OAuth client id or scope ([profiles](rest-settings.md#profiles)) |
| `auth.groupProfiles` | none | A person's group to a profile, `[{ "group": "finance", "profile": "finance" }]`: the first entry whose group the token carries wins ([groups](#groups)) |
| `auth.groupsClaim` | `groups` | The claim with the person's groups, a list of texts |
| `auth.groupsSeparator` | none | Also take a text claim, split by this separator (`","`). Without it, a text claim counts as unknown. A group name that holds the separator is split in two |
| `auth.defaultProfile` | none | The profile of a signed-in caller that no token, client, group or scope names. Without it, a signed-in person whom no client, group or scope gives a profile is refused while `groupProfiles` is set |

<a id="subject-claim"></a>**Choosing `auth.subjectClaim`.** The identity binds a code source's cached
data, download links and request limits to a person. Choose a claim users cannot edit. An editable nickname
could let them impersonate someone else or reset their limits. Only non-empty text up to 256 characters
gives an identity. Without one, nothing is kept. If `sub` varies by application, check your
provider's documentation for a stable claim, such as `oid` in Microsoft Entra ID.

#### A client registered in advance { #preregistered-client }

An MCP client registers itself at the issuer when the issuer offers dynamic client registration. The
issuer offers none when its discovery document (`/.well-known/openid-configuration` or
`/.well-known/oauth-authorization-server`) has no `registration_endpoint`. Then create the client at
the provider yourself and give the MCP client its id. Otherwise Claude Code stops with "does not
support dynamic client registration":

```bash
claude mcp add --transport http --client-id <client-id> --callback-port 8080 pivotkit https://reports.example.com/mcp
```

Register `http://localhost:8080/callback` (the port of `--callback-port`) as the client's redirect
URI. For a confidential client, add `--client-secret`, which asks for the secret (or reads
`MCP_CLIENT_SECRET`). A public client with PKCE needs none. Claude Code's own
[MCP documentation](https://code.claude.com/docs/en/mcp) has the current flags. Other MCP clients
work the same way where they take a client id and a fixed redirect URI: register what the client's
documentation names.

Many providers put the client id into the access token's `aud` for such a client. Add that id to
`auth.audience` (`"audience": ["https://reports.example.com/mcp", "<client-id>"]`), unless your
provider sets `aud` to the resource the client asked for.

#### Which scopes the metadata offers { #scopes }

The metadata (`scopes_supported`) lists `auth.requiredScopes`. With `auth.offerSourceScopes: true`,
it lists every scope a source needs too: `sources.<id>.scopes`, and `files.scopes` when files are
allowed, so a person and a client can see which scopes exist. A scope of `auth.scopeProfiles` is
never listed by itself, since a client that asks for it would choose its own profile.

The option is off by default. A provider may refuse a sign-in that asks for a scope it does not
define. The metadata is also public, so it names your scopes to anyone. Define every offered scope at
your provider first. Give scopes neutral names (`pivotkit:sales`, not the name of a confidential
project).

The 401 challenge asks for `requiredScopes` only. A client that follows the MCP specification
(revision 2026-07-28, "Scope Selection Strategy") asks for the challenge's scopes first. It reads
`scopes_supported` only when the challenge names none. So a source's scope reaches a person's token
through the client's own scope setting, the provider's default scopes or `requiredScopes`. A call
that needs more gets 403 `insufficient_scope`, and an empty `list_sources` says what to do. With the
scopes offered, it names them:

```text
0 sources. No source is available with your current sign-in. This server offers the scopes: pivotkit:sales pivotkit:vms. Sign in with one of them, or ask the operator.
```

Without offered scopes it says to ask the operator which scopes to sign in with.
`auth.scopesSupported` replaces the list (check-config warns of a `scopeProfiles` scope in it).
`check-config` prints the scopes offered and warns of a source whose scope is offered nowhere.

#### Groups { #groups }

`auth.groupProfiles` gives a person the profile of their group. That is the first entry, in the
configuration's order, whose `group` the token's `auth.groupsClaim` lists (exact and
case-sensitive).

The groups count as unknown when:

- the claim is missing
- the claim is a text without `auth.groupsSeparator`
- the claim holds something other than texts
- the claim holds more than 100 groups or one longer than 256 characters
- the token says the groups are elsewhere, with an overage marker: `_claim_names` naming the claim,
  or `hasgroups`. Microsoft Entra ID, for example, sends one for a person in many groups. Check your
  provider's documentation.

A person whose groups are unknown never gets a group's or a scope's profile. They get
`auth.defaultProfile`, or, without one, 403 `access_denied` ("your sign-in does not carry your
groups; ask the operator"). A client profile (`auth.clientProfiles`) comes first, so a restricted
model client stays restricted whatever the person's groups.

Groups are read from the access token, so a change takes effect with the person's next access token.
A provider that cuts a long group list without a marker cannot be told from one that sends the whole
list. Check how your provider handles many groups.

A person in none of the groups, whom no client or scope profile names either, gets
`auth.defaultProfile`. Without one, they get 403 `access_denied` ("your sign-in gives you no access
to this server's data; ask the operator"). They never get the sources' own policy, which may show
more than any profile (check-config says so).

With `--log debug`, each sign-in logs how many groups it carried (never which) and the profile
chosen. Groups are never logged otherwise. A refused sign-in's `refused` line names the client (the
app), never the person.

A token stays valid until it expires. Keep the provider's access token lifetime short (minutes), so
taking a person's access away takes effect soon. Also:

- Set `requiredScopes`, so not every token the provider issues for this audience works.
- Set `requireTyp: "at+jwt"` where the provider marks its access tokens so (RFC 9068). An ID token
  is then refused.

Why a token was refused is logged with `--log debug`: jose's reason and the claim, never the token.
The client is the token's `azp` or `client_id` (`client` when it has neither).

Opaque tokens (checked by introspection) are not supported. The provider must issue JWT access
tokens. How a client registers (Client ID Metadata Documents, a pre-registered client or Dynamic
Client Registration) is between the client and the provider. The provider needs a public client with
PKCE, the scopes, and an audience the server accepts.

#### Provider examples { #provider-examples }

The issuer's form and what lands in `aud` differ by provider and setting. Check them in your
provider's documentation and in a decoded access token of your own. Examples:

=== "Authentik"

    The `auth` settings, and the provider's in Authentik (signing key, scope mapping, client type):
    [Sign-in with Authentik](sign-in.md#authentik).

=== "Keycloak"

    ```json
    { "auth": { "mode": "oauth",
        "issuer": "https://login.example.com/realms/example",
        "resource": "https://reports.example.com/mcp",
        "requiredScopes": ["pivotkit"] } }
    ```

    An audience mapper on the client scope puts `https://reports.example.com/mcp` into `aud`.

=== "Microsoft Entra ID"

    ```json
    { "auth": { "mode": "oauth",
        "issuer": "https://login.microsoftonline.com/<tenant id>/v2.0",
        "resource": "https://reports.example.com/mcp",
        "audience": ["api://<application id>", "<application id>"],
        "requiredScopes": ["Reports.Read"] } }
    ```

    The issuer is tenant-specific (not `/common`), and of this form for version 2 access tokens. The
    scopes arrive in `scp`.
