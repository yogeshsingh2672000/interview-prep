---
title: OAuth 2.0, OpenID Connect and SSO
summary: Explain OAuth 2.0 and OpenID Connect flows down to the actual HTTP requests, map Google Sign-In and AWS Cognito onto them, and give a confident answer to "Which auth protocol did you use?"
week: 4
order: 2
minutes: 35
tags: [auth, oauth, oidc, saml, sso, security]
---

## Why OAuth exists: delegated authorization

Around 2007, apps that wanted your Gmail contacts asked for your **Gmail password**. The app could then read all your mail, change your password and keep access forever. You could only revoke it by changing your password everywhere.

**OAuth 2.0 (RFC 6749)** fixes this with *delegated authorization*: instead of your password, the app gets a **token** that is:

- **limited** in what it can do (scopes, for example "read contacts only"),
- **time-boxed** (it expires),
- **revocable** without changing your password,
- issued **with your explicit consent**.

The classic analogy is a hotel key card. Reception (the authorization server) checks your ID once and gives you a card that opens *your room* and *the gym*, until checkout. The doors (resource servers) never see your passport. They only check that the card is valid.

:::warning[The most important sentence in this lesson]
**OAuth 2.0 is an authorization protocol, not an authentication protocol.** It tells an API "this client may do X on behalf of some user". It does not, by itself, tell the client *who the user is*. **OpenID Connect (OIDC)** is the identity layer built on top of OAuth that adds that. "Sign in with Google" and AWS Cognito are **OAuth 2.0 + OIDC**. That was the answer to the question you missed.
:::

::video{id="996OiexHze0" title="OAuth 2.0 and OpenID Connect (in plain English) — Nate Barbettini, OktaDev"}

## The four roles

| Role | Definition | "Sign in with Google" in a Conciselabs-style web app |
|---|---|---|
| **Resource owner** | The person who owns the data and grants access | You, the user |
| **Client** | The application that wants access | The web app (its backend, if the flow runs server-side) |
| **Authorization server (AS)** | Authenticates the user, gets consent, issues tokens | Google's accounts and token endpoints |
| **Resource server (RS)** | The API that holds the data and accepts access tokens | Google APIs (UserInfo, Calendar, Drive...), or *your* API when you are the one issuing tokens |

Clients come in two types, and this matters for which flow you use:

- **Confidential client**: can keep a secret, because it runs on a server you control (a Next.js server, Express, Lambda).
- **Public client**: cannot keep a secret, because its code ships to users (SPA JavaScript, mobile app, desktop app, CLI). Anything embedded in it can be extracted.

## Scopes and consent

A **scope** is a named permission the client requests: `openid email profile`, `https://www.googleapis.com/auth/calendar.readonly`, `reports:read`. The AS shows a **consent screen** listing them. The issued token carries the granted scopes, and the resource server enforces them.

Ask for the **minimum** scopes. Broad scopes scare users, trigger app verification reviews at Google, and widen the blast radius if a token leaks.

## The Authorization Code flow with PKCE, step by step

This is **the** flow for anything with a user and a browser in 2026: server-rendered apps, SPAs and mobile apps alike.

```mermaid
sequenceDiagram
    participant U as User
    participant B as Browser
    participant C as App backend (client)
    participant Z as Authorization server
    participant RS as Resource server (API)
    U->>B: click Sign in with Google
    B->>C: GET /login
    C->>C: create state, nonce, code_verifier, code_challenge
    C-->>B: 302 redirect to the authorize endpoint
    B->>Z: GET /authorize with client_id, scope, state, nonce, code_challenge
    Z->>U: login and consent screen
    U->>Z: authenticate and approve
    Z-->>B: 302 to redirect_uri with code and state
    B->>C: GET /callback with code and state
    C->>C: check state matches the stored value
    C->>Z: POST /token with code and code_verifier (back channel)
    Z->>Z: check SHA256 of verifier equals the stored challenge
    Z-->>C: access_token, id_token, refresh_token
    C->>C: validate id_token (signature, iss, aud, exp, nonce)
    C-->>B: Set-Cookie with YOUR app session
    C->>RS: API call with Bearer access_token
```

Note the two channels. The **front channel** goes through the browser via redirects, where URLs can leak through history, logs and Referer headers. The **back channel** is a direct server-to-server HTTPS call. Only a short-lived, single-use **code** travels the front channel. The **tokens** travel the back channel.

### Step 1: the client prepares secrets

```python
import base64
import hashlib
import secrets


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


code_verifier = b64url(secrets.token_bytes(32))  # 43 chars of high-entropy randomness
code_challenge = b64url(hashlib.sha256(code_verifier.encode()).digest())  # S256
state = secrets.token_urlsafe(16)
nonce = secrets.token_urlsafe(16)
# Keep verifier, state and nonce server-side (session) or in a short-lived HttpOnly cookie.
```

### Step 2: redirect the browser to the authorize endpoint

```text
GET https://accounts.google.com/o/oauth2/v2/auth
    ?response_type=code
    &client_id=1234-abc.apps.googleusercontent.com
    &redirect_uri=https://app.example.com/auth/callback
    &scope=openid%20email%20profile
    &state=Zx9kQ2...
    &nonce=Qm3pLw...
    &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
    &code_challenge_method=S256
```

| Parameter | Why it's there |
|---|---|
| `response_type=code` | "Give me an authorization code", which selects the code flow |
| `client_id` | Which registered app is asking |
| `redirect_uri` | Where to send the user back. Must **exactly match** a pre-registered URI, otherwise attackers could redirect codes to themselves |
| `scope` | What's requested. `openid` turns on OIDC and gets you an ID token |
| `state` | Random value echoed back, which protects the callback from CSRF |
| `nonce` | Random value embedded in the ID token, which protects against ID-token replay |
| `code_challenge`, `code_challenge_method` | PKCE: the hash of the secret verifier |

Providers add extras. Google uses `access_type=offline` to get a refresh token and `prompt=consent` to force the consent screen.

### Steps 3 and 4: the user logs in, and the AS redirects back

```text
HTTP/1.1 302 Found
Location: https://app.example.com/auth/callback?code=4/0AY0e-g7Xk...&state=Zx9kQ2...
```

The client **must** check that `state` equals the value it stored. If it doesn't match, stop.

### Step 5: exchange the code on the back channel

```text
POST /token HTTP/1.1
Host: oauth2.googleapis.com
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=4/0AY0e-g7Xk...&redirect_uri=https://app.example.com/auth/callback&client_id=1234-abc.apps.googleusercontent.com&client_secret=GOCSPX-...&code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
```

A confidential client also authenticates itself (with `client_secret` in the body or HTTP Basic auth, or with a signed JWT). A public client sends no secret. PKCE is what protects it.

### Step 6: the token response

```json
{
  "access_token": "ya29.a0AfB_byC...",
  "expires_in": 3599,
  "token_type": "Bearer",
  "scope": "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
  "refresh_token": "1//0gLx...",
  "id_token": "eyJhbGciOiJSUzI1NiIsImtpZCI6IjFm..."
}
```

### Step 7: validate the ID token and create *your* session

Decoded ID token payload:

```json
{
  "iss": "https://accounts.google.com",
  "aud": "1234-abc.apps.googleusercontent.com",
  "sub": "110169484474386276334",
  "email": "user@example.com",
  "email_verified": true,
  "name": "Asha Rao",
  "nonce": "Qm3pLw...",
  "iat": 1767224700,
  "exp": 1767228300
}
```

The callback handler, end to end:

```python
# pip install httpx "pyjwt[crypto]"
import httpx
import jwt

CLIENT_ID = "1234-abc.apps.googleusercontent.com"
CLIENT_SECRET = "..."  # load from a secrets manager in real code
REDIRECT_URI = "https://app.example.com/auth/callback"
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}
jwks = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs")


def handle_callback(params: dict, session: dict) -> dict:
    if params.get("state") != session.pop("oauth_state", None):
        raise PermissionError("state mismatch: possible CSRF")

    resp = httpx.post("https://oauth2.googleapis.com/token", data={
        "grant_type": "authorization_code",
        "code": params["code"],
        "redirect_uri": REDIRECT_URI,
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "code_verifier": session.pop("pkce_verifier"),
    }, timeout=10)
    resp.raise_for_status()
    tokens = resp.json()

    key = jwks.get_signing_key_from_jwt(tokens["id_token"]).key
    claims = jwt.decode(tokens["id_token"], key, algorithms=["RS256"], audience=CLIENT_ID)
    if claims["iss"] not in GOOGLE_ISSUERS:
        raise PermissionError("wrong issuer")
    if claims.get("nonce") != session.pop("oidc_nonce", None):
        raise PermissionError("nonce mismatch: possible replay")

    session["user_id"] = claims["sub"]  # key users by sub, not email (emails can change)
    return claims
```

:::warning[Use `sub` as the user key]
Identify users by `iss` + `sub`, never by `email` alone. Emails can change or be recycled, and some providers let users set unverified emails. If you link accounts by email, require `email_verified: true`.
:::

::video{id="ZV5yTm4pT8g" title="OAuth 2 Explained In Simple Terms — ByteByteGo"}

## Why PKCE exists

**PKCE (Proof Key for Code Exchange, RFC 7636, pronounced "pixy")** defends against **authorization code interception**. The code travels through the browser's front channel. On mobile, a malicious app can register the same custom URL scheme and receive the redirect. On the web, codes can leak through logs or browser extensions. Without PKCE, a public client has no secret, so **whoever holds the code can redeem it**.

With PKCE:

1. The client creates a random `code_verifier` and keeps it.
2. It sends only `code_challenge = BASE64URL(SHA256(code_verifier))` on the front channel.
3. At the token endpoint it must present the original `code_verifier`. The AS hashes it and compares.

A thief who intercepted the code saw only the hash, and SHA-256 can't be reversed, so the stolen code is useless. Always use `S256`, not `plain`. Current best practice (the OAuth 2.0 Security BCP, RFC 9700, and the draft OAuth 2.1) recommends PKCE for **all** clients, confidential ones included, because it also blocks code-injection attacks.

## state vs nonce

| | `state` | `nonce` |
|---|---|---|
| Spec | OAuth 2.0 | OpenID Connect |
| Where it comes back | In the redirect URL (`?state=`) | **Inside the signed ID token** |
| Protects against | CSRF on the callback: an attacker tricking your browser into completing *their* login flow, so you end up logged into the attacker's account | Replay or injection of an ID token from a different login session |
| Check | Callback `state` equals the stored value | `id_token.nonce` equals the stored value |

CSRF in general, and why browsers make it possible, is covered in [Web security](lesson:web-security).

## The other grant types

### Client Credentials: service to service

No user is involved. The client is acting **as itself**, for example a nightly job calling a reports API, or one microservice calling another.

```text
POST /oauth2/token HTTP/1.1
Host: auth.example.com
Authorization: Basic base64(client_id:client_secret)
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&scope=reports.read
```

The response contains an `access_token` (usually with no refresh token: just request a new one). Cognito supports this with app clients that have a secret and custom resource-server scopes.

### Device Authorization flow (RFC 8628)

For input-constrained devices (smart TVs, CLIs, IoT). The device calls `/device_authorization` and gets a `device_code`, a short `user_code` and a `verification_uri`. It shows "Go to example.com/device and enter WDJB-MJHT". It then **polls** the token endpoint with `grant_type=urn:ietf:params:oauth:grant-type:device_code` (receiving `authorization_pending` until the user approves on their phone). This is how `gh auth login` and TV apps work.

### Deprecated: Implicit and Resource Owner Password Credentials

| Flow | How it worked | Why it's deprecated |
|---|---|---|
| **Implicit** | `response_type=token`: the access token came back directly in the URL fragment, with no code exchange | Tokens are exposed on the front channel (history, Referer, extensions). It can't be bound to the client and has no refresh tokens. It existed because old browsers lacked CORS. **Code + PKCE replaced it** |
| **ROPC (password grant)** | The app collects the username and password and posts them to `/token` | The client sees the password, which defeats OAuth's purpose. It can't do MFA, federation or consent, and it trains users to type passwords into third-party apps (phishing) |

## OpenID Connect: identity on top of OAuth

Why isn't OAuth alone enough for login? An access token means "**some** user authorized **some** client to call this API". The client isn't even supposed to parse it (it may be opaque). Apps that used "can I call the profile API with this token?" as proof of login were vulnerable to **token substitution**: a token issued to a different app could be replayed to log in as the victim.

OIDC adds:

1. The **`openid` scope**, which switches OIDC on.
2. An **ID token**: a signed JWT, *addressed to the client* (`aud` = client ID), describing the authentication event: who (`sub`), issuer, when (`auth_time`, `iat`), `nonce`, and optionally `email` and `name`.
3. The **UserInfo endpoint**: `GET /userinfo` with the access token returns profile claims.
4. **Standard scopes and claims**: `profile`, `email`, `address`, `phone`.
5. **Discovery**: `https://<issuer>/.well-known/openid-configuration`, a JSON document listing every endpoint and capability.
6. **JWKS**: the `jwks_uri` listed in discovery publishes the signing keys. The full JWT validation checklist is in [Sessions, Cookies and JWT](lesson:auth-sessions-jwt).

A trimmed discovery document (Google's has this shape):

```json
{
  "issuer": "https://accounts.google.com",
  "authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth",
  "token_endpoint": "https://oauth2.googleapis.com/token",
  "userinfo_endpoint": "https://openidconnect.googleapis.com/v1/userinfo",
  "jwks_uri": "https://www.googleapis.com/oauth2/v3/certs",
  "response_types_supported": ["code", "token", "id_token", "code id_token"],
  "scopes_supported": ["openid", "email", "profile"],
  "id_token_signing_alg_values_supported": ["RS256"],
  "code_challenge_methods_supported": ["plain", "S256"]
}
```

Libraries read this one URL and configure themselves. That's why setting up "any OIDC provider" usually needs only an issuer URL, a client ID and a secret.

### ID token vs access token: the classic question

| | ID token | Access token |
|---|---|---|
| Comes from | OpenID Connect | OAuth 2.0 |
| Audience | The **client** (your app) | The **resource server** (an API) |
| Purpose | Prove **who logged in** (authentication) | Grant **permission to call an API** (authorization) |
| Format | Always a JWT | Opaque string *or* JWT. The client must not depend on its format |
| Who validates it | The client: signature, `iss`, `aud` = client ID, `exp`, `nonce` | The API: signature or introspection, `iss`, audience, `exp`, scopes |
| Send it to APIs? | **No** | Yes, as `Authorization: Bearer` |

:::interview[What's the difference between an ID token and an access token?]
"The ID token comes from OpenID Connect and is meant for the client application. It's a signed JWT that says who authenticated, when, and by which issuer, with the audience set to my client ID. I validate it once at login and then create my own session. The access token comes from OAuth 2.0 and is meant for the resource server. It carries scopes that say what the client may do, and the client should treat it as opaque and just send it as a Bearer token. Mixing them up is a real bug: sending ID tokens to APIs, or using an access token as proof of login, which opens you to token-substitution attacks."
:::

## Mapping your real work onto these concepts

### Google Sign-In

There are two common integrations, and you should find out which one Conciselabs used:

1. **Google Identity Services button or One Tap.** Google's JS library pops up the login and hands your frontend a **`credential`, which is an ID token (JWT)**. The frontend posts it to your backend, which verifies it (signature via Google's JWKS, `aud` = your client ID, `iss`, `exp`) and creates your own session. This is OIDC authentication only: you get no access token for Google APIs.
2. **A redirect-based authorization code flow**, done by hand or by a library like Auth.js (NextAuth) or Passport. This is exactly the sequence diagram above. The library verifies the ID token, then issues your app's session cookie or JWT.

Either way: **the protocol is OpenID Connect on OAuth 2.0, Google is the OpenID Provider (authorization server), and your app is the client, also called the relying party.**

### AWS Cognito

| Cognito concept | OAuth/OIDC concept |
|---|---|
| **User pool** | A user directory **plus** an OAuth 2.0 authorization server and OIDC provider. Issuer: `https://cognito-idp.<region>.amazonaws.com/<userPoolId>` |
| **App client** | An OAuth client (client ID, optional secret, allowed flows, scopes, callback URLs) |
| **Hosted UI** (its newer version is called **managed login**) | Cognito's ready-made login pages, served behind the standard `/oauth2/authorize`, `/oauth2/token`, `/oauth2/userInfo` and `/logout` endpoints on your Cognito domain |
| **ID token** | OIDC ID token (JWT, `token_use: "id"`, `aud` = app client ID) |
| **Access token** | OAuth access token (JWT, `token_use: "access"`, `scope`, `client_id`, `cognito:groups`, and notably **no `aud` claim**) |
| **Refresh token** | Opaque to you. Used at `/oauth2/token` (or via the SDK) to get new ID and access tokens |
| **Federated identity providers** | The user pool can itself delegate login to Google, Facebook, or any SAML or OIDC IdP. Cognito is then the *client* of that IdP and still issues *its own* tokens to your app |
| **Identity pool** (a separate service) | **Not** user login. It exchanges a user-pool token (or Google, or SAML) for **temporary AWS credentials** (IAM role via STS), so a client can call AWS services like S3 directly. Authorization to AWS, not authentication |

One nuance to check honestly: if the Tern frontend used Amplify's `signIn(username, password)`, that calls Cognito's own API (usually with the SRP protocol, so the password isn't sent in plain form) rather than the OAuth redirect. The tokens that come back are still OIDC-shaped ID, access and refresh tokens, and the backend validates them the same way. If it used the Hosted UI redirect, that's the authorization code flow, with PKCE when done properly.

:::yourwork[Verify before you claim it]
- **Tern:** open the frontend auth config. Was it Amplify `signIn` (native, SRP) or a Hosted UI redirect (`/oauth2/authorize`)? Which token did the backend accept, ID or access? Did API Gateway use a Cognito or JWT authorizer, or did a Lambda verify tokens itself? Check whether it validated `token_use` and `client_id`. Your "worked on access, refresh and session token flows" claim lives or dies on these details.
- **Conciselabs:** was Google Sign-In the GIS button (ID token posted to the backend) or a server-side code flow (Auth.js or Passport)? What did the backend do after verifying Google's token: issue its own JWT, or a server session? How did logout work: just clearing your session, or also revoking at Google?
- **Saturday build (W4):** implement the code + PKCE flow by hand against Google using the snippets above. After that you will never forget it.
:::

## SSO and SAML

**Single Sign-On (SSO):** log in once at an identity provider and access many apps without logging in again. The trick is simple. The IdP keeps **its own session cookie**. When app #2 redirects you to the IdP, the IdP sees you're already logged in and immediately redirects back with a fresh code or assertion. You never see a login screen.

```mermaid
flowchart LR
    U["Employee browser"] -->|"1. visit"| A["App A (SP / client)"]
    A -->|"2. redirect"| I["Identity provider (Okta, Entra ID, Google)"]
    I -->|"3. login once, IdP session cookie set"| U
    U -->|"4. visit"| B["App B"]
    B -->|"5. redirect"| I
    I -->|"6. already logged in, redirect back immediately"| B
```

**SAML 2.0** (2005) is the older enterprise SSO protocol:

- **IdP** (identity provider: Okta, Microsoft Entra ID, ADFS) and **SP** (service provider: the app being logged into).
- The IdP issues a **SAML assertion**: an XML document signed with XML-DSig, stating who the user is plus attributes (email, groups).
- The browser carries it: the IdP returns an auto-submitting HTML form that POSTs the assertion to the SP's **ACS (Assertion Consumer Service) URL**.
- Configuration is done by exchanging **metadata XML** (entity IDs, certificates, URLs).
- **SP-initiated** login (the user starts at the app) is safer than **IdP-initiated** (the user clicks a tile in the Okta dashboard), because an unsolicited assertion has no request to bind to.

| | SAML 2.0 | OpenID Connect |
|---|---|---|
| Format | XML assertions, XML signatures | JSON, JWT |
| Built for | Browser web SSO | Web, SPAs, mobile, APIs, CLIs |
| API authorization | No: authentication and attributes only | Yes: it rides on OAuth access tokens |
| Typical users | Enterprise workforce SSO into B2B SaaS ("Enterprise SSO" checkbox) | Consumer login, modern apps, Cognito, Auth0, Google |
| Pain points | XML signature-wrapping bugs, verbose, awkward on mobile | Simpler. Mistakes are usually in skipping validation steps |

**When do enterprises use SAML?** When a corporate IT team centralizes employee access in Okta or Entra ID and requires every SaaS vendor to support it. If you sell B2B SaaS, big customers will ask for SAML SSO. You typically delegate it to Cognito, Auth0 or WorkOS, which speak SAML to the customer's IdP and OIDC to your app.

::video{id="O1cRJWYF-g4" title="What Is Single Sign-on (SSO)? How It Works — ByteByteGo"}

## The 90-second answer: "Which auth protocol did you use?"

:::interview[Which auth protocol did you use?]
"OAuth 2.0 with OpenID Connect on top. At Tern, through AWS Cognito; at Conciselabs, through Google Sign-In. JWT is the token format those protocols use, not the protocol itself.

At Tern, the Cognito user pool was our authorization server and OIDC provider. The user signed in through Cognito *(say which: the hosted login with the authorization code flow and PKCE, or Amplify's SRP sign-in)* and got three tokens. The ID token is a JWT describing who the user is, for the frontend. The access token is a short-lived JWT with scopes, which the backend validated against Cognito's JWKS: signature, issuer, expiry, token_use and client ID. The refresh token is used to get new tokens silently. I worked on that refresh and session flow, *(one concrete detail: e.g. refreshing before expiry so long interviews didn't drop)*.

At Conciselabs, Google was the OpenID provider. The backend verified Google's ID token (signature, audience equal to our client ID, issuer, expiry), keyed the user by the `sub` claim, and then issued our own session.

If I built it again I'd keep tokens out of the browser with a backend-for-frontend, and rotate refresh tokens with reuse detection."
:::

:::tip
Practise the version that is **true for your code**. One verified concrete detail beats three generic ones.
:::

## Check yourself

:::question[Is OAuth 2.0 an authentication protocol?]
No. OAuth 2.0 is a delegated **authorization** protocol: it lets a client obtain a scoped, revocable access token to call an API on a user's behalf. It doesn't standardize telling the client who the user is. OpenID Connect adds that on top, with the `openid` scope, the ID token, the UserInfo endpoint and discovery.
:::

:::question[Name the four OAuth roles, using "Sign in with Google" as the example.]
The resource owner is the user. The client is my web app. The authorization server is Google's accounts and token service, which authenticates the user, gets consent and issues tokens. The resource server is whichever API accepts the access token, such as Google's UserInfo or Calendar API.
:::

:::question[Walk me through the authorization code flow with PKCE.]
The client generates a random code_verifier and sends its SHA-256 hash (the code_challenge) on the authorize redirect, along with client_id, redirect_uri, scope, state and nonce. The user logs in and consents, and the AS redirects back with a one-time code plus state. The client checks state, then POSTs the code and the original code_verifier to the token endpoint over the back channel. The AS checks that the hash matches and returns access, ID and refresh tokens. The client validates the ID token and creates its own session.
:::

:::question[What problem does PKCE solve?]
Authorization code interception. The code travels through the browser and can leak via a malicious app with the same redirect scheme, logs or extensions. Public clients have no secret, so anyone holding the code could redeem it. With PKCE only the hash goes out on the front channel, and redeeming requires the original verifier, which never left the client. It's now recommended for all clients.
:::

:::question[What's the difference between state and nonce?]
`state` is an OAuth parameter echoed back in the redirect URL. It protects the callback against CSRF and login-swapping. `nonce` is an OIDC parameter that the authorization server embeds inside the signed ID token. It protects against an ID token from another session being replayed. Check both against the values stored at the start of the flow.
:::

:::question[ID token vs access token?]
The ID token is an OIDC JWT addressed to the client. It proves who authenticated, and the client validates it once at login. The access token is an OAuth credential addressed to the resource server. It carries scopes, may be opaque, and is sent as a Bearer token to APIs. Never send ID tokens to APIs, and never treat an access token as proof of login.
:::

:::question[Why were the Implicit and password grants deprecated?]
Implicit returned tokens directly in the URL fragment, exposing them to history, Referer headers and extensions, with no client binding. Code + PKCE now works in browsers, so it replaced Implicit. The password grant makes the app handle the user's password, which defeats delegation, blocks MFA and federation, and trains phishing behaviour.
:::

:::question[When would you use the Client Credentials grant?]
For machine-to-machine calls with no user: a cron job, a backend service calling another service, or a data pipeline. The client authenticates with its own secret (or a private-key JWT) and gets an access token scoped to what that service may do. There's no refresh token; it just requests a new access token when needed.
:::

:::question[What are Cognito user pools vs identity pools?]
A user pool is a user directory plus an OAuth 2.0 and OIDC provider: it signs users in (directly or federated from Google or SAML) and issues ID, access and refresh tokens. An identity pool exchanges such a token for temporary AWS credentials via an IAM role, so a client can call AWS services like S3 directly. User pools handle authentication to your app; identity pools handle authorization to AWS.
:::

:::question[SAML vs OIDC: when would an enterprise use SAML?]
SAML is the older XML-based SSO protocol between an IdP (Okta, Entra ID, ADFS) and a service provider, mainly for browser-based workforce SSO. Enterprises require it when IT centralizes employee access and mandates SSO for every SaaS tool. OIDC is JSON/JWT-based, works for mobile and SPAs, and pairs with OAuth for API access, so new apps prefer it and use a broker to speak SAML to enterprise customers.
:::

## Say it out loud

1. Give the 90-second "Which auth protocol did you use?" answer, filled in with the details you verified in your code.
2. Draw the authorization code + PKCE sequence from memory and narrate each arrow, including which channel it travels on.
3. Explain to a friend why "Sign in with Google" needs OpenID Connect and not just OAuth.
