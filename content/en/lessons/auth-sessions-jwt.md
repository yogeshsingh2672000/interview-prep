---
title: Sessions, Cookies and JWT
summary: Explain how a server remembers who you are (sessions vs tokens, cookies, JWT anatomy and validation, refresh-token rotation, where to store tokens) and defend every choice under follow-up questions.
week: 4
order: 1
minutes: 30
tags: [auth, security, jwt, cookies, sessions]
---

## First, fix the mistake: JWT is a format, not a protocol

In a real interview you were asked *"Which auth protocol did you use?"* and answered "JWT", then "I don't know". The interviewer heard a category error. It is like being asked "Which courier did you use?" and answering "a cardboard box".

Auth has **layers**, and each layer answers a different question:

| Layer | Question it answers | Examples |
|---|---|---|
| **Protocol** | How do the parties (user, app, identity provider, API) exchange credentials and tokens, step by step? | OAuth 2.0, OpenID Connect, SAML 2.0 |
| **Token format** | What does the credential look like on the wire? | JWT, opaque random string, SAML assertion (XML) |
| **Transport** | How does the credential travel with each request? | `Cookie` header, `Authorization: Bearer ...` header |
| **State strategy** | Who remembers that you are logged in? | Server-side session store, or self-contained signed token |

So a complete answer sounds like: *"The protocol was OpenID Connect on top of OAuth 2.0, via AWS Cognito. Cognito issues JWTs (ID, access) plus a refresh token. The frontend sent the access token as a Bearer header, and the API validated it statelessly against Cognito's public keys."* Every layer is named. The protocol half of that sentence is the next lesson, [OAuth 2.0 and OpenID Connect](lesson:auth-oauth-oidc). This lesson covers everything below the protocol: sessions, cookies, JWTs, refresh tokens and storage.

:::warning[The trap]
"We used JWT" answers the token-format question, not the protocol question. JWT says nothing about *how* the user proved who they are, who issued the token, or how it gets refreshed. Interviewers use this exact question to tell apart people who wired up an SDK from people who understand the flow.
:::

## Authentication vs authorization

- **Authentication (authN)**: *who are you?* Proving identity with a password, Google account, passkey or OTP.
- **Authorization (authZ)**: *what are you allowed to do?* Checking permissions after identity is known.

On your interview platform: a candidate logging in is authentication. A candidate being allowed to join **only their own** interview room, and a recruiter seeing reports **only for their own company**, is authorization.

HTTP status codes mirror this, with an unfortunate name:

| Code | Name | Real meaning |
|---|---|---|
| 401 | Unauthorized | Actually **unauthenticated**: no valid credential. "Log in." |
| 403 | Forbidden | Authenticated, but **not permitted**. "You can't do that." |

:::tip
Most real breaches are authorization bugs, not authentication bugs: a logged-in user changes `/interviews/123` to `/interviews/124` and sees someone else's data. Always check ownership on the server, per object. More in [Web security](lesson:web-security).
:::

## The core problem: HTTP is stateless

Each HTTP request arrives with no memory of the previous one. After you log in once, every later request must carry *some proof* that you are the same person. There are two families of solutions:

1. **Stateful sessions**: the server remembers you. The client carries only a random ID that points at the server's record.
2. **Stateless tokens**: the client carries a signed statement ("this is user 42, valid until 10:15"), and the server verifies the signature without looking anything up.

Neither is "modern" or "legacy". They are trade-offs, and good engineers mix them.

## Stateful sessions

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant R as Session store (Redis)
    B->>S: POST /login (email, password)
    S->>S: verify password hash
    S->>R: SET sess_8f3a = user 42, expires in 8h
    S-->>B: 200 OK + Set-Cookie sid=sess_8f3a (HttpOnly, Secure)
    B->>S: GET /me (Cookie sid=sess_8f3a)
    S->>R: GET sess_8f3a
    R-->>S: user 42
    S-->>B: 200 user 42 profile
```

The session ID is just a long random string: 128+ bits from a cryptographically secure generator, so nobody can guess it. All the meaning lives server-side. A minimal Express version:

```js
// npm i express cookie-parser   (run with: node server.mjs)
import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';

const app = express();
app.use(express.json());
app.use(cookieParser());

// Demo store. In production: Redis or a DB table, so every server instance sees it.
const sessions = new Map(); // sid -> { userId, expiresAt }
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

// Stub. Real code looks the user up and compares an argon2/bcrypt hash.
async function verifyPassword(email, password) {
  return email === 'demo@example.com' && password === 'demo' ? { id: 'u_42' } : null;
}

app.post('/login', async (req, res) => {
  const user = await verifyPassword(req.body.email, req.body.password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });

  // Always mint a NEW id at login (prevents session fixation).
  const sid = crypto.randomBytes(32).toString('base64url');
  sessions.set(sid, { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });

  res.cookie('sid', sid, {
    httpOnly: true,   // JS cannot read it, so XSS cannot steal it
    secure: true,     // HTTPS only (browsers treat localhost as secure)
    sameSite: 'lax',  // not sent on cross-site POSTs, which blocks most CSRF
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
  res.json({ ok: true });
});

function requireSession(req, res, next) {
  const s = sessions.get(req.cookies.sid);
  if (!s || s.expiresAt < Date.now()) return res.status(401).json({ error: 'not logged in' });
  req.userId = s.userId;
  next();
}

app.get('/me', requireSession, (req, res) => res.json({ userId: req.userId }));

app.post('/logout', (req, res) => {
  sessions.delete(req.cookies.sid); // instant, real revocation
  res.clearCookie('sid', { path: '/' });
  res.json({ ok: true });
});

app.listen(3000, () => console.log('listening on :3000'));
```

**Strengths:** logout and "kick this user out" are instant (delete the row). The cookie is tiny. You can store anything server-side without leaking it.
**Costs:** every request does a store lookup (a Redis `GET` is about a millisecond, which is fine). Every server instance must share the store. It is cookie-based, so it works naturally only for browsers on your own domain.

## Cookies in depth

A cookie is set by a response header and sent back automatically by the browser on matching requests:

```text
Set-Cookie: __Host-sid=sess_8f3a; Path=/; Max-Age=28800; HttpOnly; Secure; SameSite=Lax
```

| Attribute | What it does | Typical value for an auth cookie |
|---|---|---|
| `HttpOnly` | Hides the cookie from `document.cookie`, so JavaScript (including injected XSS) cannot read it | Always on |
| `Secure` | Sent only over HTTPS | Always on |
| `SameSite=Strict` | Never sent on any cross-site request, not even when the user clicks a link from another site to yours | Very sensitive apps (banking admin) |
| `SameSite=Lax` | Not sent on cross-site subrequests (form POSTs, fetches, images). It **is** sent on top-level GET navigations, such as clicking a link | Sensible default |
| `SameSite=None` | Sent on all requests, including cross-site. **Requires `Secure`** | Only for intentional cross-site use (embedded widgets, a third-party iframe) |
| `Domain` | If omitted, the cookie is **host-only** (exactly `app.example.com`). If set to `example.com`, it is also sent to every subdomain | Usually omit it |
| `Path` | Only sent for URLs under this path | `/` (or `/auth/refresh` for a refresh-token cookie) |
| `Expires` / `Max-Age` | Lifetime. With neither, it is a "session cookie" deleted when the browser session ends | Match your session TTL |
| `__Host-` prefix | The browser enforces `Secure`, `Path=/` and no `Domain`, so a subdomain cannot overwrite it | Use for session cookies |

**Same-site is not the same as same-origin.** An *origin* is scheme + host + port (`https://app.example.com:443`). A *site* is scheme + registrable domain (`https://example.com`). So `app.example.com` and `api.example.com` are **cross-origin but same-site**. SameSite cookies flow between them, while CORS still governs reading responses. This distinction comes up constantly in CSRF and CORS questions.

:::warning[Traps interviewers probe]
- `SameSite=Lax` still sends the cookie on a top-level **GET** from another site. So never change state on GET (`GET /delete-account` is a CSRF hole even with Lax).
- `SameSite=None` without `Secure` is rejected by modern browsers.
- Chrome treats cookies with no `SameSite` attribute as `Lax`, but don't rely on browser defaults. Set it explicitly.
- `HttpOnly` stops XSS from *reading* the cookie, but not from *using* it: injected script can still call your API from the victim's page while it is open.
:::

## Stateless tokens and JWT anatomy

A **JWT (JSON Web Token, RFC 7519)** is a compact, URL-safe string with three base64url-encoded parts joined by dots:

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1XzQyIiwiZXhwIjoxNzY3MjI1NjAwfQ.uOzwFaFQab-9igkJX7cw25AA3XYjHzwCEAJbAa_WWPY

part 1 (header)    eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9   ->  {"alg":"HS256","typ":"JWT"}
part 2 (payload)   eyJzdWIiOiJ1XzQyIiwiZXhwIjoxNzY3MjI1NjAwfQ   ->  {"sub":"u_42","exp":1767225600}
part 3 (signature) HMAC-SHA256 over "part1.part2" with the secret, base64url-encoded
```

A realistic token from an identity provider carries more. Decoded, its header and payload are plain JSON:

```json
{ "alg": "RS256", "typ": "JWT", "kid": "2024-key-1" }
```

```json
{
  "iss": "https://auth.example.com",
  "sub": "u_42",
  "aud": "interview-api",
  "iat": 1767224700,
  "nbf": 1767224700,
  "exp": 1767225600,
  "jti": "a3f1c9e0-6b1d-4c39-9b52-2f7c1d0e8a11",
  "scope": "interviews:read reports:read",
  "roles": ["recruiter"]
}
```

The **signature** is computed over `base64url(header) + "." + base64url(payload)` with the issuer's key. Change one character of the payload and verification fails.

The registered claims you must know:

| Claim | Meaning | Who checks it |
|---|---|---|
| `iss` | Issuer: who minted the token | Verifier: must exactly equal the issuer you trust |
| `sub` | Subject: the user (or client) the token is about. Stable unique ID | Your app uses it as the user key |
| `aud` | Audience: who the token is **for** | Verifier: must include *you*. Stops a token minted for another API being replayed against yours |
| `exp` | Expiry (Unix seconds) | Verifier: reject if now > exp (allow ~30 s clock skew) |
| `nbf` | Not before | Verifier: reject if now < nbf |
| `iat` | Issued at | Useful for "tokens issued before password change are invalid" |
| `jti` | Unique token ID | Lets you denylist one specific token, or detect replay |

::video{id="7Q17ubqLfaM" title="What Is JWT and Why Should You Use JWT — Web Dev Simplified"}

:::warning[JWT is not encryption]
Base64url is an *encoding*: anyone can decode the payload (paste a token into any JWT debugger). A normal JWT is a **JWS** (signed): it guarantees **integrity and authenticity**, not **confidentiality**. Never put secrets, passwords or sensitive personal data in it. If you truly need an encrypted token, that is **JWE** (RFC 7516), which is rare in practice.
:::

## Signing: HS256 vs RS256/ES256, and JWKS

| | HS256 (HMAC + SHA-256) | RS256 (RSA) / ES256 (ECDSA P-256) |
|---|---|---|
| Key type | One **shared secret** signs *and* verifies | **Private key** signs, **public key** verifies |
| Who can verify | Only parties holding the secret, who can therefore also *forge* tokens | Anyone with the public key, who **cannot** forge |
| Good for | One service that issues and verifies its own tokens | An identity provider whose tokens are verified by many services, or by third parties |
| Size and speed | Small, fast | RS256 signatures are larger. ES256 is compact and fast |

With asymmetric keys, the issuer publishes its public keys as a **JWKS (JSON Web Key Set)** at a well-known URL, for example `https://cognito-idp.<region>.amazonaws.com/<userPoolId>/.well-known/jwks.json`. Each key has a `kid` (key ID). The token header names its `kid`, the verifier fetches the JWKS (and caches it), picks the matching key and verifies. **Key rotation** then becomes painless: publish the new key alongside the old one, start signing with the new one, and drop the old key after the longest token lifetime has passed.

## Issuing and validating JWTs in code

**Node.js with `jose`** (works in Node, edge runtimes and the browser):

```ts
// npm i jose
import { SignJWT, jwtVerify, createRemoteJWKSet } from 'jose';
import { randomUUID } from 'node:crypto';

const secret = new TextEncoder().encode(process.env.JWT_SECRET!); // at least 32 random bytes
const ISSUER = 'https://api.example.com';
const AUDIENCE = 'interview-web';

export async function issueAccessToken(userId: string, roles: string[]) {
  return new SignJWT({ roles })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('15m')
    .setJti(randomUUID())
    .sign(secret);
}

export async function verifyAccessToken(token: string) {
  // Throws on bad signature, wrong alg, expired, wrong iss or aud.
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ['HS256'], // pin the algorithm
    issuer: ISSUER,
    audience: AUDIENCE,
    clockTolerance: 30,    // seconds of clock skew
  });
  return payload;
}

// Tokens from an external identity provider (Cognito, Google, Auth0): verify with its JWKS.
const JWKS = createRemoteJWKSet(new URL('https://auth.example.com/.well-known/jwks.json'));

export async function verifyIdpToken(token: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    algorithms: ['RS256'],
    issuer: 'https://auth.example.com',
    audience: 'my-client-id',
  });
  return payload;
}
```

**Python with PyJWT:**

```python
# pip install "pyjwt[crypto]"
import os
import uuid
from datetime import datetime, timedelta, timezone

import jwt

SECRET = os.environ["JWT_SECRET"]
ISSUER = "https://api.example.com"
AUDIENCE = "interview-web"


def issue_access_token(user_id: str, roles: list[str]) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id, "roles": roles, "iss": ISSUER, "aud": AUDIENCE,
        "iat": now, "nbf": now, "exp": now + timedelta(minutes=15),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


def verify_access_token(token: str) -> dict:
    # Raises jwt.ExpiredSignatureError, jwt.InvalidAudienceError, ...
    # (all subclasses of jwt.InvalidTokenError)
    return jwt.decode(
        token,
        SECRET,
        algorithms=["HS256"],  # pin it. Never trust the alg in the header
        audience=AUDIENCE,
        issuer=ISSUER,
        leeway=30,
        options={"require": ["exp", "iat", "sub", "iss", "aud"]},
    )


# External identity provider with rotating keys
jwks_client = jwt.PyJWKClient("https://auth.example.com/.well-known/jwks.json")


def verify_idp_token(token: str) -> dict:
    signing_key = jwks_client.get_signing_key_from_jwt(token)  # selects the key by 'kid'
    return jwt.decode(token, signing_key.key, algorithms=["RS256"],
                      audience="my-client-id", issuer="https://auth.example.com")
```

### The validation checklist

Say this list in order when asked "how do you validate a JWT?":

1. **Parse** the three parts. Reject anything malformed.
2. **Pin the algorithm** to what you expect (`["RS256"]`). Reject `alg: none`.
3. **Pick the key** by `kid` from a **trusted, pre-configured** JWKS URL, never from a URL inside the token.
4. **Verify the signature.**
5. Check **`exp`** and **`nbf`** with a small leeway.
6. Check **`iss`** equals your trusted issuer exactly.
7. Check **`aud`** contains *your* API or client ID.
8. Check the **token type** if the issuer mixes types (Cognito puts `token_use: "access"` or `"id"` in its tokens).
9. Only now do **authorization**: scopes, roles, and ownership of the specific resource.

:::warning[The algorithm-confusion attack]
Old libraries trusted the `alg` header. An attacker takes your **RS256 public key** (it is public), signs a forged token with **HS256 using that public key as the HMAC secret**, and sets `alg: HS256`. A naive verifier calls `verify(token, publicKey)`, sees HS256, does HMAC with the public key, and it matches. Fix: always pass an explicit `algorithms` allow-list. The same fix kills `alg: none`.
:::

## The revocation problem

A session can be killed by deleting a row. A JWT is valid until `exp` **by construction**: the verifier deliberately doesn't look anything up. So how do you log someone out *now*, after a stolen laptop or a password change?

| Fix | How | Cost |
|---|---|---|
| **Short expiry** | Access tokens live 5–15 minutes. Revoke the *refresh* token (stateful) and the access token dies soon | A window of minutes remains |
| **Denylist** | Store revoked `jti` values in Redis with TTL = remaining lifetime. Check on each request | A lookup per request, which is partly stateful again |
| **Token versioning** | `users.token_version` column. Embed `ver` in the token. Bump it on logout-all or password change. Reject if `ver` is less than the current version | A per-user lookup (cacheable) |
| **Rotate the signing key** | Every token dies instantly | Nuclear: logs out *everyone* |

:::note
Notice the pattern: every real fix reintroduces some state. That is why "JWTs are stateless, so they scale better" is an incomplete answer. In practice you get **stateless verification on the hot path** (access tokens) plus **stateful control at refresh time**.
:::

## Access tokens and refresh tokens

The standard compromise:

- **Access token**: short-lived (minutes), sent with every API call, verified statelessly. If stolen, it expires soon.
- **Refresh token**: long-lived (days or weeks), sent **only** to the token endpoint to get a new access token. It is checked **statefully** against a DB, so it can be revoked.

### Rotation and reuse detection

**Refresh-token rotation:** every time a refresh token is used, the server issues a **new** refresh token and invalidates the old one. **Reuse detection:** if an already-used refresh token is presented again, either the legitimate client or a thief is replaying it. The server can't tell which, so it revokes the **whole token family** and forces a fresh login.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth server
    participant X as Attacker
    C->>A: refresh with R1
    A-->>C: new access token + R2 (R1 marked used)
    X->>A: refresh with stolen R1
    A->>A: R1 already used, so reuse detected
    A-->>X: 401 and revoke family (R2 dies too)
    C->>A: refresh with R2
    A-->>C: 401, user must log in again
```

A runnable sketch of the server logic (in-memory store standing in for a DB table):

```python
import hashlib
import secrets
import time

REFRESH_TTL = 14 * 24 * 3600
store: dict[str, dict] = {}  # sha256(token) -> record. Use a DB table in production.


def _h(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()  # store hashes, never raw tokens


def issue_refresh(user_id: str, family: str | None = None) -> str:
    raw = secrets.token_urlsafe(32)
    store[_h(raw)] = {"user_id": user_id, "family": family or secrets.token_hex(8),
                      "used": False, "revoked": False, "exp": time.time() + REFRESH_TTL}
    return raw


def rotate(raw: str) -> tuple[str, str]:
    rec = store.get(_h(raw))
    if rec is None or rec["revoked"] or rec["exp"] < time.time():
        raise PermissionError("invalid refresh token")
    if rec["used"]:  # replay: revoke every token in this family
        for r in store.values():
            if r["family"] == rec["family"]:
                r["revoked"] = True
        raise PermissionError("refresh token reuse detected, family revoked")
    rec["used"] = True
    access = f"access-for-{rec['user_id']}"  # call issue_access_token() here in real code
    return access, issue_refresh(rec["user_id"], rec["family"])


r1 = issue_refresh("u_42")
_, r2 = rotate(r1)  # normal refresh
try:
    rotate(r1)      # attacker replays the old token
except PermissionError as e:
    print(e)        # refresh token reuse detected, family revoked
```

:::tip
Real systems add a small **grace period** (a few seconds) during which the just-rotated token is still accepted. Two browser tabs refreshing at the same moment would otherwise trip reuse detection and log the user out.
:::

## Where to store tokens in a SPA

| Storage | Readable by XSS? | Sent automatically (CSRF risk)? | Survives reload? | Verdict |
|---|---|---|---|---|
| `localStorage` / `sessionStorage` | **Yes**: one injected script exfiltrates it | No | Yes | Simple, but XSS = stolen long-lived token |
| JS memory (a variable) | Only while the page is open | No | **No** | Good for access tokens, paired with a silent refresh |
| `HttpOnly` + `Secure` + `SameSite` cookie | **No** | Yes, so mitigate with SameSite and a CSRF token | Yes | Best place for refresh tokens or session IDs |

The honest framing: **XSS is game over either way.** With `localStorage`, the attacker steals tokens and uses them from their own machine for days. With an `HttpOnly` cookie, they can only act *through the victim's open tab*, which is bounded and noisier. That is why the community leans towards cookies, and handles CSRF separately (see [Web security](lesson:web-security)).

### The BFF (Backend-for-Frontend) pattern

The current best practice for browser apps is to **keep tokens out of the browser entirely**:

```mermaid
flowchart LR
    B["Browser (SPA)"] -->|"session cookie only (HttpOnly)"| F["BFF (e.g. Next.js server)"]
    F -->|"OAuth code flow, holds tokens"| I["Identity provider"]
    F -->|"Bearer access token"| A["Your APIs"]
```

The BFF is a confidential server-side client. It runs the OAuth flow, stores access and refresh tokens server-side (encrypted session or Redis), and gives the browser only an `HttpOnly` session cookie. API calls go browser → BFF → API. A Next.js app with route handlers is a natural BFF, and this is essentially what Auth.js (NextAuth) does.

:::tip[Default answer for a Next.js + API app]
"A BFF: the Next.js server holds the tokens. The browser gets a `__Host-` session cookie with HttpOnly, Secure and SameSite=Lax. Access tokens are short-lived, refresh tokens rotate, and state-changing routes check Origin or a CSRF token."
:::

## Sessions vs JWT: the decision

::video{id="fyTxwIa-1U0" title="Session Vs JWT: The Differences You May Not Know! — ByteByteGo"}

| Concern | Server sessions | JWT access tokens |
|---|---|---|
| Revocation | Instant | Hard: needs short expiry or a denylist |
| Per-request cost | Store lookup | Signature check (CPU only) |
| Cross-service / cross-domain | Awkward (shared store, cookies are domain-bound) | Easy: any service with the public key can verify |
| Mobile apps, third-party APIs | Awkward | Natural (`Authorization` header) |
| Data exposure | None (opaque ID) | Payload is readable by anyone |
| Size | ~40-byte cookie | Often 500–1,500 bytes per request |
| Typical fit | Monolith web app, admin panels | Microservices, mobile, API platforms, tokens from an external identity provider |

:::interview[Sessions or JWTs, which would you choose?]
"It depends on who verifies the credential. For a single web app on one domain I'd default to server-side sessions: an opaque ID in an HttpOnly, Secure, SameSite cookie, with the session in Redis. Revocation is instant and nothing sensitive reaches the browser. When several services or mobile clients need to verify identity independently, or tokens come from an external identity provider like Cognito, I'd use short-lived JWT access tokens validated against the provider's JWKS, plus rotating refresh tokens stored server-side so I can still revoke. In practice I usually combine them: a BFF keeps the tokens server-side and the browser only holds a session cookie."
:::

## Connecting this to your work

:::yourwork[Tern, Conciselabs and the alerts server]
- **Tern (Cognito):** you worked on existing access, refresh and session token flows. Find out: where did the frontend keep Cognito tokens? Amplify's default is browser `localStorage` unless a cookie storage adapter was configured. How long did access tokens live (Cognito's default is 1 hour)? Did the backend or API Gateway authorizer check `token_use` and the client ID? Be ready to say what you would change, for example "move to a BFF so refresh tokens never reach JS".
- **realtime-downtime-structured-alerts-server (Express + JWT):** open the verify middleware. Does `jwt.verify` pass an explicit `algorithms` option? Is there an expiry? Is the secret long, random and loaded from the environment? Is there any refresh or revocation story? If not, that is a perfect "what I'd improve" answer.
- **Conciselabs (Google Sign-In + session handling):** after Google proved the user's identity, your app almost certainly created **its own session**. That handoff from identity token to app session is exactly what the next lesson explains.
:::

## Check yourself

:::question[Is JWT an authentication protocol?]
No. JWT is a **token format**: a signed JSON payload encoded as header.payload.signature. Protocols such as OAuth 2.0, OpenID Connect and SAML define *how* parties exchange credentials and tokens. OIDC happens to use JWTs for its ID tokens, and many OAuth servers issue JWT access tokens, but the format is not the protocol.
:::

:::question[What is the difference between authentication and authorization? Which status codes map to them?]
Authentication establishes who you are; authorization decides what you may do. A missing or invalid credential returns 401 (confusingly named "Unauthorized", but it means unauthenticated). A valid user without permission gets 403 Forbidden. Most real-world breaches are authorization bugs, like missing per-object ownership checks.
:::

:::question[Walk me through validating a JWT.]
Parse it. Pin the allowed algorithms (reject `none`). Select the key by `kid` from a trusted, pre-configured JWKS URL. Verify the signature. Check `exp` and `nbf` with small leeway. Check `iss` exactly, and that `aud` contains my service. Check the token type if relevant (for example Cognito's `token_use`). Only then apply authorization: scopes, roles and resource ownership.
:::

:::question[A user changes their password. How do you invalidate their existing JWTs?]
JWTs can't be un-issued, so: keep access tokens short-lived (minutes) and revoke the user's refresh tokens in the DB so they can't get new ones. If I need immediate effect, I add a per-user `token_version` claim that's bumped on password change and checked on each request (cached), or a Redis denylist of `jti` values with TTL equal to the remaining lifetime. Each option trades a little statefulness for revocability.
:::

:::question[Why have both access tokens and refresh tokens?]
The access token is short-lived and verified statelessly on every request, so a stolen one is useful only briefly and verification is cheap. The refresh token is long-lived, sent only to the token endpoint, and checked against server state, so it can be revoked. Together they give fast stateless checks with a real logout story.
:::

:::question[What is refresh-token rotation and reuse detection?]
With rotation, each use of a refresh token returns a new one and invalidates the old one. If an already-used token shows up again, someone is replaying it, either a thief or the real client after the thief. The server can't tell which, so it revokes the entire token family and forces re-login. A short grace window avoids false alarms from concurrent tabs.
:::

:::question[HS256 vs RS256: when would you use each?]
HS256 uses one shared secret to sign and verify, so anyone who can verify can also forge. It is fine when the same service issues and checks its own tokens. RS256 (or ES256) signs with a private key and verifies with a public key published as a JWKS, so many services or third parties can verify without being able to forge. Identity providers use asymmetric keys for exactly this reason.
:::

:::question[Where should a browser app store tokens?]
Ideally not in JS-readable storage at all: a BFF keeps tokens server-side and the browser gets an HttpOnly, Secure, SameSite session cookie. If the SPA must hold tokens, keep the access token in memory and the refresh token in an HttpOnly cookie scoped to the refresh path. `localStorage` is readable by any XSS payload, so a single injection leaks long-lived credentials.
:::

:::question[Explain SameSite Strict, Lax and None.]
Strict never sends the cookie on cross-site requests, even link clicks. Lax withholds it on cross-site subrequests and POSTs but sends it on top-level GET navigations, so it blocks most CSRF while keeping links working. None sends it everywhere and requires Secure. Because Lax allows cross-site GETs, state must never change on GET.
:::

:::question[Can anyone read the contents of a JWT?]
Yes. Header and payload are only base64url-encoded, not encrypted, so anyone holding the token can decode them. The signature protects integrity (no tampering), not confidentiality. Don't put secrets or sensitive personal data in a JWT. Use JWE if you genuinely need encryption.
:::

## Say it out loud

1. In 60 seconds, answer "Which auth protocol did you use at Tern?", naming all four layers: protocol, token format, transport and state strategy.
2. Explain to an imaginary junior why "JWTs are stateless so they're better than sessions" is an incomplete statement. Cover revocation and the access/refresh split.
3. Draw the BFF diagram from memory and explain why it is safer than storing tokens in `localStorage`.
