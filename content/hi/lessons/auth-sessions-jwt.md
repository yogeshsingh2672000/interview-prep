---
title: Sessions, Cookies और JWT
summary: समझाइए कि server कैसे याद रखता है कि आप कौन हैं (sessions vs tokens, cookies, JWT की बनावट और validation, refresh-token rotation, tokens कहाँ store करें), और follow-up सवालों में अपनी हर choice को defend कीजिए।
week: 4
order: 1
minutes: 30
tags: [auth, security, jwt, cookies, sessions]
source_hash: 272713afe1e8
---

## पहले गलती ठीक करें: JWT एक format है, protocol नहीं

एक असली interview में आपसे पूछा गया था *"आपने कौन सा auth protocol use किया?"* और आपने जवाब दिया "JWT", फिर "मुझे नहीं पता"। Interviewer ने इसे category error की तरह सुना। यह ऐसा है जैसे कोई पूछे "आपने कौन सी courier service use की?" और आप जवाब दें "एक cardboard box"।

Auth में **layers** होती हैं, और हर layer एक अलग सवाल का जवाब देती है:

| Layer | किस सवाल का जवाब देती है | Examples |
|---|---|---|
| **Protocol** | Parties (user, app, identity provider, API) credentials और tokens का लेन-देन step by step कैसे करती हैं? | OAuth 2.0, OpenID Connect, SAML 2.0 |
| **Token format** | Wire पर credential कैसा दिखता है? | JWT, opaque random string, SAML assertion (XML) |
| **Transport** | हर request के साथ credential कैसे जाता है? | `Cookie` header, `Authorization: Bearer ...` header |
| **State strategy** | कौन याद रखता है कि आप logged in हैं? | Server-side session store, या self-contained signed token |

तो एक पूरा जवाब ऐसा सुनाई देता है: *"Protocol OAuth 2.0 के ऊपर OpenID Connect था, AWS Cognito के ज़रिए। Cognito JWTs (ID, access) और एक refresh token issue करता है। Frontend access token को Bearer header के रूप में भेजता था, और API उसे Cognito की public keys के against statelessly validate करती थी।"* हर layer का नाम लिया गया है। उस sentence का protocol वाला हिस्सा अगला lesson है, [OAuth 2.0 और OpenID Connect](lesson:auth-oauth-oidc)। यह lesson protocol के नीचे की हर चीज़ cover करता है: sessions, cookies, JWTs, refresh tokens और storage।

:::warning[जाल]
"हमने JWT use किया" token-format वाले सवाल का जवाब है, protocol वाले सवाल का नहीं। JWT यह कुछ नहीं बताता कि user ने *कैसे* साबित किया कि वह कौन है, token किसने issue किया, या वह refresh कैसे होता है। Interviewers यही सवाल use करके उन लोगों को अलग करते हैं जिन्होंने बस SDK जोड़ दिया और जो flow को सच में समझते हैं।
:::

## Authentication vs authorization

- **Authentication (authN)**: *आप कौन हैं?* Password, Google account, passkey या OTP से identity साबित करना।
- **Authorization (authZ)**: *आपको क्या करने की इजाज़त है?* Identity पता चलने के बाद permissions check करना।

आपके interview platform पर: candidate का login करना authentication है। Candidate को **सिर्फ अपने** interview room में join करने की इजाज़त होना, और recruiter को reports **सिर्फ अपनी company की** दिखना, authorization है।

HTTP status codes भी यही दिखाते हैं, बस नाम थोड़ा उल्टा-सीधा है:

| Code | Name | असली मतलब |
|---|---|---|
| 401 | Unauthorized | असल में **unauthenticated**: कोई valid credential नहीं। "Log in कीजिए।" |
| 403 | Forbidden | Authenticated, लेकिन **इजाज़त नहीं**। "आप यह नहीं कर सकते।" |

:::tip
ज़्यादातर असली breaches authorization bugs होते हैं, authentication bugs नहीं: एक logged-in user `/interviews/123` को `/interviews/124` कर देता है और किसी और का data देख लेता है। Ownership हमेशा server पर, हर object के लिए check कीजिए। ज़्यादा जानकारी [Web security](lesson:web-security) में।
:::

## असली problem: HTTP stateless है

हर HTTP request पिछली request की कोई याद लिए बिना आती है। एक बार login करने के बाद, हर अगली request को *कोई सबूत* साथ लाना होगा कि आप वही इंसान हैं। इसके solutions की दो families हैं:

1. **Stateful sessions**: server आपको याद रखता है। Client के पास सिर्फ एक random ID होती है जो server के record की तरफ point करती है।
2. **Stateless tokens**: client एक signed statement लेकर चलता है ("यह user 42 है, 10:15 तक valid"), और server बिना कुछ lookup किए signature verify करता है।

इनमें से कोई भी "modern" या "legacy" नहीं है। ये trade-offs हैं, और अच्छे engineers इन्हें मिलाकर use करते हैं।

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

Session ID बस एक लंबी random string है: cryptographically secure generator से 128+ bits, ताकि कोई उसे guess न कर सके। सारा मतलब server-side रहता है। एक minimal Express version:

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

**Strengths:** logout और "इस user को बाहर निकालो" तुरंत होते हैं (बस row delete कीजिए)। Cookie बहुत छोटी होती है। आप server-side कुछ भी store कर सकते हैं, बिना उसे leak किए।
**Costs:** हर request एक store lookup करती है (Redis `GET` में लगभग एक millisecond लगता है, जो ठीक है)। हर server instance को store share करना पड़ता है। यह cookie-based है, इसलिए natural रूप से सिर्फ आपके अपने domain पर browsers के लिए काम करता है।

## Cookies गहराई से

Cookie एक response header से set होती है और browser उसे matching requests पर अपने आप वापस भेजता है:

```text
Set-Cookie: __Host-sid=sess_8f3a; Path=/; Max-Age=28800; HttpOnly; Secure; SameSite=Lax
```

| Attribute | क्या करता है | Auth cookie के लिए typical value |
|---|---|---|
| `HttpOnly` | Cookie को `document.cookie` से छिपाता है, इसलिए JavaScript (injected XSS समेत) उसे पढ़ नहीं सकता | हमेशा on |
| `Secure` | सिर्फ HTTPS पर भेजी जाती है | हमेशा on |
| `SameSite=Strict` | किसी भी cross-site request पर कभी नहीं भेजी जाती, तब भी नहीं जब user किसी दूसरी site से आपकी site के link पर click करे | बहुत sensitive apps (banking admin) |
| `SameSite=Lax` | Cross-site subrequests (form POSTs, fetches, images) पर नहीं भेजी जाती। Top-level GET navigations पर, जैसे link click करना, **भेजी जाती है** | समझदारी भरा default |
| `SameSite=None` | Cross-site समेत सारी requests पर भेजी जाती है। **`Secure` ज़रूरी है** | सिर्फ जानबूझकर cross-site use के लिए (embedded widgets, third-party iframe) |
| `Domain` | न दिया जाए तो cookie **host-only** होती है (ठीक `app.example.com`)। `example.com` set करने पर हर subdomain को भी भेजी जाती है | आमतौर पर इसे छोड़ दीजिए |
| `Path` | सिर्फ इस path के नीचे वाले URLs के लिए भेजी जाती है | `/` (या refresh-token cookie के लिए `/auth/refresh`) |
| `Expires` / `Max-Age` | Lifetime। दोनों में से कोई न हो तो यह "session cookie" है जो browser session खत्म होने पर delete हो जाती है | अपने session TTL से match कीजिए |
| `__Host-` prefix | Browser `Secure`, `Path=/` और no `Domain` enforce करता है, इसलिए कोई subdomain इसे overwrite नहीं कर सकता | Session cookies के लिए use कीजिए |

**Same-site और same-origin एक चीज़ नहीं हैं।** एक *origin* होता है scheme + host + port (`https://app.example.com:443`)। एक *site* होती है scheme + registrable domain (`https://example.com`)। तो `app.example.com` और `api.example.com` **cross-origin हैं लेकिन same-site**। SameSite cookies इनके बीच जाती हैं, जबकि responses को पढ़ना अब भी CORS तय करता है। यह फर्क CSRF और CORS के सवालों में बार-बार आता है।

:::warning[वे जाल जिन्हें interviewers टटोलते हैं]
- `SameSite=Lax` फिर भी दूसरी site से आए top-level **GET** पर cookie भेजता है। इसलिए GET पर कभी state मत बदलिए (`GET /delete-account` Lax के साथ भी एक CSRF hole है)।
- `Secure` के बिना `SameSite=None` को modern browsers reject कर देते हैं।
- Chrome बिना `SameSite` attribute वाली cookies को `Lax` मानता है, लेकिन browser defaults पर भरोसा मत कीजिए। इसे explicitly set कीजिए।
- `HttpOnly` XSS को cookie *पढ़ने* से रोकता है, लेकिन उसे *use करने* से नहीं: injected script, page खुला रहने तक, victim के page से आपकी API को फिर भी call कर सकती है।
:::

## Stateless tokens और JWT की बनावट

एक **JWT (JSON Web Token, RFC 7519)** एक compact, URL-safe string है जिसमें dots से जुड़े तीन base64url-encoded हिस्से होते हैं:

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1XzQyIiwiZXhwIjoxNzY3MjI1NjAwfQ.uOzwFaFQab-9igkJX7cw25AA3XYjHzwCEAJbAa_WWPY

part 1 (header)    eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9   ->  {"alg":"HS256","typ":"JWT"}
part 2 (payload)   eyJzdWIiOiJ1XzQyIiwiZXhwIjoxNzY3MjI1NjAwfQ   ->  {"sub":"u_42","exp":1767225600}
part 3 (signature) HMAC-SHA256 over "part1.part2" with the secret, base64url-encoded
```

Identity provider से आया एक realistic token ज़्यादा चीज़ें लेकर चलता है। Decode करने पर उसका header और payload plain JSON होते हैं:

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

**Signature** issuer की key से `base64url(header) + "." + base64url(payload)` पर compute होता है। Payload का एक character भी बदलिए और verification fail हो जाता है।

Registered claims जो आपको पता होने चाहिए:

| Claim | मतलब | कौन check करता है |
|---|---|---|
| `iss` | Issuer: token किसने बनाया | Verifier: यह ठीक उसी issuer के बराबर होना चाहिए जिस पर आप भरोसा करते हैं |
| `sub` | Subject: token किस user (या client) के बारे में है। Stable unique ID | आपका app इसे user key की तरह use करता है |
| `aud` | Audience: token **किसके लिए** है | Verifier: इसमें *आप* शामिल होने चाहिए। किसी दूसरी API के लिए बने token को आपकी API पर replay होने से रोकता है |
| `exp` | Expiry (Unix seconds) | Verifier: अगर now > exp हो तो reject (~30 s clock skew की छूट दीजिए) |
| `nbf` | Not before | Verifier: अगर now < nbf हो तो reject |
| `iat` | Issued at | "Password change से पहले issue हुए tokens invalid हैं" जैसे rules के लिए काम का |
| `jti` | Unique token ID | किसी एक खास token को denylist करने, या replay पकड़ने में मदद करता है |

::video{id="7Q17ubqLfaM" title="What Is JWT and Why Should You Use JWT — Web Dev Simplified"}

:::warning[JWT encryption नहीं है]
Base64url एक *encoding* है: कोई भी payload decode कर सकता है (किसी भी JWT debugger में token paste कर दीजिए)। एक normal JWT असल में **JWS** (signed) होता है: यह **integrity और authenticity** की guarantee देता है, **confidentiality** की नहीं। इसमें कभी secrets, passwords या sensitive personal data मत डालिए। अगर आपको सच में encrypted token चाहिए, तो वह **JWE** (RFC 7516) है, जो practice में कम ही दिखता है।
:::

## Signing: HS256 vs RS256/ES256, और JWKS

| | HS256 (HMAC + SHA-256) | RS256 (RSA) / ES256 (ECDSA P-256) |
|---|---|---|
| Key type | एक ही **shared secret** sign *और* verify दोनों करता है | **Private key** sign करती है, **public key** verify करती है |
| कौन verify कर सकता है | सिर्फ वे parties जिनके पास secret है, और इसलिए वे tokens *forge* भी कर सकती हैं | Public key वाला कोई भी, जो forge **नहीं** कर सकता |
| किसके लिए अच्छा | एक service जो अपने tokens खुद issue और verify करती है | एक identity provider जिसके tokens कई services, या third parties verify करती हैं |
| Size और speed | छोटा, तेज़ | RS256 signatures बड़े होते हैं। ES256 compact और तेज़ है |

Asymmetric keys के साथ, issuer अपनी public keys को एक well-known URL पर **JWKS (JSON Web Key Set)** के रूप में publish करता है, उदाहरण के लिए `https://cognito-idp.<region>.amazonaws.com/<userPoolId>/.well-known/jwks.json`। हर key का एक `kid` (key ID) होता है। Token का header अपना `kid` बताता है, verifier JWKS fetch करता है (और cache करता है), matching key चुनता है और verify करता है। इससे **key rotation** आसान हो जाता है: नई key को पुरानी के साथ publish कीजिए, नई से sign करना शुरू कीजिए, और सबसे लंबी token lifetime बीतने के बाद पुरानी key हटा दीजिए।

## Code में JWTs issue और validate करना

**Node.js में `jose` के साथ** (Node, edge runtimes और browser में चलता है):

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

**Python में PyJWT के साथ:**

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

### Validation checklist

जब पूछा जाए "आप JWT को कैसे validate करते हैं?", तो यह list इसी order में बोलिए:

1. तीनों हिस्सों को **parse** कीजिए। जो भी malformed हो, उसे reject कीजिए।
2. **Algorithm को pin कीजिए**, जो आप expect करते हैं (`["RS256"]`)। `alg: none` को reject कीजिए।
3. Key को `kid` से एक **trusted, pre-configured** JWKS URL से **चुनिए**, कभी token के अंदर दिए URL से नहीं।
4. **Signature verify कीजिए।**
5. **`exp`** और **`nbf`** को थोड़ी leeway के साथ check कीजिए।
6. Check कीजिए कि **`iss`** ठीक आपके trusted issuer के बराबर है।
7. Check कीजिए कि **`aud`** में *आपकी* API या client ID है।
8. अगर issuer अलग-अलग types मिलाता है तो **token type** check कीजिए (Cognito अपने tokens में `token_use: "access"` या `"id"` डालता है)।
9. अब जाकर **authorization** कीजिए: scopes, roles, और उस खास resource की ownership।

:::warning[Algorithm-confusion attack]
पुरानी libraries `alg` header पर भरोसा करती थीं। Attacker आपकी **RS256 public key** लेता है (वह public ही है), **उसी public key को HMAC secret बनाकर HS256 से** एक नकली token sign करता है, और `alg: HS256` set कर देता है। एक naive verifier `verify(token, publicKey)` call करता है, HS256 देखता है, public key से HMAC करता है, और वह match हो जाता है। Fix: हमेशा एक explicit `algorithms` allow-list pass कीजिए। यही fix `alg: none` को भी खत्म कर देता है।
:::

## Revocation की problem

Session को एक row delete करके खत्म किया जा सकता है। JWT **अपनी बनावट से ही** `exp` तक valid रहता है: verifier जानबूझकर कुछ भी lookup नहीं करता। तो laptop चोरी होने या password बदलने के बाद आप किसी को *अभी* logout कैसे करेंगे?

| Fix | कैसे | Cost |
|---|---|---|
| **Short expiry** | Access tokens 5–15 minutes तक ही जीते हैं। *Refresh* token (stateful) revoke कर दीजिए और access token जल्द ही मर जाएगा | कुछ minutes की window बची रहती है |
| **Denylist** | Revoked `jti` values को Redis में TTL = बची हुई lifetime के साथ store कीजिए। हर request पर check कीजिए | हर request पर एक lookup, यानी फिर से कुछ हद तक stateful |
| **Token versioning** | `users.token_version` column। Token में `ver` embed कीजिए। Logout-all या password change पर इसे बढ़ाइए। अगर `ver` current version से कम हो तो reject कीजिए | हर user के लिए एक lookup (cache हो सकता है) |
| **Signing key rotate कीजिए** | हर token तुरंत मर जाता है | Nuclear option: *सबको* logout कर देता है |

:::note
Pattern पर ध्यान दीजिए: हर असली fix किसी न किसी रूप में state वापस ले आता है। इसीलिए "JWTs stateless हैं, इसलिए बेहतर scale करते हैं" एक अधूरा जवाब है। Practice में आपको मिलता है **hot path पर stateless verification** (access tokens) और **refresh के समय stateful control**।
:::

## Access tokens और refresh tokens

Standard समझौता:

- **Access token**: कम समय तक जीने वाला (minutes), हर API call के साथ भेजा जाता है, statelessly verify होता है। चोरी हो जाए तो जल्द expire हो जाता है।
- **Refresh token**: लंबे समय तक जीने वाला (दिन या हफ्ते), नया access token लेने के लिए **सिर्फ** token endpoint को भेजा जाता है। इसे DB के against **statefully** check किया जाता है, इसलिए इसे revoke किया जा सकता है।

### Rotation और reuse detection

**Refresh-token rotation:** हर बार refresh token use होने पर server एक **नया** refresh token issue करता है और पुराने को invalid कर देता है। **Reuse detection:** अगर पहले से use हो चुका refresh token दोबारा आता है, तो या तो असली client या कोई चोर उसे replay कर रहा है। Server यह नहीं बता सकता कि कौन, इसलिए वह **पूरी token family** revoke कर देता है और fresh login करवाता है।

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

Server logic का एक runnable sketch (DB table की जगह in-memory store):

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
असली systems एक छोटा **grace period** (कुछ seconds) जोड़ते हैं, जिसके दौरान अभी-अभी rotate हुआ token भी accept होता है। वरना एक ही पल में refresh करने वाले दो browser tabs reuse detection trigger कर देंगे और user logout हो जाएगा।
:::

## SPA में tokens कहाँ store करें

| Storage | XSS पढ़ सकता है? | अपने आप भेजा जाता है (CSRF risk)? | Reload के बाद बचा रहता है? | Verdict |
|---|---|---|---|---|
| `localStorage` / `sessionStorage` | **हाँ**: एक injected script इसे बाहर भेज देती है | नहीं | हाँ | आसान, लेकिन XSS = चोरी हुआ long-lived token |
| JS memory (एक variable) | सिर्फ जब तक page खुला है | नहीं | **नहीं** | Access tokens के लिए अच्छा, silent refresh के साथ |
| `HttpOnly` + `Secure` + `SameSite` cookie | **नहीं** | हाँ, इसलिए SameSite और CSRF token से mitigate कीजिए | हाँ | Refresh tokens या session IDs के लिए सबसे अच्छी जगह |

ईमानदार framing: **XSS हुआ तो दोनों तरह से खेल खत्म है।** `localStorage` के साथ attacker tokens चुरा लेता है और उन्हें अपनी machine से दिनों तक use करता है। `HttpOnly` cookie के साथ वह सिर्फ *victim के खुले tab के ज़रिए* ही कुछ कर सकता है, जो सीमित है और ज़्यादा आसानी से पकड़ में आता है। इसीलिए community cookies की तरफ झुकती है, और CSRF को अलग से handle करती है (देखिए [Web security](lesson:web-security))।

### BFF (Backend-for-Frontend) pattern

Browser apps के लिए current best practice है **tokens को browser से पूरी तरह बाहर रखना**:

```mermaid
flowchart LR
    B["Browser (SPA)"] -->|"session cookie only (HttpOnly)"| F["BFF (e.g. Next.js server)"]
    F -->|"OAuth code flow, holds tokens"| I["Identity provider"]
    F -->|"Bearer access token"| A["Your APIs"]
```

BFF एक confidential server-side client है। यह OAuth flow चलाता है, access और refresh tokens को server-side store करता है (encrypted session या Redis), और browser को सिर्फ एक `HttpOnly` session cookie देता है। API calls browser → BFF → API के रास्ते जाती हैं। Route handlers वाला Next.js app एक natural BFF है, और Auth.js (NextAuth) असल में यही करता है।

:::tip[Next.js + API app के लिए default जवाब]
"एक BFF: Next.js server tokens रखता है। Browser को HttpOnly, Secure और SameSite=Lax के साथ एक `__Host-` session cookie मिलती है। Access tokens short-lived हैं, refresh tokens rotate होते हैं, और state बदलने वाले routes Origin या CSRF token check करते हैं।"
:::

## Sessions vs JWT: फैसला

::video{id="fyTxwIa-1U0" title="Session Vs JWT: The Differences You May Not Know! — ByteByteGo"}

| Concern | Server sessions | JWT access tokens |
|---|---|---|
| Revocation | तुरंत | मुश्किल: short expiry या denylist चाहिए |
| हर request की cost | Store lookup | Signature check (सिर्फ CPU) |
| Cross-service / cross-domain | मुश्किल (shared store, cookies domain से बँधी होती हैं) | आसान: public key वाली कोई भी service verify कर सकती है |
| Mobile apps, third-party APIs | मुश्किल | Natural (`Authorization` header) |
| Data exposure | कुछ नहीं (opaque ID) | Payload कोई भी पढ़ सकता है |
| Size | ~40-byte cookie | अक्सर हर request पर 500–1,500 bytes |
| Typical fit | Monolith web app, admin panels | Microservices, mobile, API platforms, external identity provider से आए tokens |

:::interview[Sessions या JWTs, आप कौन सा चुनेंगे?]
"यह इस पर depend करता है कि credential कौन verify करता है। एक domain पर एक single web app के लिए मैं default रूप से server-side sessions लूँगा: HttpOnly, Secure, SameSite cookie में एक opaque ID, और session Redis में। Revocation तुरंत होता है और कुछ भी sensitive browser तक नहीं पहुँचता। जब कई services या mobile clients को independently identity verify करनी हो, या tokens Cognito जैसे external identity provider से आते हों, तो मैं provider के JWKS के against validate होने वाले short-lived JWT access tokens use करूँगा, साथ में server-side stored rotating refresh tokens ताकि मैं फिर भी revoke कर सकूँ। Practice में मैं आमतौर पर दोनों को मिलाता हूँ: एक BFF tokens को server-side रखता है और browser के पास सिर्फ एक session cookie होती है।"
:::

## इसे अपने काम से जोड़ना

:::yourwork[Tern, Conciselabs और alerts server]
- **Tern (Cognito):** आपने मौजूदा access, refresh और session token flows पर काम किया। पता कीजिए: frontend Cognito tokens कहाँ रखता था? Amplify का default browser `localStorage` है, जब तक cookie storage adapter configure न किया गया हो। Access tokens कितनी देर जीते थे (Cognito का default 1 hour है)? क्या backend या API Gateway authorizer `token_use` और client ID check करता था? यह बताने के लिए तैयार रहिए कि आप क्या बदलेंगे, उदाहरण के लिए "BFF पर move करना ताकि refresh tokens कभी JS तक न पहुँचें"।
- **realtime-downtime-structured-alerts-server (Express + JWT):** verify middleware खोलिए। क्या `jwt.verify` explicit `algorithms` option pass करता है? क्या कोई expiry है? क्या secret लंबा, random और environment से load होता है? क्या refresh या revocation की कोई story है? अगर नहीं, तो यह "मैं क्या improve करूँगा" का perfect जवाब है।
- **Conciselabs (Google Sign-In + session handling):** Google के user की identity साबित करने के बाद, आपके app ने लगभग पक्का **अपना खुद का session** बनाया। Identity token से app session तक का यही handoff अगला lesson समझाता है।
:::

## खुद को जाँचें

:::question[क्या JWT एक authentication protocol है?]
नहीं। JWT एक **token format** है: header.payload.signature के रूप में encoded एक signed JSON payload। OAuth 2.0, OpenID Connect और SAML जैसे protocols तय करते हैं कि parties credentials और tokens का लेन-देन *कैसे* करती हैं। OIDC अपने ID tokens के लिए JWTs use करता है, और कई OAuth servers JWT access tokens issue करते हैं, लेकिन format protocol नहीं है।
:::

:::question[Authentication और authorization में क्या फर्क है? कौन से status codes इनसे map होते हैं?]
Authentication तय करता है कि आप कौन हैं; authorization तय करता है कि आप क्या कर सकते हैं। Missing या invalid credential पर 401 return होता है (नाम confusing है, "Unauthorized", लेकिन मतलब unauthenticated है)। बिना permission वाले valid user को 403 Forbidden मिलता है। ज़्यादातर real-world breaches authorization bugs होते हैं, जैसे per-object ownership checks का न होना।
:::

:::question[JWT को validate करने का पूरा process बताइए।]
उसे parse कीजिए। Allowed algorithms को pin कीजिए (`none` को reject कीजिए)। Key को `kid` से एक trusted, pre-configured JWKS URL से चुनिए। Signature verify कीजिए। `exp` और `nbf` को थोड़ी leeway के साथ check कीजिए। `iss` को exactly check कीजिए, और यह कि `aud` में मेरी service है। ज़रूरत हो तो token type check कीजिए (उदाहरण के लिए Cognito का `token_use`)। उसके बाद ही authorization लगाइए: scopes, roles और resource ownership।
:::

:::question[एक user अपना password बदलता है। आप उसके मौजूदा JWTs को invalid कैसे करेंगे?]
JWTs को un-issue नहीं किया जा सकता, इसलिए: access tokens short-lived (minutes) रखिए और DB में user के refresh tokens revoke कर दीजिए ताकि उसे नए न मिलें। अगर तुरंत असर चाहिए, तो मैं हर user का एक `token_version` claim जोड़ता हूँ जो password change पर बढ़ता है और हर request पर check होता है (cached), या TTL = बची हुई lifetime के साथ `jti` values की एक Redis denylist। हर option revocability के बदले थोड़ी statefulness लेता है।
:::

:::question[Access tokens और refresh tokens दोनों क्यों रखें?]
Access token short-lived होता है और हर request पर statelessly verify होता है, इसलिए चोरी हुआ token थोड़ी देर ही काम का है और verification सस्ता है। Refresh token long-lived होता है, सिर्फ token endpoint को भेजा जाता है, और server state के against check होता है, इसलिए उसे revoke किया जा सकता है। दोनों मिलकर तेज़ stateless checks और एक असली logout story देते हैं।
:::

:::question[Refresh-token rotation और reuse detection क्या है?]
Rotation में refresh token के हर use पर एक नया token मिलता है और पुराना invalid हो जाता है। अगर पहले से use हुआ token फिर आता है, तो कोई उसे replay कर रहा है, या तो चोर या चोर के बाद असली client। Server यह नहीं बता सकता कि कौन, इसलिए वह पूरी token family revoke करके दोबारा login करवाता है। एक छोटी grace window concurrent tabs से होने वाले false alarms से बचाती है।
:::

:::question[HS256 vs RS256: हर एक को कब use करेंगे?]
HS256 sign और verify दोनों के लिए एक ही shared secret use करता है, इसलिए जो verify कर सकता है वह forge भी कर सकता है। यह तब ठीक है जब वही service अपने tokens issue और check करती हो। RS256 (या ES256) private key से sign करता है और JWKS के रूप में publish हुई public key से verify करता है, इसलिए कई services या third parties बिना forge कर पाए verify कर सकती हैं। Identity providers ठीक इसी वजह से asymmetric keys use करते हैं।
:::

:::question[Browser app को tokens कहाँ store करने चाहिए?]
Ideally JS-readable storage में बिल्कुल नहीं: एक BFF tokens को server-side रखता है और browser को HttpOnly, Secure, SameSite session cookie मिलती है। अगर SPA को tokens रखने ही हैं, तो access token memory में रखिए और refresh token एक HttpOnly cookie में, जो refresh path तक scoped हो। `localStorage` को कोई भी XSS payload पढ़ सकता है, इसलिए एक injection long-lived credentials leak कर देता है।
:::

:::question[SameSite Strict, Lax और None समझाइए।]
Strict cross-site requests पर cookie कभी नहीं भेजता, link clicks पर भी नहीं। Lax cross-site subrequests और POSTs पर उसे रोकता है लेकिन top-level GET navigations पर भेजता है, इसलिए यह ज़्यादातर CSRF रोकता है और links भी काम करते रहते हैं। None हर जगह भेजता है और Secure ज़रूरी है। क्योंकि Lax cross-site GETs allow करता है, GET पर state कभी नहीं बदलनी चाहिए।
:::

:::question[क्या कोई भी JWT का content पढ़ सकता है?]
हाँ। Header और payload सिर्फ base64url-encoded होते हैं, encrypted नहीं, इसलिए token रखने वाला कोई भी उन्हें decode कर सकता है। Signature integrity (कोई छेड़छाड़ नहीं) की रक्षा करता है, confidentiality की नहीं। JWT में secrets या sensitive personal data मत डालिए। अगर सच में encryption चाहिए तो JWE use कीजिए।
:::

## बोलकर बताइए

1. 60 seconds में "Tern में आपने कौन सा auth protocol use किया?" का जवाब दीजिए, चारों layers का नाम लेते हुए: protocol, token format, transport और state strategy।
2. एक काल्पनिक junior को समझाइए कि "JWTs stateless हैं इसलिए sessions से बेहतर हैं" एक अधूरा statement क्यों है। Revocation और access/refresh split को cover कीजिए।
3. BFF diagram याद से बनाइए और समझाइए कि यह tokens को `localStorage` में store करने से ज़्यादा safe क्यों है।
