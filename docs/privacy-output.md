---
title: Privacy of logs and reports
description: What appears in checks and logs, who can download a report and how long reports and drafts stay on the server.
---

# Privacy of logs and reports

When you operate the server, decide who sees its output and how long you keep it.
For an overview of the data the server processes, see [Privacy for operators](privacy.md#overview).

## check-config and check-source { #check-output }

`check-config` and `check-source` print no value and no secret. They do print:

- field names. Field names can be data, such as a column per person or per customer.
- with `check-source`, the keys of a backend's answer where it finds no rows.
- with `check-config`, the full path of each file a secret is read from, and the addresses of your
  issuer and backends.

Treat their output as you treat the data. Do not paste it into public issues or chats without reading
it.

`pivotkit-server check-config` (and `pivotkit-mcp --check-config --http`) asks the OAuth issuer for
its public metadata once, with nothing of yours in the request. It does so to warn when it cannot
reach the issuer. A library host's `checkConfig()` asks nothing.

## Logs { #logs }

pivotkit writes one line per event to stderr and keeps no log file. Your container runtime or
journal decides retention and access.

A line holds:

- the operation
- the source
- the client: a token's name or an OAuth client id
- a random request id. It names nothing. It lets you find the line a person quotes from an error.
- a trace id
- `upstreamRequestId`: the `X-Request-Id` the request came with, up to 128 characters. The caller
  or a proxy chooses it. A proxy may put a user id or a session id there. It is on every line of the
  request, and no setting leaves it out, `log.address: "off"` neither. To keep it out, have the
  proxy strip or rewrite the header.
- the status and the time

At the default level a line never holds a view, a value or a token.

A request's lines hold the client's IP address. This is on by default (`log.address`):

- `address` is the client as best known. With `http.trustProxy` it is the address the proxy names,
  else the address the connection came from.
- `peerAddress` is the connection's own address where that differs: the proxy.

An IP address can identify a person, so it is personal data. It is there to tell an attack or a
misbehaving script from a person, and to find a request a person reports. Keep the log no longer
than that needs. To leave addresses out, set `"log": { "address": "off" }`, the flag
`--log-address off` or `PIVOTKIT_LOG_ADDRESS=off`. Do that when the proxy's own log covers it.

Other lines:

- A refused request's line holds the `Host` and `Origin` it was sent with, at most 100 characters
  each. A caller chooses them.
- The `started` line names the configured source ids and the static tokens' names (never a value),
  at most 64 characters each.
- The warning of an HTTP source whose backend answered with an error status holds the source's
  address template (`template`). With it, the line holds the backend's host name, never a
  parameter's value.

The log names a source by its configured id, `inline:` or `file:`. It writes anything else a caller
typed as `unknown`. The client of a static token is the token's name. Name tokens after systems or
roles, not after people, or the log names a person without `audit.subject`.

`--log debug` is for setting a server up. Its lines can hold more, among them an error's own
message, which may quote a value or a request's body. Do not leave it on.

A line names the person only with `audit.subject` ([logging](reference/operations.md#audit-subject)):

- `hash` writes a keyed hash of issuer and subject. It is still personal data for as long as you keep
  `audit.key`, since you can match it to a person again. A rotated key changes every person's value.
  It takes effect at a restart.
- `plain` writes the subject as the token carries it, often an e-mail address or an employee id.

Turn it on only for a purpose you can name, such as who used which source when. Tell the people
concerned, and keep that log no longer than the purpose needs.

## Reports and retention { #retention }

Reports and drafts stay in the output directory until one of these deletes them:

- **Age.** `output.maxAgeDays` is 30 by default. The server deletes reports older than 30 days at
  start and every hour. It also deletes the temporary files of writes the server was killed in, once
  they are an hour old. It never deletes a schedule draft that still waits for approval.
    - `output.maxAgeDays: 0` keeps them with no age limit. `check-config` warns under `Retention:`
      when you set 0 while closed sources or data sent in requests are on.
    - The default does not apply where the output directory holds the configuration or a source,
      template or token file. Nothing is deleted by age there. Give the output directory to
      pivotkit alone.
- **Count and size.** The limits are `output.maxFiles` files (1000 by default) or `output.maxMb`
  MiB (1024 by default) of pivotkit's. When the directory holds that much, a new report
  deletes the oldest reports, whoever asked for them. This rule does not delete drafts. Drafts may
  take at most half of `output.maxFiles` and half of `output.maxMb` (500 files and 512 MiB by
  default). The server refuses a new draft over that until a person approves or removes drafts.
  Renders keep working, unless drafts written under larger limits fill the directory alone.
- **You**, on a schedule of your own.

A schedule draft waits for approval while its file's `status` is `"draft"`, as `draft_schedule`
writes it. A draft the server cannot read or parse, one over 1 MiB, or one without a `status` that is
a string counts as waiting too. By default no rule of the server deletes a waiting draft. A host that
approves or rejects a draft should change its `status`, or delete or move the file. A draft whose
`status` changed goes by age like a report. Drafts carry a view and recipients by name.
Remove the drafts nobody approved, on a schedule of your own. Or set `output.draftMaxAgeDays`: the
server then deletes waiting drafts older than that many days.

A link that expires does not remove its file. You cannot search reports per person. To remove a
person's reports, you delete files.

Who can read the output directory:

- The directory the server creates is mode 0700: only the server's user can read it. With
  `output.baseUrl` it is 0755 (less the umask), so your web server can read it. A directory that
  exists keeps its mode.
- Reports are mode 0600, only for the server's user; with `output.baseUrl` 0644 (less the umask), so
  your web server can read them. Reports written before keep their mode.
- The markers of used one-time links in `.pivotkit-downloads/` hold a link's random nonce and its
  expiry, no personal data.

A web server that serves the directory (`output.baseUrl`) makes every file reachable by its name for
as long as the file is there, with no expiry and no sign-in. pivotkit gives such an address only to
reports over open sources, but the web server serves whatever is in the directory. The server's own
[download links](reference/delivery.md) expire (60 minutes by default).

Reports over closed sources, and over data that belongs to one person, never get an
`output.baseUrl` address. They get a link bound to the person who asked, a one-time link where you
chose `bind: "once"`, or no link ([which report gets which link](reference/delivery.md)).

pivotkit cannot see whether a code source answers differently per caller. If yours does, set
`perPerson: true`. Otherwise reports over it get plain links and, with `output.baseUrl`, a permanent
address.

A link is in the browser's history and a proxy's log until it expires. Two sign-in links of one
person cannot be tied to each other: each holds the person only as a digest with its own random
part.
