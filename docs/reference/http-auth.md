---
title: Backend sign-in for HTTP sources
description: How to set up a header, client credentials or token exchange for an HTTP source, bind parameters to claims and check what the identity provider must allow.
---

# Backend sign-in for HTTP sources { #http-auth }

You configure a backend's sign-in in a source's [`http.auth`](sources.md#http-options), or in a backend's `auth` for all its
sources. A source's own sign-in wins. It is exactly one of three kinds.

A secret is always a reference: `{ "env": "NAME" }` or `{ "file": "path" }`, relative to the
configuration file. pivotkit reads it when it uses it, so a rotated file or variable works without a
restart.

=== "Header"

    A static header, such as an API key:

    ```json
    { "header": { "name": "authorization", "prefix": "Bearer ", "value": { "env": "PLATFORM_TOKEN" } } }
    ```

=== "Client credentials"

    An OAuth access token for pivotkit itself (RFC 6749, client credentials), with a client secret
    sent as HTTP Basic credentials (`client_secret_basic`):

    ```json
    { "clientCredentials": {
        "tokenUrl": "https://auth.example.com/application/o/token/",
        "clientId": "pivotkit-backend",
        "clientSecret": { "file": "secrets/backend-secret" },
        "scope": "platform:read" } }
    ```

    or with a JWT as the client's proof (RFC 7523 `client_assertion`), such as a projected Kubernetes
    service account token, read again for every token request:

    ```json
    { "clientCredentials": {
        "tokenUrl": "https://auth.example.com/application/o/token/",
        "clientId": "pivotkit-backend",
        "assertion": { "file": "/var/run/secrets/tokens/pivotkit" } } }
    ```

=== "Token exchange"

    An access token for the signed-in person (RFC 8693 token exchange), so the backend applies that
    person's rights:

    ```json
    { "tokenExchange": {
        "audience": "platform-api",
        "scope": "platform:read",
        "clientId": "pivotkit-backend",
        "clientSecret": { "file": "secrets/backend-secret" },
        "maxAgeSeconds": 300 } }
    ```

    For Microsoft Entra ID, why it does not work and what to use instead are in
    [what works with pivotkit](../compatibility.md#backend-sign-in).

| Key | Default | Meaning |
| --- | --- | --- |
| `header.name` | `authorization` | The header's name; not one the connection sets (`host`, `content-length`, ...), and not also a static header |
| `header.prefix` | none | Text before the secret, such as `Bearer `. For Basic sign-in, `Basic ` with a secret that holds the base64 of `user:password` |
| `header.value` | - | The secret reference |
| `clientCredentials.tokenUrl` | - | The token endpoint, `https://` |
| `clientCredentials.clientId` | - | pivotkit's client at the token endpoint |
| `clientCredentials.clientSecret` or `.assertion` | - | One of the two, as a secret reference |
| `clientCredentials.scope`, `.audience`, `.resource` | none | Sent with the token request |
| `tokenExchange.issuer` | the server's only issuer | The issuer whose people this exchange serves, one of [`auth.issuers`](sign-in.md#issuers); required when there are several. A person of another issuer does not see the source (`SOURCE_NOT_FOUND`), and their token never goes to this token endpoint |
| `tokenExchange.tokenUrl` | the `token_endpoint` of that issuer's metadata | An `https://` address; the metadata's endpoint must be on the issuer's own origin. The metadata is read under the server's issuer rules: an issuer on a private address needs `auth.intranet: true` ([OAuth 2.1](mcp-http.md#oauth)) |
| `tokenExchange.clientId`, `.clientSecret` | - | pivotkit's confidential client (`client_secret_basic`) |
| `tokenExchange.audience` or `.resource` | - | The backend the exchanged token is for; at least one |
| `tokenExchange.scope` | none | The scopes asked for; ask for the narrowest |
| `tokenExchange.maxAgeSeconds` | 300 | The longest an exchanged token is reused, 1 to 86400 |
| `.intranet` (both OAuth kinds) | `false` | The token endpoint may be on a loopback or private address |

A token exchange needs `auth.mode: "oauth"` (see [sign-in](mcp-http.md#oauth)). With `auth.mode`
`token` or `none`, the server does not start with one.

A token exchange works only for a signed-in person: a caller whose token has a subject
(`auth.subjectClaim`). Two kinds of caller do not see the source: a caller whose token has no
subject, and a stdio session, which has no sign-in. For them the source is not listed and answers
`SOURCE_NOT_FOUND`. The log has an info line naming the source for the operator.

A header and client credentials work for every caller, also over stdio.

**The person's token goes to the token endpoint only.** pivotkit sends the caller's own access token
as `subject_token` to the token endpoint, and never to a backend or to an address taken from an
answer, as the MCP specification requires ("MCP servers MUST NOT accept or transit any other
tokens", Authorization, Token Handling; Security Best Practices, Token Passthrough).

## Tokens kept { #http-auth-cache }

- Client credentials: one token per sign-in setting, shared by every caller. pivotkit keeps it
  until 30 s before it expires (`expires_in`).
- Token exchange: one token per person, client and scopes. A token got through a broad client never
  serves a restricted one. pivotkit keeps it until the first of these:
    - 30 s before it expires
    - the person's own token expires
    - `maxAgeSeconds`
- pivotkit sends one token request per key at a time. Everyone who waits for it shares it.
- A failed token request is kept for 5 s ([when the sign-in fails](#http-auth-errors)).
- A process keeps at most 1000 tokens, and the oldest goes out first. Tokens stay in memory only.
- When a backend answers 401, pivotkit drops the token it sent and asks once more with a new one.
- The token endpoint's answer must hold an `access_token` of `token_type` Bearer. For a token
  exchange, `N_A` with an access token as `issued_token_type` works too.
- An `expires_in` that is missing or outside 1 to 86400 counts as 60 s.
- When the token is a JWT, pivotkit compares its `aud` with the requested `audience` and logs a
  difference as a warning.

## When the sign-in fails { #http-auth-errors }

| What happened | Caller gets | `retryable` |
| --- | --- | --- |
| The token endpoint refused (4xx), e.g. `invalid_client`, `invalid_grant` | `SOURCE_UNAVAILABLE` "the source's backend refused this server's access; ..." | false |
| A secret is missing, the token endpoint cannot be reached by its address rules, its answer holds no bearer token | `SOURCE_UNAVAILABLE` "the source is not set up correctly; ..." | false |
| The token endpoint failed (5xx, 429), its own time limit (10 s), a network error | `SOURCE_UNAVAILABLE` "the source is not available right now; ..." | false |
| The source's `timeMs` ended while pivotkit still waited for a token | `SOURCE_UNAVAILABLE` "the source is not available right now; ...", or the same caller's last good data with `stale` | true |

Last good data never stands in after a refused or failed token request. Such a request drops what
was kept. When the source's `timeMs` ends first, the source's time limit answers as for any slow
load.

pivotkit keeps a failed token request for 5 s. Calls in that time get the same answer without a new
request. The log has an info line "token request failed (cached)" with each call's request id.

A secret that cannot be read is a warning in the log when the server starts. pivotkit logs a warning
about the sign-in's settings at most once a minute, not on every call.

A backend that answers 401 to a source with parameters gives the caller `DATA_NOT_AVAILABLE`
("nothing you may see for ..."). That is the same answer as for a value the backend does not know.
So a wrong secret looks like an empty answer to the caller: look at the log's warning first. With a
header sign-in, the warning names the secret behind it.

The log names only the token endpoint's status and its RFC 6749 `error` code, and drops
`error_description`. It names a missing secret by its reference. It never names a secret or a token.

## Parameters bound to a claim { #http-claims }

A backend without rights per person can still serve each person their own rows. pivotkit fills a
parameter with `claim` from that claim of the caller's verified token, never from the caller. This
works for HTTP and code sources and needs `auth.mode: "oauth"`.

```json
"params": {
  "customer": { "type": "string", "required": true, "claim": "customer", "pattern": "^[a-z0-9-]{1,40}$" }
}
```

- A text parameter bound to a claim needs a `pattern` or an `enum`. pivotkit checks the claim's
  value as it checks a caller's value: texts, numbers and booleans only. It refuses a value with
  `/`, `\`, `..`, `%`, `?`, a line break or one outside the pattern (`NOT_ALLOWED`) before it sends
  anything.
- `claim: "email"` takes the email only when the token's `email_verified` is `true`.
- `list_sources` does not offer the parameter, and a live report never names it. `check-config`
  warns about a `title` on it: remove the title.
- A caller that sends it gets `INVALID_INPUT` ("params.customer
  is set by the server from your sign-in; leave it out").
- A token without the claim gets `NOT_ALLOWED` ("your sign-in has no customer claim, which the source vms needs; ask the
  operator").
- pivotkit never says the claim's value back. A backend's 401, 403 or 404 names the caller's own
  values only.
- pivotkit reads only the claims a parameter names from a token. A code source sees them in
  `caller.claims` too. Claims are never logged.

A source with a token exchange or a claim is listed only for a signed-in person, one with a subject.
`draft_schedule` answers `NOT_SCHEDULABLE` for it (`schedulable: false` in `list_sources`), because a
schedule runs later without a person signed in.

## What the provider must allow { #http-auth-provider }

A token exchange makes pivotkit a deputy that asks for tokens on a person's behalf. Configure the
provider so it can do no more than this source needs:

- Only pivotkit's client may exchange tokens, and it is a confidential client.
- Only tokens whose audience is pivotkit's own resource can be exchanged.
- Tokens are exchanged only for the named audience (the backend), with the narrowest scopes.

The settings below were checked against the providers' documentation in November 2026. These
settings change, so check the current documentation of your provider's version.

=== "Authentik: client credentials with a service account token"

    Authentik's OAuth2 provider takes a JWT as `client_assertion` in a client credentials request.
    The JWT must be signed by a source listed under **Federated OIDC Sources** of the provider. That
    is an OAuth source configured with the Kubernetes API server's OpenID configuration URL or its
    JWKS. Authentik then issues a token for a service account named after the provider and the JWT's
    `sub` (Authentik documentation, "Client credentials").

    ```json
    "httpSources": {
      "backends": {
        "platform": {
          "url": "https://platform.example.com/api",
          "auth": { "clientCredentials": {
            "tokenUrl": "https://auth.example.com/application/o/token/",
            "clientId": "pivotkit-backend",
            "assertion": { "file": "/var/run/secrets/tokens/pivotkit" } } }
        }
      }
    }
    ```

    The token file is the pod's service account token, for example a projected
    `serviceAccountToken` volume. Group and others can usually read such files: Kubernetes' default
    mode for a projected volume is 0644, so expect `check-config`'s warning about a secret file
    other users can read. The pod has no other users.

    With the provider's client secret instead, Authentik issues the token for a service account it
    makes itself, `ak-<provider name>-client_credentials`. The scopes the backend needs come from
    scope mappings on the provider. Ask for them in `scope` (Authentik documentation, "Client
    credentials"). Authentik's page shows the secret sent in the form body. pivotkit sends it as
    HTTP Basic credentials (`client_secret_basic`), so check that your Authentik version takes
    those.

    ```json
    "auth": { "clientCredentials": {
      "tokenUrl": "https://auth.example.com/application/o/token/",
      "clientId": "pivotkit-backend",
      "clientSecret": { "file": "secrets/backend-secret" },
      "scope": "platform:read" } }
    ```

=== "Authentik: token exchange"

    Authentik's page marks delegation (on-behalf-of) as available from version 2026.8 on. Check that
    your version offers the plain token exchange too. The steps follow Authentik's documentation,
    "[Token exchange](https://docs.goauthentik.io/add-secure-apps/providers/oauth2/token_exchange/)":

    - pivotkit exchanges as a confidential client, with `clientSecret`. The provider of the
      [Authentik sign-in](sign-in.md#authentik) is public. So create a second,
      confidential provider for the exchange, such as `pivotkit-backend`, and bind it to an
      application.
    - Under **Grant Types** of `pivotkit-backend`, select **Token exchange**.
    - Federate the providers on both sides, under **Federated OAuth2/OpenID Providers**:
        - `pivotkit-backend` lists only the sign-in provider, which issued the person's token.
          Authentik's page names no check of the person's token's audience.
        - The backend's provider lists `pivotkit-backend`. It must be bound to an application too.
    - The `audience` is the client ID of the backend's provider. Authentik then issues the token with
      that provider's issuer, signing key and scope mappings. The person must pass the policy
      bindings of the backend's application.
    - Leave out `resource`. Authentik rejects a request with `resource` with `invalid_target`.
    - Set `scope`. Without it, the issued token has no scopes. `check-config` warns about that.
    - Without `tokenUrl`, pivotkit takes the token endpoint from the metadata of the exchange's issuer.
      Authentik's token endpoint is a global path, `/application/o/token/`
      ([OAuth2 provider](https://docs.goauthentik.io/add-secure-apps/providers/oauth2/)).

    ```json
    "auth": { "tokenExchange": {
      "audience": "<the backend provider's client id>",
      "scope": "platform:read",
      "clientId": "pivotkit-backend",
      "clientSecret": { "file": "secrets/pivotkit-backend-secret" } } }
    ```

    Not verified: Authentik's page shows the client secret sent in the form body. pivotkit sends it
    as HTTP Basic credentials (`client_secret_basic`). `check-source` shows whether the token
    endpoint takes pivotkit's client.

=== "Keycloak: token exchange"

    Keycloak's standard token exchange works like this (Keycloak documentation, "Configuring and
    using token exchange"):

    - Switch on **Standard token exchange** on pivotkit's client. The client must be confidential
      and in the same realm as the backend's client.
    - The person's token must hold pivotkit's resource, which pivotkit checks (`auth.resource`).
      The audience mapper of the [Keycloak sign-in](mcp-http.md#oauth) puts it there.
    - The person's token must also hold pivotkit's client id, because Keycloak exchanges a token
      only for a client in its `aud`. A second audience mapper adds it.
    - The `audience` is the backend's client id. Keycloak does not take the `resource` parameter.
    - Without `tokenUrl`, pivotkit takes the token endpoint from the metadata of the exchange's
      issuer (the realm).

    ```json
    "auth": { "tokenExchange": {
      "audience": "platform-api",
      "scope": "platform:read",
      "clientId": "pivotkit",
      "clientSecret": { "file": "secrets/pivotkit-client-secret" } } }
    ```
