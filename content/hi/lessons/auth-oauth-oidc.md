---
title: OAuth 2.0, OpenID Connect और SSO
summary: OAuth 2.0 और OpenID Connect के flows को असली HTTP requests के level तक समझाइए, Google Sign-In और AWS Cognito को उन पर map कीजिए, और "आपने कौन सा auth protocol इस्तेमाल किया?" का जवाब पूरे भरोसे के साथ दीजिए।
week: 4
order: 2
minutes: 35
tags: [auth, oauth, oidc, saml, sso, security]
source_hash: b6c075b7a5ce
---

## OAuth क्यों बना: delegated authorization

2007 के आसपास, जिन apps को आपके Gmail contacts चाहिए होते थे, वो सीधे आपका **Gmail password** माँगते थे। फिर वो app आपकी सारी mail पढ़ सकता था, आपका password बदल सकता था और हमेशा के लिए access रख सकता था। Access वापस लेने का एक ही तरीका था: हर जगह अपना password बदलो।

**OAuth 2.0 (RFC 6749)** इसे *delegated authorization* से ठीक करता है: password की जगह app को एक **token** मिलता है, जो:

- **limited** होता है, यानी वो क्या कर सकता है इसकी सीमा तय है (scopes, जैसे "सिर्फ contacts पढ़ो"),
- **time-boxed** होता है (expire हो जाता है),
- password बदले बिना **revoke** किया जा सकता है,
- **आपकी साफ़ consent से** issue होता है।

सबसे अच्छी analogy है hotel का key card। Reception (authorization server) एक बार आपकी ID check करता है और आपको एक card देता है जो checkout तक *आपका कमरा* और *gym* खोलता है। दरवाज़े (resource servers) कभी आपका passport नहीं देखते। वो बस इतना check करते हैं कि card valid है।

:::warning[इस lesson का सबसे ज़रूरी वाक्य]
**OAuth 2.0 एक authorization protocol है, authentication protocol नहीं।** ये API को बताता है कि "ये client किसी user की तरफ़ से X कर सकता है"। अपने आप में ये client को *ये नहीं बताता कि user कौन है*। **OpenID Connect (OIDC)** OAuth के ऊपर बनी identity layer है जो ये चीज़ जोड़ती है। "Sign in with Google" और AWS Cognito दोनों **OAuth 2.0 + OIDC** हैं। जो सवाल आप miss कर गए थे, उसका जवाब यही था।
:::

::video{id="996OiexHze0" title="OAuth 2.0 and OpenID Connect (in plain English) — Nate Barbettini, OktaDev"}

## चार roles

| Role | Definition | Conciselabs जैसे web app में "Sign in with Google" |
|---|---|---|
| **Resource owner** | वो इंसान जिसका data है और जो access देता है | आप, यानी user |
| **Client** | वो application जिसे access चाहिए | Web app (अगर flow server-side चलता है तो उसका backend) |
| **Authorization server (AS)** | User को authenticate करता है, consent लेता है, tokens issue करता है | Google के accounts और token endpoints |
| **Resource server (RS)** | वो API जिसके पास data है और जो access tokens accept करती है | Google APIs (UserInfo, Calendar, Drive...), या *आपकी* API जब tokens आप ख़ुद issue कर रहे हों |

Clients दो तरह के होते हैं, और कौन सा flow इस्तेमाल करना है, ये इसी पर depend करता है:

- **Confidential client**: secret छुपाकर रख सकता है, क्योंकि ये आपके control वाले server पर चलता है (Next.js server, Express, Lambda)।
- **Public client**: secret नहीं रख सकता, क्योंकि इसका code users तक पहुँचता है (SPA JavaScript, mobile app, desktop app, CLI)। इसमें जो कुछ भी embed है, उसे निकाला जा सकता है।

## Scopes और consent

**Scope** एक named permission है जो client माँगता है: `openid email profile`, `https://www.googleapis.com/auth/calendar.readonly`, `reports:read`। AS एक **consent screen** दिखाता है जिसमें ये सब listed होते हैं। जो token issue होता है उसमें granted scopes होते हैं, और resource server उन्हें enforce करता है।

हमेशा **minimum** scopes माँगिए। Broad scopes से users डरते हैं, Google पर app verification review trigger होता है, और अगर token leak हो जाए तो नुकसान का दायरा (blast radius) बड़ा हो जाता है।

## PKCE के साथ Authorization Code flow, step by step

2026 में जिस भी चीज़ में user और browser है, उसके लिए **यही** flow है: server-rendered apps, SPAs और mobile apps, सबके लिए।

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

दो channels पर ध्यान दीजिए। **Front channel** redirects के ज़रिए browser से होकर जाता है, जहाँ URLs history, logs और Referer headers से leak हो सकते हैं। **Back channel** सीधा server-to-server HTTPS call है। Front channel पर सिर्फ़ एक short-lived, single-use **code** जाता है। **Tokens** back channel पर जाते हैं।

### Step 1: client secrets तैयार करता है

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

### Step 2: browser को authorize endpoint पर redirect करो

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

| Parameter | ये क्यों है |
|---|---|
| `response_type=code` | "मुझे authorization code दो", इससे code flow select होता है |
| `client_id` | कौन सा registered app माँग रहा है |
| `redirect_uri` | User को वापस कहाँ भेजना है। ये किसी pre-registered URI से **exactly match** होना चाहिए, वरना attackers codes को अपने पास redirect करवा सकते हैं |
| `scope` | क्या माँगा जा रहा है। `openid` से OIDC on होता है और आपको ID token मिलता है |
| `state` | Random value जो वापस echo होती है, ये callback को CSRF से बचाती है |
| `nonce` | Random value जो ID token के अंदर embed होती है, ये ID-token replay से बचाती है |
| `code_challenge`, `code_challenge_method` | PKCE: secret verifier का hash |

Providers कुछ extra parameters भी जोड़ते हैं। Google refresh token पाने के लिए `access_type=offline` और consent screen force करने के लिए `prompt=consent` इस्तेमाल करता है।

### Steps 3 और 4: user login करता है, और AS वापस redirect करता है

```text
HTTP/1.1 302 Found
Location: https://app.example.com/auth/callback?code=4/0AY0e-g7Xk...&state=Zx9kQ2...
```

Client को **ज़रूर** check करना है कि `state` उसकी stored value के बराबर है। Match नहीं हुआ तो वहीं रुक जाइए।

### Step 5: back channel पर code exchange करो

```text
POST /token HTTP/1.1
Host: oauth2.googleapis.com
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=4/0AY0e-g7Xk...&redirect_uri=https://app.example.com/auth/callback&client_id=1234-abc.apps.googleusercontent.com&client_secret=GOCSPX-...&code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
```

Confidential client ख़ुद को भी authenticate करता है (body में `client_secret` या HTTP Basic auth के साथ, या फिर signed JWT से)। Public client कोई secret नहीं भेजता। उसे PKCE ही बचाता है।

### Step 6: token response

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

### Step 7: ID token validate करो और *अपना* session बनाओ

Decode किया हुआ ID token payload:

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

Callback handler, शुरू से आख़िर तक:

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

:::warning[User key के तौर पर `sub` इस्तेमाल करें]
Users को `iss` + `sub` से identify कीजिए, कभी सिर्फ़ `email` से नहीं। Emails बदल सकते हैं या recycle हो सकते हैं, और कुछ providers users को unverified emails set करने देते हैं। अगर आप accounts को email से link करते हैं, तो `email_verified: true` ज़रूरी रखिए।
:::

::video{id="ZV5yTm4pT8g" title="OAuth 2 Explained In Simple Terms — ByteByteGo"}

## PKCE क्यों है

**PKCE (Proof Key for Code Exchange, RFC 7636, उच्चारण "pixy")** **authorization code interception** से बचाता है। Code browser के front channel से होकर जाता है। Mobile पर कोई malicious app वही custom URL scheme register करके redirect पकड़ सकता है। Web पर codes logs या browser extensions से leak हो सकते हैं। PKCE के बिना public client के पास कोई secret नहीं होता, इसलिए **जिसके पास code है, वही उसे redeem कर सकता है**।

PKCE के साथ:

1. Client एक random `code_verifier` बनाता है और उसे अपने पास रखता है।
2. Front channel पर वो सिर्फ़ `code_challenge = BASE64URL(SHA256(code_verifier))` भेजता है।
3. Token endpoint पर उसे original `code_verifier` दिखाना पड़ता है। AS उसका hash निकालकर compare करता है।

जिस चोर ने code intercept किया, उसने सिर्फ़ hash देखा, और SHA-256 को उल्टा नहीं किया जा सकता, इसलिए चुराया हुआ code बेकार है। हमेशा `S256` इस्तेमाल कीजिए, `plain` नहीं। आज की best practice (OAuth 2.0 Security BCP, RFC 9700, और draft OAuth 2.1) **सभी** clients के लिए PKCE recommend करती है, confidential clients के लिए भी, क्योंकि ये code-injection attacks को भी रोकता है।

## state बनाम nonce

| | `state` | `nonce` |
|---|---|---|
| Spec | OAuth 2.0 | OpenID Connect |
| वापस कहाँ आता है | Redirect URL में (`?state=`) | **Signed ID token के अंदर** |
| किससे बचाता है | Callback पर CSRF से: attacker आपके browser से *उसका* login flow पूरा करवा देता है, और आप attacker के account में logged in हो जाते हैं | किसी दूसरे login session के ID token के replay या injection से |
| Check | Callback का `state` stored value के बराबर हो | `id_token.nonce` stored value के बराबर हो |

CSRF को आम तौर पर, और browsers इसे कैसे मुमकिन बनाते हैं, ये [Web security](lesson:web-security) में cover किया गया है।

## बाकी grant types

### Client Credentials: service से service

इसमें कोई user शामिल नहीं होता। Client **ख़ुद अपनी तरफ़ से** काम कर रहा होता है, जैसे कोई nightly job जो reports API call करता है, या एक microservice जो दूसरी को call करती है।

```text
POST /oauth2/token HTTP/1.1
Host: auth.example.com
Authorization: Basic base64(client_id:client_secret)
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&scope=reports.read
```

Response में एक `access_token` होता है (आम तौर पर बिना refresh token के: ज़रूरत हो तो बस नया माँग लो)। Cognito इसे उन app clients के साथ support करता है जिनके पास secret और custom resource-server scopes होते हैं।

### Device Authorization flow (RFC 8628)

ये उन devices के लिए है जिन पर input देना मुश्किल है (smart TVs, CLIs, IoT)। Device `/device_authorization` call करता है और उसे एक `device_code`, एक छोटा `user_code` और एक `verification_uri` मिलता है। वो दिखाता है "example.com/device पर जाओ और WDJB-MJHT डालो"। फिर वो `grant_type=urn:ietf:params:oauth:grant-type:device_code` के साथ token endpoint को **poll** करता है (जब तक user अपने phone पर approve नहीं करता, उसे `authorization_pending` मिलता रहता है)। `gh auth login` और TV apps ऐसे ही काम करते हैं।

### Deprecated: Implicit और Resource Owner Password Credentials

| Flow | कैसे काम करता था | Deprecated क्यों है |
|---|---|---|
| **Implicit** | `response_type=token`: access token सीधे URL fragment में आ जाता था, कोई code exchange नहीं होता था | Tokens front channel पर expose होते हैं (history, Referer, extensions)। इसे client से bind नहीं किया जा सकता और इसमें refresh tokens नहीं हैं। ये इसलिए था क्योंकि पुराने browsers में CORS नहीं था। **Code + PKCE ने इसकी जगह ले ली** |
| **ROPC (password grant)** | App username और password लेकर `/token` पर post करता है | Client password देख लेता है, जिससे OAuth का मकसद ही ख़त्म हो जाता है। इसमें MFA, federation या consent नहीं हो सकता, और ये users को third-party apps में password डालने की आदत डालता है (phishing) |

## OpenID Connect: OAuth के ऊपर identity

Login के लिए सिर्फ़ OAuth काफ़ी क्यों नहीं है? Access token का मतलब है "**किसी** user ने **किसी** client को ये API call करने की इजाज़त दी"। Client से तो इसे parse करने की उम्मीद भी नहीं की जाती (ये opaque हो सकता है)। जो apps "क्या मैं इस token से profile API call कर सकता हूँ?" को login का सबूत मानते थे, वो **token substitution** के शिकार हो सकते थे: किसी दूसरे app को issue हुआ token replay करके victim बनकर login किया जा सकता था।

OIDC ये चीज़ें जोड़ता है:

1. **`openid` scope**, जो OIDC को on करता है।
2. एक **ID token**: एक signed JWT, जो *client के लिए addressed* होता है (`aud` = client ID), और authentication event को describe करता है: कौन (`sub`), issuer, कब (`auth_time`, `iat`), `nonce`, और optionally `email` और `name`।
3. **UserInfo endpoint**: access token के साथ `GET /userinfo` करने पर profile claims मिलते हैं।
4. **Standard scopes और claims**: `profile`, `email`, `address`, `phone`।
5. **Discovery**: `https://<issuer>/.well-known/openid-configuration`, एक JSON document जिसमें हर endpoint और capability listed होती है।
6. **JWKS**: discovery में listed `jwks_uri` signing keys publish करता है। JWT validation की पूरी checklist [Sessions, Cookies और JWT](lesson:auth-sessions-jwt) में है।

एक छोटा किया हुआ discovery document (Google का भी इसी shape का है):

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

Libraries ये एक URL पढ़कर ख़ुद को configure कर लेती हैं। इसीलिए "किसी भी OIDC provider" को set up करने के लिए आम तौर पर सिर्फ़ एक issuer URL, एक client ID और एक secret चाहिए होता है।

### ID token बनाम access token: classic सवाल

| | ID token | Access token |
|---|---|---|
| कहाँ से आता है | OpenID Connect | OAuth 2.0 |
| Audience | **Client** (आपका app) | **Resource server** (एक API) |
| मकसद | साबित करना कि **किसने login किया** (authentication) | **API call करने की permission** देना (authorization) |
| Format | हमेशा JWT | Opaque string *या* JWT। Client को इसके format पर depend नहीं करना चाहिए |
| कौन validate करता है | Client: signature, `iss`, `aud` = client ID, `exp`, `nonce` | API: signature या introspection, `iss`, audience, `exp`, scopes |
| APIs को भेजें? | **नहीं** | हाँ, `Authorization: Bearer` के रूप में |

:::interview[ID token और access token में क्या फ़र्क है?]
"ID token OpenID Connect से आता है और client application के लिए होता है। ये एक signed JWT है जो बताता है कि किसने authenticate किया, कब किया, और किस issuer ने, और इसका audience मेरा client ID होता है। मैं इसे login के समय एक बार validate करता हूँ और फिर अपना session बनाता हूँ। Access token OAuth 2.0 से आता है और resource server के लिए होता है। इसमें scopes होते हैं जो बताते हैं कि client क्या कर सकता है, और client को इसे opaque मानकर बस Bearer token की तरह भेजना चाहिए। दोनों को mix करना असली bug है: APIs को ID tokens भेजना, या access token को login का सबूत मानना, जिससे token-substitution attacks का रास्ता खुलता है।"
:::

## अपने असली काम को इन concepts पर map करना

### Google Sign-In

इसके दो आम integrations हैं, और आपको पता करना चाहिए कि Conciselabs ने कौन सा इस्तेमाल किया:

1. **Google Identity Services button या One Tap।** Google की JS library login popup दिखाती है और आपके frontend को एक **`credential` देती है, जो एक ID token (JWT) है**। Frontend इसे आपके backend को post करता है, जो इसे verify करता है (Google के JWKS से signature, `aud` = आपका client ID, `iss`, `exp`) और अपना session बनाता है। ये सिर्फ़ OIDC authentication है: इसमें आपको Google APIs के लिए कोई access token नहीं मिलता।
2. **Redirect-based authorization code flow**, जो हाथ से या Auth.js (NextAuth) या Passport जैसी library से किया जाता है। ये बिल्कुल ऊपर वाला sequence diagram है। Library ID token verify करती है, फिर आपके app का session cookie या JWT issue करती है।

दोनों में से कोई भी हो: **protocol है OAuth 2.0 पर OpenID Connect, Google OpenID Provider (authorization server) है, और आपका app client है, जिसे relying party भी कहते हैं।**

### AWS Cognito

| Cognito concept | OAuth/OIDC concept |
|---|---|
| **User pool** | एक user directory **और साथ में** एक OAuth 2.0 authorization server और OIDC provider। Issuer: `https://cognito-idp.<region>.amazonaws.com/<userPoolId>` |
| **App client** | एक OAuth client (client ID, optional secret, allowed flows, scopes, callback URLs) |
| **Hosted UI** (इसका नया version **managed login** कहलाता है) | Cognito के तैयार login pages, जो आपके Cognito domain पर standard `/oauth2/authorize`, `/oauth2/token`, `/oauth2/userInfo` और `/logout` endpoints के पीछे serve होते हैं |
| **ID token** | OIDC ID token (JWT, `token_use: "id"`, `aud` = app client ID) |
| **Access token** | OAuth access token (JWT, `token_use: "access"`, `scope`, `client_id`, `cognito:groups`, और ध्यान देने वाली बात, **कोई `aud` claim नहीं**) |
| **Refresh token** | आपके लिए opaque। नए ID और access tokens पाने के लिए `/oauth2/token` पर (या SDK के ज़रिए) इस्तेमाल होता है |
| **Federated identity providers** | User pool ख़ुद login को Google, Facebook, या किसी भी SAML या OIDC IdP को delegate कर सकता है। तब Cognito उस IdP का *client* होता है और आपके app को फिर भी *अपने* tokens issue करता है |
| **Identity pool** (एक अलग service) | ये user login **नहीं** है। ये user-pool token (या Google, या SAML) के बदले **temporary AWS credentials** देता है (STS के ज़रिए IAM role), ताकि client सीधे S3 जैसी AWS services call कर सके। ये AWS के लिए authorization है, authentication नहीं |

एक बारीकी जिसे ईमानदारी से check करना है: अगर Tern frontend ने Amplify का `signIn(username, password)` इस्तेमाल किया था, तो वो OAuth redirect की जगह Cognito की अपनी API call करता है (आम तौर पर SRP protocol के साथ, ताकि password plain form में न जाए)। जो tokens वापस आते हैं वो फिर भी OIDC जैसे ID, access और refresh tokens होते हैं, और backend उन्हें उसी तरह validate करता है। अगर Hosted UI redirect इस्तेमाल हुआ था, तो वो authorization code flow है, और सही तरीके से किया जाए तो PKCE के साथ।

:::yourwork[Claim करने से पहले verify करें]
- **Tern:** frontend का auth config खोलिए। क्या वो Amplify `signIn` (native, SRP) था या Hosted UI redirect (`/oauth2/authorize`)? Backend कौन सा token accept करता था, ID या access? क्या API Gateway Cognito या JWT authorizer इस्तेमाल करता था, या कोई Lambda ख़ुद tokens verify करता था? Check कीजिए कि क्या वो `token_use` और `client_id` validate करता था। आपका "access, refresh और session token flows पर काम किया" वाला claim इन्हीं details पर टिका है।
- **Conciselabs:** क्या Google Sign-In GIS button था (ID token backend को post होता था) या server-side code flow (Auth.js या Passport)? Google का token verify करने के बाद backend ने क्या किया: अपना JWT issue किया, या server session बनाया? Logout कैसे काम करता था: सिर्फ़ अपना session clear करना, या Google पर revoke भी करना?
- **Saturday build (W4):** ऊपर के snippets इस्तेमाल करके Google के साथ code + PKCE flow हाथ से implement कीजिए। उसके बाद आप इसे कभी नहीं भूलेंगे।
:::

## SSO और SAML

**Single Sign-On (SSO):** एक identity provider पर एक बार login करो और दोबारा login किए बिना कई apps access करो। Trick सीधी है। IdP **अपनी session cookie** रखता है। जब app #2 आपको IdP पर redirect करता है, तो IdP देखता है कि आप पहले से logged in हैं और तुरंत एक नए code या assertion के साथ वापस redirect कर देता है। आपको login screen दिखती ही नहीं।

```mermaid
flowchart LR
    U["Employee browser"] -->|"1. visit"| A["App A (SP / client)"]
    A -->|"2. redirect"| I["Identity provider (Okta, Entra ID, Google)"]
    I -->|"3. login once, IdP session cookie set"| U
    U -->|"4. visit"| B["App B"]
    B -->|"5. redirect"| I
    I -->|"6. already logged in, redirect back immediately"| B
```

**SAML 2.0** (2005) पुराना enterprise SSO protocol है:

- **IdP** (identity provider: Okta, Microsoft Entra ID, ADFS) और **SP** (service provider: वो app जिसमें login हो रहा है)।
- IdP एक **SAML assertion** issue करता है: XML-DSig से signed एक XML document, जो बताता है कि user कौन है, साथ में attributes (email, groups)।
- इसे browser लेकर जाता है: IdP एक auto-submit होने वाला HTML form लौटाता है जो assertion को SP के **ACS (Assertion Consumer Service) URL** पर POST करता है।
- Configuration **metadata XML** (entity IDs, certificates, URLs) exchange करके होता है।
- **SP-initiated** login (user app से शुरू करता है) **IdP-initiated** (user Okta dashboard में किसी tile पर click करता है) से ज़्यादा safe है, क्योंकि बिन माँगे आए assertion के पास bind करने के लिए कोई request नहीं होती।

| | SAML 2.0 | OpenID Connect |
|---|---|---|
| Format | XML assertions, XML signatures | JSON, JWT |
| किसके लिए बना | Browser web SSO | Web, SPAs, mobile, APIs, CLIs |
| API authorization | नहीं: सिर्फ़ authentication और attributes | हाँ: ये OAuth access tokens पर चलता है |
| आम users | B2B SaaS में enterprise workforce SSO ("Enterprise SSO" checkbox) | Consumer login, modern apps, Cognito, Auth0, Google |
| दिक्कतें | XML signature-wrapping bugs, बहुत verbose, mobile पर awkward | ज़्यादा simple। गलतियाँ आम तौर पर validation steps छोड़ने में होती हैं |

**Enterprises SAML कब इस्तेमाल करती हैं?** जब corporate IT team employees का access Okta या Entra ID में centralize करती है और हर SaaS vendor से इसे support करने की माँग करती है। अगर आप B2B SaaS बेचते हैं, तो बड़े customers SAML SSO माँगेंगे। आम तौर पर आप इसे Cognito, Auth0 या WorkOS को delegate कर देते हैं, जो customer के IdP से SAML में और आपके app से OIDC में बात करते हैं।

::video{id="O1cRJWYF-g4" title="What Is Single Sign-on (SSO)? How It Works — ByteByteGo"}

## 90 seconds का जवाब: "आपने कौन सा auth protocol इस्तेमाल किया?"

:::interview[आपने कौन सा auth protocol इस्तेमाल किया?]
"OAuth 2.0, उसके ऊपर OpenID Connect के साथ। Tern में AWS Cognito के ज़रिए; Conciselabs में Google Sign-In के ज़रिए। JWT वो token format है जो ये protocols इस्तेमाल करते हैं, ख़ुद protocol नहीं।

Tern में Cognito user pool हमारा authorization server और OIDC provider था। User Cognito के ज़रिए sign in करता था *(बताइए कौन सा: authorization code flow और PKCE के साथ hosted login, या Amplify का SRP sign-in)* और उसे तीन tokens मिलते थे। ID token एक JWT है जो frontend के लिए बताता है कि user कौन है। Access token scopes वाला एक short-lived JWT है, जिसे backend Cognito के JWKS से validate करता था: signature, issuer, expiry, token_use और client ID। Refresh token से चुपचाप नए tokens लिए जाते हैं। मैंने उस refresh और session flow पर काम किया, *(एक concrete detail: जैसे expiry से पहले refresh करना ताकि लंबे interviews बीच में न कटें)*।

Conciselabs में Google OpenID provider था। Backend Google का ID token verify करता था (signature, audience हमारे client ID के बराबर, issuer, expiry), user को `sub` claim से key करता था, और फिर अपना session issue करता था।

अगर मैं इसे दोबारा बनाऊँ तो backend-for-frontend से tokens को browser से बाहर रखूँगा, और reuse detection के साथ refresh tokens rotate करूँगा।"
:::

:::tip
वो version practise कीजिए जो **आपके code के लिए सच है**। एक verified concrete detail तीन generic details से बेहतर है।
:::

## खुद को जाँचें

:::question[क्या OAuth 2.0 एक authentication protocol है?]
नहीं। OAuth 2.0 एक delegated **authorization** protocol है: ये client को user की तरफ़ से API call करने के लिए scoped, revocable access token लेने देता है। Client को ये बताना कि user कौन है, इसे OAuth standardize नहीं करता। OpenID Connect इसे ऊपर से जोड़ता है, `openid` scope, ID token, UserInfo endpoint और discovery के साथ।
:::

:::question["Sign in with Google" का example लेकर चारों OAuth roles बताइए।]
Resource owner user है। Client मेरा web app है। Authorization server Google की accounts और token service है, जो user को authenticate करती है, consent लेती है और tokens issue करती है। Resource server वो API है जो access token accept करती है, जैसे Google की UserInfo या Calendar API।
:::

:::question[PKCE के साथ authorization code flow समझाइए।]
Client एक random code_verifier बनाता है और authorize redirect पर उसका SHA-256 hash (code_challenge) भेजता है, साथ में client_id, redirect_uri, scope, state और nonce। User login करके consent देता है, और AS एक one-time code और state के साथ वापस redirect करता है। Client state check करता है, फिर back channel पर code और original code_verifier को token endpoint पर POST करता है। AS check करता है कि hash match हो रहा है और access, ID और refresh tokens लौटाता है। Client ID token validate करता है और अपना session बनाता है।
:::

:::question[PKCE कौन सी problem solve करता है?]
Authorization code interception। Code browser से होकर जाता है और उसी redirect scheme वाले malicious app, logs या extensions से leak हो सकता है। Public clients के पास कोई secret नहीं होता, तो जिसके पास भी code है वो उसे redeem कर सकता है। PKCE के साथ front channel पर सिर्फ़ hash जाता है, और redeem करने के लिए original verifier चाहिए, जो client से कभी बाहर गया ही नहीं। अब इसे सभी clients के लिए recommend किया जाता है।
:::

:::question[state और nonce में क्या फ़र्क है?]
`state` एक OAuth parameter है जो redirect URL में वापस echo होता है। ये callback को CSRF और login-swapping से बचाता है। `nonce` एक OIDC parameter है जिसे authorization server signed ID token के अंदर embed करता है। ये किसी दूसरे session के ID token के replay से बचाता है। दोनों को flow की शुरुआत में stored values से check कीजिए।
:::

:::question[ID token बनाम access token?]
ID token client के लिए addressed एक OIDC JWT है। ये साबित करता है कि किसने authenticate किया, और client इसे login के समय एक बार validate करता है। Access token resource server के लिए addressed एक OAuth credential है। इसमें scopes होते हैं, ये opaque हो सकता है, और APIs को Bearer token के रूप में भेजा जाता है। APIs को कभी ID tokens मत भेजिए, और access token को कभी login का सबूत मत मानिए।
:::

:::question[Implicit और password grants deprecated क्यों हुए?]
Implicit tokens को सीधे URL fragment में लौटाता था, जिससे वो history, Referer headers और extensions के सामने expose हो जाते थे, और कोई client binding नहीं थी। अब Code + PKCE browsers में चलता है, इसलिए उसने Implicit की जगह ले ली। Password grant में app को user का password handle करना पड़ता है, जिससे delegation का मतलब ख़त्म हो जाता है, MFA और federation block हो जाते हैं, और phishing वाली आदत बनती है।
:::

:::question[Client Credentials grant आप कब इस्तेमाल करेंगे?]
बिना user वाली machine-to-machine calls के लिए: cron job, एक backend service जो दूसरी service call करती है, या data pipeline। Client अपने secret (या private-key JWT) से authenticate करता है और उसे उतने scope वाला access token मिलता है जितना वो service कर सकती है। इसमें refresh token नहीं होता; ज़रूरत पड़ने पर ये बस नया access token माँग लेता है।
:::

:::question[Cognito user pools और identity pools में क्या फ़र्क है?]
User pool एक user directory है, साथ में OAuth 2.0 और OIDC provider भी: ये users को sign in कराता है (सीधे या Google या SAML से federated) और ID, access और refresh tokens issue करता है। Identity pool ऐसे token के बदले IAM role के ज़रिए temporary AWS credentials देता है, ताकि client सीधे S3 जैसी AWS services call कर सके। User pools आपके app के लिए authentication संभालते हैं; identity pools AWS के लिए authorization संभालते हैं।
:::

:::question[SAML बनाम OIDC: enterprise SAML कब इस्तेमाल करेगी?]
SAML एक IdP (Okta, Entra ID, ADFS) और service provider के बीच पुराना XML-based SSO protocol है, जो मुख्य रूप से browser-based workforce SSO के लिए है। Enterprises इसे तब ज़रूरी करती हैं जब IT employees का access centralize करता है और हर SaaS tool के लिए SSO mandatory कर देता है। OIDC JSON/JWT-based है, mobile और SPAs के लिए काम करता है, और API access के लिए OAuth के साथ जुड़ता है, इसलिए नए apps इसे पसंद करते हैं और enterprise customers से SAML में बात करने के लिए किसी broker का इस्तेमाल करते हैं।
:::

## बोलकर बताइए

1. 90 seconds वाला "आपने कौन सा auth protocol इस्तेमाल किया?" जवाब दीजिए, उन details के साथ जो आपने अपने code में verify कीं।
2. Authorization code + PKCE sequence को याद से draw कीजिए और हर arrow को narrate कीजिए, ये भी बताते हुए कि वो किस channel पर जाता है।
3. किसी दोस्त को समझाइए कि "Sign in with Google" को सिर्फ़ OAuth नहीं, बल्कि OpenID Connect की ज़रूरत क्यों है।
