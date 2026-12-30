---
title: Server security
description: What an AI model can read through MCP, what callers can request over REST and how the server limits outbound requests.
---

# Server security

For the requests each part of pivotkit makes, see [Network requests](security.md#network).
[Privacy for operators](privacy.md) describes who sees the data and how long it stays.

## The MCP server { #mcp }

[pivotkit-mcp](reference/mcp.md) lets an AI model build reports over data the operator names. It
treats the model as a caller that may have been steered by text it read. It treats the data as text
that may try to steer the model. [What reaches an AI model](model-data.md) shows the answers a model
gets at each level. See [how to set rules per client](reference/client-policies.md#per-client).

- **Through pivotkit, the model gets what the policy shows.** It gets what the
  [exposure policy](reference/mcp.md#policy) allows per field. [Each level](model-data.md#levels)
  shows what the model reads.

    - A view may touch a field that is not `show`, `values` included. Then its result is written to a
      file. The answer has no row count, size or content.
    - Findings are decided per field. A finding about a field's items comes only for a field whose
      values are listed.
    - A finding that would tell whether rows exist comes only for a view of `show` fields. Such
      findings are "a filter keeps nothing" and "a table was cut". So an empty combination of two
      listed values says nothing.
- **The automatic values rule is off by default.** With `policy.autoValues: true`, a text field that
  looks like a category lists its values without a rule of its own. A field looks like a category
  when it has:
    - few values, each in many rows, and short ones
    - nothing that looks like an e-mail address, a phone number, an IBAN, an address on the web or
      an IP address
    - a name that is not on a deny list

    The rule decides from counts taken when the data is read, never from a person's judgement.
    Before you switch it on for personal data, run `check-config` and read what it lists. Set an
    explicit `default` or a field rule where the rule must not apply. It never applies to a `file:`
    path, never where a `default` is written, and never to a caller bound to a profile.

    A draft (`suggest_view`, a layout) reads no counts or span of a field that is not shown. It reads
    no counts where `counts` is false. A date field there is grouped by quarter, whatever its span.

- **The policy is not confidentiality.**
    - A model can still learn from what it may see: results over `show` fields, the lists of `values`
      fields, and counts.
    - Repeated requests can tell [how many rows hold a value](privacy.md#personal-data) of any field
      the caller may filter by.
    - Every number in a report is real. A small group can identify a person.
    - Field names are data too.

    Leave out of the data, or `hide`, what the model must not learn about.

- **Over stdio, the policy is no access control against a client with file tools, and links reach
  the model.** [What the policy does not cover](model-data.md#beyond-policy) says what follows.

- **Data values are text, never instructions.** Names and values reach the model only inside the
  result's JSON. They are cleaned of control and direction characters and cut at 80 characters. They
  never appear in the sentence a tool answers with, in the tool descriptions or in the instructions.
  A model can still be misled by them. The skill and the instructions tell it they are data.
- **Files**: no directory is open to the model by default.
    - With `files.allowDirs`, the model may name files inside those directories. The server checks
      them by real path, on the path and again on the open file.
    - A hard link is refused, unless `files.hardLinks` is true.
    - A file that is missing, outside or replaced gets one answer, so paths outside cannot be probed.
    - This is not a sandbox (see [the command line](security.md#the-command-line)). Run the server as a user
      that can only read what it should.
    - Configured sources are the operator's paths and need no allowed directory. A `file:` path to
      one of them is that source, with its scopes and policy, also after a link moved.
    - The output directory may not lie inside an allowed directory.
    - Every file in an allowed directory can be read. Its first line becomes field names the model
      sees, so keep only data files there.
- **Output** goes only to the operator's output directory:
    - Reports are new files that never replace one. Their names are cleaned to letters, digits,
      spaces, dots, underscores, dashes and parentheses.
    - In a directory a web server serves, names start with 22 random characters. Protect that server
      as you would the data. Note that a report gets an address there only when it is over an open
      source ([download links](reference/delivery.md)): hidden by default with its shown fields
      listed, or every field shown.
    - When the directory is full (`output.maxFiles`, `output.maxMb`), a new report deletes the
      oldest reports, so one caller cannot stop rendering for everyone. But any token that may
      render can push other callers' reports out. Drafts awaiting approval are never deleted this
      way. [The output directory](reference/rest-settings.md#output-limits) has the caps and what to set
      against it.
- **Data the model sends** (`source` `inline:`, [details](reference/mcp.md#data)) belongs to the
  model, not the operator:
    - No exposure policy applies to it.
    - A report over it is no proof that its content came from the operator's data.
    - It has a fixed cap. The operator may lower the cap or switch it off with `mcp.data`, but never
      raise it.
    - `rowCount` must match the rows sent.
    - The report is computed in a worker like one over a file. The table is checked in the main
      thread first.
    - It is never cached, and cannot be linked or scheduled.
    - Formulas in its cells are written safe like any other text.
    - A report over it lands in the output directory like any other and counts against its quota.
- **Download links** ([details](reference/delivery.md)): over HTTP the server serves a report under
  a link that expires, by default after 60 minutes.
    - The link is an HMAC-signed token with 128 random bits. The server checks it in constant time.
      A forged and an unknown link get the same 404. The link names no file.
    - A source can be closed: a field at `values` or `summary`, a field hidden under the default
      `show`, or a field shown to some callers only. A report over such a source gets a link only
      where the link is bound in one of two ways:
        - to the person's sign-in: OpenID Connect code flow with PKCE, `state` and `nonce`. Only a
          sign-in with the issuer and subject that asked gets the file. The token holds them as an
          HMAC.
        - as the operator's explicit choice, used once. A GET never uses it, so a link preview
          cannot.
    - Otherwise the report gets no link. A link anyone can open would let the client or the model
      fetch what was withheld from it.
    - Over REST, such a link also needs `results: true`.
    - Links carry no internal address. Off loopback, there is no link without `http.publicUrl`.
    - The log never holds a token.
    - The token is in the link's path, so proxy logs and browser history hold it. Keep proxy logs of
      `/downloads/` short.
- **Upload to the operator's store** ([details](reference/delivery.md#upload)): the store is the
  operator's configuration, never a caller's.
    - Requests go through the guarded fetch: `https://` only, no redirects, loopback and private
      addresses only with `intranet`, metadata addresses never.
    - The operator's credentials are secret references. They go to the presign address only.
    - The address to upload to must be on `presign.allowOrigins`. The presign service cannot ask for
      credential or connection headers.
    - A link is shown only when it is `https://`, on `linkOrigins`, and without user name or control
      characters.
    - A report over a closed source goes to the store only where the operator declares its links
      bound: `once`, or `signIn` for a caller with a subject. A store whose links anyone can open
      never gets one.
    - The binding is the operator's declaration. A `signIn` link is only as strong as the store's own
      access control, which pivotkit does not verify. The presign service gets the person's HMAC
      binding, never the subject.
    - Presigned addresses, links, store tokens and answer bodies are never logged or shown. A
      failure is `UPLOAD_FAILED` with a fixed text and the request id.
- **Templates and recipients**: a print template comes from the operator, never from the model.
  A schedule is a draft a person approves in the host. Recipients are names, never addresses.
- **Named views**: a [named view](reference/named-views.md#views) is the operator's file, read on every
  request. Its title and description reach the model. Read a view file a person saved in the
  browser before you drop it into the folder.
- **Connections**: at most 256 at once, 16 of them kept for loopback clients, and 32 per address
  where clients reach the port directly. A client has 5 seconds for its headers, and one
  that stops reading its answer loses the connection after 60 seconds, or `http.answerIdleMs` ([the bounds](reference/mcp-http.md#http), [limits](reference/rest-settings.md#limits)).
  Behind a proxy, the proxy must guard the connections, and only the proxy may reach the port.
- **Resources**: worker threads compute the reports under a memory and a time limit, and a run over
  it is stopped. At most a few run at once. pivotkit-core's [limits](concepts/limits.md) apply, with
  a default of 50 MiB per file.
- **HTTP**:
    - The server listens on 127.0.0.1 by default. It refuses another address without
      authentication, unless told the network is trusted.
    - It checks the `Host` header against an allow-list, against DNS rebinding.
    - It refuses browser origins it does not know, as the MCP transport spec requires.
    - Bodies are capped at 2 MiB.
- **Authentication** is a static token or OAuth 2.1, or off (`auth` `none`):
    - A static token. The server compares it in constant time and never logs it.
      [`pivotkit-server token new`](reference/tokens.md#credentials) makes one: 32 random bytes in a
      file only its owner can read.
    - OAuth 2.1 as the [MCP authorization spec](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
      describes. The server checks JWT access tokens for signature, issuer, audience (the server
      itself), expiry and algorithm, and never passes them on. Scopes apply per tool and per source.
      With [more than one issuer](reference/sign-in.md#issuers), a token is checked with the keys,
      audience and scopes of the issuer its `iss` names only, and every listed issuer is trusted
      for scopes, groups and claims as `auth.issuer` is.

    The server requests the issuer's metadata, its keys and the download sign-in's token endpoint
    under the rules of every other outbound request: no redirects, sizes capped, link-local and
    metadata addresses never, loopback and private addresses only with `auth.intranet`. So a hostile
    metadata document cannot point the server at an internal address.

    The quick-start page at `/` is not behind authentication. It shows no source ids unless the
    operator turns that on (`http.page.sources`). Without sign-in (`auth` `none`), it lists them by
    default.

- **The log** ([log lines](reference/operations.md#lines)) names tools, source ids and the client.
    - A request's or a call's line never names a view, a value, a token or a file path.
    - It names a person's id only when the operator sets `audit.subject`: an HMAC with `audit.key`,
      or the claim's text. It never names a person's groups.
- **Groups to profiles** (`auth.groupProfiles`):
    - A token whose group list is cut, missing or replaced by an overage marker never gets a group's
      or a scope's profile.
    - A person who is in none of the groups and whom no client or scope profile names is refused
      (403), unless `auth.defaultProfile` gives them a narrow profile. They never get the sources'
      own policy.
    - A provider that cuts a list without a marker cannot be detected.

## The REST service { #rest }

[pivotkit-server](reference/rest.md) serves the same operations to programs, on the same core as the
MCP server. The exposure policy, the workers and their limits, the output directory, the Host check
and the sign-in above hold for it too. What differs:

- **A caller gets what its policy allows.** A program is not a model, but the
  [levels](reference/mcp.md#policy) hold, and what they cannot keep from a caller is the same.

    A **profile** can give one caller more: values, downloads. The configuration binds it, the
    caller never chooses it, and a field the source hides stays hidden in every profile
    ([profiles](reference/rest-settings.md#profiles)).

- **Downloads** (`POST /api/v1/views/render/file`) need a policy with `results: true`, whatever
  fields the view uses. The file comes as an attachment with a sandboxing
  [Content-Security-Policy](security.md#server-pages), so an HTML or SVG report runs nothing when a browser
  opens it ([downloads](reference/rest.md#downloads)).
- **Data in the request** ([details](reference/rest.md#data)) is off unless a profile has
  `data: true`.
    - No exposure policy applies to it, and it is never cached.
    - Only such a caller may send a body over the 2 MiB everyone else keeps, up to
      `rest.data.maxBytes`, and only once its token is checked.
    - The server reads at most two such bodies at once, over all callers.
- **What runs in the main thread.** These run in the server's main thread, outside `compute.timeMs`
  and `compute.memoryMb`:
    - reading a body
    - the check of its nesting. It is counted on the bytes, so a body of millions of brackets is
      refused at 64 levels before it is parsed.
    - `JSON.parse` of a JSON body, and the check of its table

    Only the report itself and the parsing of a file sent as multipart run in a worker. Measured on a
    laptop, for the whole request: a 7 MiB JSON table took about 0.4 s, and 46 MiB about 1.7 s. While
    the body is parsed, memory holds it a few times over. A token with `data: true` is trusted with
    that much of the server's time and memory. Give it to programs you run. Keep
    `rest.data.maxBytes` as small as they need, and keep the rate limits.

- **Rows of a source** ([rows route](reference/records.md#records)) are off until a profile names a
  source in `records`.
    - Only a person gets rows ([who](reference/records.md#records-who)), and only fields at `show`
      leave. A hidden field answers as one that does not exist
      ([which fields](reference/records.md#records-fields)).
    - A view's filters are no permission: every row leaves. The policy decides in the main thread,
      never in the worker that writes the rows.
    - The rows land in the page, and with a host backend in the host application too. From there,
      the browser is not access control ([pivotkit is not access control](security.md#pivotkit-is-not-access-control)).
    - Each answer is bounded before its first byte ([limits](reference/records.md#records-limits)),
      and no proxy or browser keeps it ([headers](reference/rest.md#headers)).
- **No files by path**: `file:` sources are refused, whatever the MCP server's `files.allowDirs` says.
  Inline results are off unless the operator turns them on, since a program can enumerate through
  them.
- **Sign-in**: the service reads only the `Authorization` header. It reads no cookie, no Basic, no
  token in the address and no second header. So a page on another site cannot call the service with
  a browser's credentials. With OAuth, the REST service is a resource of its own. A token for the MCP
  endpoint does not reach it, and the other way round.
- **CORS** is off. A browser request is refused unless its origin is listed exactly
  (`rest.cors.origins`, never `*`).
- **Limits** slow down scripts: requests per minute and at once per caller, refused tokens per
  address ([limits](reference/rest-settings.md#limits)). The REST service and the MCP endpoint each count on
  their own, in one process's memory, so each instance behind a load balancer counts on its own. The limit on refused tokens does not slow down
  guessing: beyond it, a wrong token gets 429 instead of 401, but a right token still works. What
  stops guessing is a token nobody can guess. Make every token with `pivotkit-server token new`: 32
  random bytes. The server refuses a static token with fewer than 32 characters or 8 different
  characters, or one that repeats one piece.

- **Signed tokens** ([signed tokens](reference/tokens.md#signed-tokens)) are JWTs signed with the
  server's Ed25519 keys. The server checks:
    - the signature, with `EdDSA` only, and the type `pivotkit+jwt`
    - the expiry and the lifetime, with `auth.clockTolerance` for the clocks
    - the deny list, on every request

    A token it cannot check is refused: an unknown key, a scope or profile of the wrong form, or a
    deny list it cannot read. The keys have mode 0600 and are never printed. A key file behind a
    symbolic link, or one the group or others may read, is not used. A static token is
    always compared first, so a static token that looks like a JWT keeps working.

- **Tokens from another system** ([external issuers](reference/tokens.md#external-issuers)): the
  server checks them like signed tokens, with that issuer's public keys, name and type only. The
  server holds no key that could make them.
    - The issuer is a sign-in provider, not an operator. Its tokens get only the entry's scopes, and
      always a profile the operator chose, never the sources' own policy.
    - A leaked token works until it expires, at most `maxMinutes`: there is no deny list. Every
      server that trusts the key accepts it. A stolen private key of the issuer makes tokens for any
      person, within those scopes and profiles. Keep `maxMinutes` low
      ([0014](decisions/0014-external-token-issuers.md)).

- **Errors** are problem documents with a stable code. A message names no file content, and a 5xx
  carries a fixed text. A source the caller may not use answers as a missing one.

### The container image { #container }

The [image](reference/container.md) runs as the user 10001 on a distroless Node 24 base, with no shell
and no package manager. The base is pinned by digest. The packages come from the repository's lock file,
without install scripts. The docs build pins its site generator but not its Python dependencies ([#1514](https://github.com/eizedev/pivotkit/issues/1514)); only the built site reaches the image.

Run it like this:

- with a read-only root file system, no capabilities and `no-new-privileges`
- with data mounted read-only
- with tokens as secret files. Environment variables show in `docker inspect`.

It listens on every address of the container, and the API needs sign-in: on such an address the
server does not start without auth, unless you set `auth.allowUnauthenticated`.
[A few pages](reference/container.md#run) answer without sign-in, among them the documentation under
`/docs/`, on the origin of the API and the other pages, where the server serves it ([`docs.serve`](reference/container.md#docs)).

Without a token of yours, it makes the token `admin` at its first start, in its state volume
([made at the first start](reference/tokens.md#first-start)). It does so only where the configuration
leaves auth to it. A written `auth.mode` `"token"` that resolves no token is refused, so a misspelt
variable never becomes a token with every scope. The token `admin` holds every scope. Keep it like a
password. When it leaves the machine, send it over HTTPS only.

Without a configuration, the image serves only its example data. A mounted `/data` is not readable by
path until a configuration says so (`files.allowDirs`), since every token could then read every file
below it.

Each release's image is signed with cosign (keyless) and has provenance and SBOM attestations.
[Check them](reference/container.md#verify) before you run it.

## HTTP sources and outbound requests { #http-sources }

The REST service and the MCP server make requests to other servers only where the operator's
configuration names the address. [Network requests](security.md#network) lists them.
[OAuth](reference/mcp-http.md#oauth) has the issuer's rules.

Every request to a source, the issuer, an upload store or an OpenAPI document by URL goes through
the same guarded request, `guardedFetch` in pivotkit-server. So a caller or a model cannot point the
server at an address:

- `https://` only, with no user name or password in the address. Plain `http://` goes only to a
  loopback address, for a test issuer the operator allows (`auth.allowInsecureIssuer`).
- No redirect is followed. A 3xx answer fails the request.
- The address is checked on the connection's own name lookup, not on a separate DNS question
  beforehand. So a name that answers differently the second time cannot pass. The socket's address
  is checked once more after it connects.
- Link-local and cloud metadata addresses are refused always. These include 169.254.0.0/16,
  `fd00:ec2::254`, `100.100.100.200` and others, also inside an IPv6 address that carries an IPv4
  one.
- Loopback and private addresses are refused unless the operator marks that target as internal:
  `intranet` on an HTTP source's backend, its token endpoint or the upload store, and
  `auth.intranet` for the issuer.
- An IP address written in a source's address needs `httpSources.allowIpLiterals`. A backend's token
  endpoint follows the same switch ([backend sign-in](reference/http-auth.md#http-auth)). An upload
  store's address is refused as an IP address always. The issuer follows its own rules
  ([OAuth](reference/mcp-http.md#oauth)).
- The operator types the OpenAPI document's address on the command line. That address may be
  private.
- Each request has its own connection and uses no proxy of the environment, so no proxy connects
  past the address check.
- The body is counted while it arrives, after decompression. The whole request has a time limit.

An HTTP source in particular makes the server request an operator's backend. So the address is the
operator's, never a caller's:

- The address is written in the configuration. A caller passes only values for its declared
  parameters. The server checks them against their type, pattern or list before it sends anything.
- A value is percent-encoded into its own path segment or query value. It cannot change the host,
  add a path segment or add another query parameter. A string without a pattern takes letters,
  digits and `. _ ~ -` only. No value holds `..`.
- Requests follow the [outbound request rules above](#http-sources). `check-config` lists each
  backend marked `intranet`.
- Further pages must be on the same host and path. The bytes of all pages, the pages, the rows and
  the time are bounded.
- A backend's body, and the words of a failed request, never reach a caller or the log. For a source
  with parameters, the backend's 401, 403 and 404 give one answer, so a caller cannot probe which
  other customers exist.
- A backend's sign-in ([backend sign-in](reference/http-auth.md#http-auth)) is a header from a secret
  reference, OAuth client credentials or a token exchange.
    - A secret is never written in the configuration, logged, or printed by `check-config` and
      `check-source`.
    - A person's own access token goes only to the token endpoint of the issuer that signed them
      in, as the token exchange's `subject_token`. It never goes to a backend: there is no token
      passthrough.
    - An exchanged token is kept per person, client and scopes. It is never kept longer than the
      person's own token and `maxAgeSeconds`.
    - The token endpoint's `error_description` is dropped.
    - Configure the provider so that only pivotkit's client may exchange, only tokens for pivotkit's
      resource, and only to the named audience.
- A parameter can be bound to a claim of the verified token. That gives a backend without per-person
  rights each person's own rows. The parameter needs a pattern or a list. It takes only a verified
  email. A caller never sets it, and the server never says it back.
- The policy of an HTTP source must hide fields by default, so a field the backend adds later is not
  shown without anyone deciding. Its data is kept per caller and values, never shared between
  callers.
