# Mobile React Native, PR 4a: Gmail sign-in - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a person add a Gmail account on the iPhone with the system Google sign-in sheet (ASWebAuthenticationSession, PKCE, an iOS OAuth client without a client secret), after which the account syncs and sends over IMAP and SMTP with XOAUTH2 and refreshes its tokens exactly as desktop does.

**Architecture:** The sign-in runs through the same core path as desktop local mode: the app invokes `oauth.google.authorize` (`{ mode: 'local' }`), and the core's `GoogleOAuthCoordinator` (`@relay/local-runtime`) calls a `GoogleAuthorizer` and then `EngineGoogleAccountConnector`, which exchanges the code with mail-core's `exchangeGoogleCode` and creates the account with `AccountService.createOAuth`. On mobile the authorizer is `MobileGoogleAuthorizer` in `@relay/mobile-core`: it builds PKCE, state and the auth URL with mail-core (`createPkcePair`, `createOAuthState`, `buildGoogleAuthUrl`) inside the worker and asks the React Native side to show the sheet through a new platform call `oauth.browse`. The worker runtime has no `fetch`, so mail-core's Google token requests go through a new `TokenTransport` port: desktop and server keep a `fetch` implementation, the mobile core uses `RemoteTokenTransport`, which sends the form to the React Native side as the platform call `oauth.token`, where `FetchTokenEndpoint` posts it only to the configured token endpoint. The client ID comes from the build environment through `app.config.ts` `extra.googleOAuth`, validated with zod; without it the app runs and the Google button answers that sign-in is not configured.

**Tech Stack:** Everything from PR 2a to 3c, plus expo-web-browser (the Expo SDK 58 version that `npx expo install expo-web-browser` selects, pinned exactly, at least two weeks old; it is the ASWebAuthenticationSession module that expo-auth-session wraps). Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library in the app, GreenMail 2.1.15 (XOAUTH2 accepts the user's password as the access token), Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Ciele": Gmail without a Relay server; "Účty a prihlásenie": ASWebAuthenticationSession, PKCE, an iOS client without a client secret, tokens and refresh by mail-core XOAUTH2 as on desktop, secrets only in the Keychain, the owner creates the iOS client in the desktop's Google Cloud project; "Obrazovky": first launch offers Gmail or another e-mail; "Poradie práce" step 4). Depends on PR 3c (#182) being merged; earlier Rulings apply. PR 4b (`2026-12-08-mobile-react-native-pr4b-gmail-relogin-background-sync.md`) builds on this plan; PR 4c (`2026-12-08-mobile-react-native-pr4c-remove-capacitor-app.md`) is last.

## Owner prerequisites

All tasks run without them; only a real sign-in on the owner's iPhone needs them.

1. In the Google Cloud project that holds the desktop OAuth client, create an OAuth client ID of type **iOS** with bundle ID `sk.relay.mobile` (no App Store ID or Team ID needed). Google shows the client ID `<number>-<hash>.apps.googleusercontent.com` and the iOS URL scheme `com.googleusercontent.apps.<number>-<hash>`; there is no client secret. The app uses the redirect URI `com.googleusercontent.apps.<number>-<hash>:/oauth2redirect`, which needs no registration in Google Cloud.
2. The OAuth consent screen already lists `https://mail.google.com/`, `openid` and `email` for desktop. While its publishing status is Testing, the owner's Google account must be a test user, and Google expires refresh tokens after 7 days (PR 4b adds `Prihlásiť sa znova` for that case).
3. Put `RELAY_GOOGLE_IOS_CLIENT_ID=<client id>` into `apps/mobile-native/.env.local` (gitignored, loaded by Expo when it evaluates `app.config.ts`) or the shell environment, then prebuild and build the app for the device.
4. Checked only on the owner's iPhone (listed in the PR): the iOS alert `„Relay" chce na prihlásenie použiť „google.com"`, the real Google consent with the restricted Gmail scope, leaving for a 2-step verification app and coming back, the first Gmail sync, sending a mail through `smtp.gmail.com`, archiving, and a restart that keeps the account.

## Global Constraints

- Desktop and server behavior does not change: callers that passed a `fetch` function to mail-core's Google token code wrap it with `fetchTokenTransport(fetchFn)`; desktop `oauth.google.*` handlers move to `@relay/local-runtime` unchanged; existing desktop, server, mail-core and local-runtime tests pass with unchanged expectations.
- iOS only. Slovak copy with diacritics, informal "ty", no em or en dash; exact strings are in the tasks.
- No comments, guard clauses, never `else`, no `any`, files under 150 lines (hard limit 300), persistence only through repositories, secrets only through the `SecretStore` port (Keychain on the phone, never SQLite or files).
- Every external input is zod validated: the app config extra and the OAuth redirect with schemas from `@relay/shared`, platform calls and their results with the `@relay/mobile-core` protocol schemas (the existing pattern for channel messages), Google token responses with mail-core's existing `GoogleTokenResponseSchema` (shared with desktop and server, not duplicated).
- No hardcoded Google client ID. Production reads `RELAY_GOOGLE_IOS_CLIENT_ID`; the e2e variant uses the fixed test value `000000000000-relaye2e.apps.googleusercontent.com` with loopback test endpoints that only the e2e bundle honours.
- Worker rules from earlier PRs: nothing throws out of a worklet; every platform call is validated on both sides.
- Tests use real collaborators: the real core in process (better-sqlite3 in packages, `node:sqlite` shaped as op-sqlite in the app), GreenMail, the real `SocketHost`. Only true boundaries are stubbed: Google's auth and token endpoints (the `startGoogleSignInStub` HTTP stub in `@relay/config/test-infra`), the ASWebAuthenticationSession sheet (`followAuthRedirect`, which follows the stub's redirect like the sheet does), and the `expo-web-browser` native module. Gmail hosts are routed to GreenMail by `DevRoutes`, so no test opens a connection to Google. Never `throw` in tests.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. No production builds.
- Simulator E2E is headless: build with `xcodebuild` and install with `xcrun simctl install`, never `expo run:ios`, never open Simulator or DeviceHub, Metro on port 8090, no React Native DevTools (see `apps/mobile-native/e2e/README.md`).
- Each task is committed after the per-task spec and quality review of subagent-driven development. The CodeRabbit and gpt-6.2-sol gate in Task A6 runs before the last commit and the PR.
- Out of scope: re-sign-in of a Gmail account and background sync (PR 4b), Google Calendar, Outlook OAuth, revoking tokens at Google, Android.
- Branch `feat/mobile-native-gmail-sign-in` from `main`. Conventional commits without any AI attribution and without `Co-Authored-By`.

## Rulings

- **expo-web-browser, not expo-auth-session.** `WebBrowser.openAuthSessionAsync(url, redirectUri, { preferEphemeralSession })` is the ASWebAuthenticationSession call that expo-auth-session wraps. PKCE, state and the auth URL already live in mail-core and run in the worker like on desktop; expo-auth-session would add a second PKCE and URL builder.
- **Redirect URI** `com.googleusercontent.apps.<client id without .apps.googleusercontent.com>:/oauth2redirect` (`googleIosRedirectUri`). The scheme is not added to `CFBundleURLTypes`: ASWebAuthenticationSession receives the callback itself, so no other app or link can deliver a code to Relay.
- **Session kind.** Production uses the shared session (`preferEphemeralSession: false`): iOS asks for permission and the sheet can reuse the Google login from Safari. The e2e variant uses an ephemeral session, which skips the system alert, so the Maestro flow stays headless. This production default waits for the owner's confirmation (an ephemeral session shares no cookies with Safari but always asks for the Google password); switching it is the one value `ephemeralSession: false` in `googleSignInConfig`.
- **No token revocation at Google.** Removing a Gmail account deletes its Keychain entry (PR 3c) and does not call Google's revoke endpoint, the same as desktop; the owner may ask for it later.
- **Token requests leave the worker through the app.** `oauth.token` carries only the form for the configured token endpoint (`https://oauth2.googleapis.com/token`, or the e2e loopback stub); `FetchTokenEndpoint` refuses any other URL without a request, answers within 12 s (`TOKEN_REQUEST_TIMEOUT_MS`, below the 15 s platform call deadline) and maps a network failure to `ProviderError('Google token request failed: ENETUNREACH')` and a timeout to `... ETIMEDOUT`, so PR 4b can classify them as offline. `oauth.browse` checks that the URL starts with the configured auth endpoint and the redirect equals the configured redirect URI.
- **Sign-in timeout** `GOOGLE_SIGN_IN_TIMEOUT_MS = 300_000` (desktop's loopback flow uses the same five minutes). `PlatformCalls.call` takes a per-call `timeoutMs`; when the timeout passes or `oauth.google.cancel` aborts the flight, the authorizer posts `oauth.dismiss` and the flow ends as cancelled. `ExpoAuthBrowser` runs browse and dismiss one after another, so a dismiss of an older flight never closes a newer sheet.
- **Cancel is silent.** `GOOGLE_SIGN_IN_CANCELLED = 'Prihlásenie cez Google bolo zrušené'` moves to `@relay/shared`; `OAuthCancelledError` (`@relay/local-runtime`) carries it, the coordinator and the connector throw it where they throw that text today, and the app shows nothing for it. Desktop shows the same text as before.
- **Verification.** The mobile core keeps `verifyGoogleAccounts` at its default `true`: a new Gmail account must log in over IMAP and SMTP before it is saved, as on desktop.
- **Scopes.** The app sends `{ mode: 'local' }` without `calendar`, so Google is asked for `https://mail.google.com/ openid email` only.
- **Not configured.** Without `extra.googleOAuth` the Google button stays visible and answers `Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.` (`GoogleSignInNotConfiguredError`, code `validation_failed`); nothing is sent to the platform.
- **Test routing.** `DevRoutes` in `@relay/react-native-node` rewrites a connect target (host, port and TLS servername) before the trust pin lookup, only to loopback targets; the e2e variant routes `imap.gmail.com:993` and `smtp.gmail.com:465` to GreenMail (3993, 3465) through `extra.e2eRoutes`, honoured only by the e2e bundle id like `e2eTrust`. Account settings stay the real Gmail ones, so tests exercise the production configuration.

## Review Focus

- The person closes the sheet, taps the Google button twice, or leaves for a 2-step verification app and returns: a closed sheet shows no message and creates nothing, only one sheet and one token exchange happen, and returning finishes the sign-in (Task A3 `answers cancelled when the sheet is closed`, `dismisses the sheet when the sign-in is cancelled`; Task A5 `starts one sign-in on a double tap`, `stays on Welcome without a message when the sheet is closed`; the app switch is an owner device check).
- A redirect with a wrong state, an `error` parameter, no code, or another scheme or path: refused with a Slovak message before any token request, no account (Task A3 `refuses a redirect with a wrong state`, `refuses a denied consent`, `refuses a redirect to another address`; `google-redirect.test.ts`).
- Signing in with a Gmail address that is already added: `Tento účet už máš pridaný.`, the existing account and its Keychain entry stay unchanged (Task A3 `refuses a second account with the same address`, Task A5 `refuses a Gmail account that is already added`).
- Tokens never reach SQLite, logs or an unexpected URL: credentials are stored only in the secret store, the token request goes only to the configured endpoint, and no `client_secret` is sent (Task A3 `signs in with Google and syncs the Gmail account over XOAUTH2`, Task A4 `refuses another endpoint without a request`, Task A5 `signs in with Google and shows the Gmail inbox`).
- An expired access token after a restart or during a long session: the next sync refreshes it through `oauth.token`, stores the new token compare-and-set, and keeps working in both core transports (Task A3 `refreshes an expired token through the app`, Task A5 `keeps the account after a restart`, Task A6 E2E in both modes).

---

## Task A1: Token transport in mail-core and Google sign-in handlers in local-runtime

**Files:**

- Create: `packages/mail-core/src/auth/google/token-transport.ts`, `packages/shared/src/domain/google-sign-in.ts` (exported from `packages/shared/src/domain/index.ts`)
- Modify: `packages/mail-core/src/auth/google/google-token-endpoint.ts`, `exchange-google-code.ts`, `google-oauth-token-refresher.ts`, `packages/mail-core/src/index.ts`
- Modify: `packages/local-runtime/src/oauth/lazy-google-token-refresher.ts`, `src/oauth/oauth-errors.ts`, `src/oauth/google-oauth-coordinator.ts`, `src/composition/google-account-connector.ts`, `src/composition/mail-adapters.ts`, `src/composition/local-core-input.ts`, `src/composition/local-core.ts`, `src/composition/local-engine-services.ts`
- Move (`git mv`): `apps/desktop/src/main/handlers/oauth-handlers.ts` -> `packages/local-runtime/src/handlers/oauth-handlers.ts` (exported from `packages/local-runtime/src/ipc/index.ts`); modify `apps/desktop/src/main/composition/compose-ipc.ts` (import from `@relay/local-runtime/ipc`), `apps/desktop/src/main/composition/google-calendar-adapters.ts` (wraps its `fetch` with `fetchTokenTransport`); `apps/server` call sites that pass a fetch function, if any (`grep -rn "fetch" apps/server/src/mail/google-code-exchanger.ts apps/server/src/mail/oauth-token-provider.factory.ts`)
- Test: `packages/mail-core/test/auth/token-transport.test.ts`, `packages/local-runtime/test/composition/local-core-google.test.ts`, `packages/local-runtime/test/ipc/oauth-handlers.test.ts`

**Interfaces:**

- Produces (mail-core): `interface TokenHttpResponse { readonly status: number; readonly body: unknown }`; `interface TokenTransport { postForm(url: string, form: Readonly<Record<string, string>>): Promise<TokenHttpResponse> }`; `fetchTokenTransport(fetchFn: FetchFunction = fetch, timeoutMs = 15_000): TokenTransport` (today's request: POST, `application/x-www-form-urlencoded`, `accept: application/json`, `AbortSignal.timeout(timeoutMs)`, body `null` when the answer is not JSON; fetch errors propagate as today). `requestGoogleToken(config, grant, transport: TokenTransport = fetchTokenTransport())` keeps its status, error and schema handling. `ExchangeGoogleCodeInput.transport?: TokenTransport` replaces `fetch?`. `new GoogleOAuthTokenRefresher(config, clock, transport: TokenTransport = fetchTokenTransport())`.
- Produces (shared): `GOOGLE_SIGN_IN_CANCELLED = 'Prihlásenie cez Google bolo zrušené'`; `GoogleIosClientIdSchema = z.string().regex(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/)`; `googleIosRedirectUri(clientId: string): string`; `OAuthRedirectParamsSchema` (a union of `{ code: non-empty, state: non-empty }` and `{ error: non-empty, state?: string }`); `MobileGoogleConfigSchema = z.object({ clientId: GoogleIosClientIdSchema, redirectUri: z.string().min(1), authEndpoint: z.url().optional(), tokenEndpoint: z.url().optional(), ephemeralSession: z.boolean() })` and its type `MobileGoogleConfig`.
- Produces (local-runtime): `LocalCoreInput.tokenTransport?: TokenTransport` (default `fetchTokenTransport()`), used by `LazyGoogleTokenRefresher(configSource, clock, transport)` and by `EngineGoogleAccountConnector` (`GoogleAccountConnectorOptions.tokenTransport?`); `class OAuthCancelledError extends OAuthFlowError` with `GOOGLE_SIGN_IN_CANCELLED`; `createOAuthHandlers(coordinator: GoogleOAuthCoordinator): IpcInvokeHandlers` (moved unchanged).

- [ ] **Step 1: Write the failing tests**
  - `token-transport.test.ts` (mail-core, the existing `test/support/google-token-stub.ts`): `posts the form and answers the status and body` (the stub records `grant_type=refresh_token` and the answer is `{ status: 200, body: { access_token: ... } }`); `answers a null body for a non JSON reply` (stub status 502 with text).
  - `local-core-google.test.ts` (local-runtime `local-core-harness`, a `googleAuthorizer` that returns a fixed grant as the browser stand-in, a `tokenTransport` that answers like Google and records every form, `verifyGoogleAccounts: false`): `creates a Gmail account with the given token transport` (`oauth.google.authorize { mode: 'local' }` answers the account; the recorded form has `grant_type=authorization_code`, the grant's `code_verifier` and `redirect_uri`; the vault holds `{ kind: 'oauth', refreshToken }`); `refreshes through the given token transport` (stored credentials expired: `LazyGoogleTokenRefresher` built by the core sends `grant_type=refresh_token` through the transport, never through `fetch`); `rejects with the cancelled text when the flight is cancelled` (`oauth.google.cancel` during authorize: the rejection message equals `GOOGLE_SIGN_IN_CANCELLED`, no form recorded).
  - `oauth-handlers.test.ts`: `serves oauth.google.authorize and oauth.google.cancel` (through `IpcInvokeRouter`; malformed input answers `validation_failed`).
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- token-transport` and `pnpm --filter @relay/local-runtime test -- local-core-google oauth-handlers`. Expected: FAIL.
- [ ] **Step 3: Implement** the transport, the shared values, the local core option, the error class and the handler move.
- [ ] **Step 4: Run** `pnpm test:infra:up`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/server test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS with unchanged expectations.
- [ ] **Step 5: Commit** `refactor: send Google token requests through a transport port`

## Task A2: Dev routes in the socket host

**Files:**

- Create: `packages/react-native-node/src/sockets/dev-routes.ts`
- Modify: `packages/react-native-node/src/sockets/socket-host.ts` (constructor takes `routes: DevRoutes = NO_DEV_ROUTES` after `trust`; the route is applied to host, port and `servername` before `trust.pinFor`), `src/sockets/index.ts`
- Test: `packages/react-native-node/test/sockets/dev-routes.test.ts`

**Interfaces:**

- Produces: `interface DevRoute { readonly from: { host: string; port: number }; readonly to: { host: string; port: number } }`; `interface DevRoutes { routeFor(host: string, port: number): { host: string; port: number } }`; `NO_DEV_ROUTES`; `createDevRoutes(routes: readonly DevRoute[]): DevRoutes` (zod: `to.host` must pass `isLoopbackHost`, `from.host` must not, ports 1 to 65535, one route per `from`; host match ignores case).

- [ ] **Step 1: Write the failing tests** `dev-routes.test.ts`: `connects a routed host to its loopback target with the pinned certificate` (a `SocketHost` over `nodeRawSocketFactory`, routes `imap.gmail.com:993 -> 127.0.0.1:3993`, the GreenMail pin for 3993: a TLS connect to `imap.gmail.com:993` with servername `imap.gmail.com` reads the GreenMail IMAP greeting); `leaves other hosts alone` (`routeFor('mail.example.sk', 993)` answers the input); `refuses a route to a host that is not loopback`; `refuses two routes for the same host and port`.
- [ ] **Step 2: Run** `pnpm --filter @relay/react-native-node test -- dev-routes`. Expected: FAIL.
- [ ] **Step 3: Implement** `createDevRoutes` and the routing in `SocketHost`.
- [ ] **Step 4: Run** `pnpm --filter @relay/react-native-node test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `test(react-native-node): route test hosts to loopback servers`

## Task A3: Google sign-in in the mobile core

**Files:**

- Create: `packages/mobile-core/src/core/mobile-google-authorizer.ts`, `src/core/google-redirect.ts`, `src/core/mobile-google-client.ts` (`mobileGoogleClient`, `GoogleSignInNotConfiguredError`, `notConfiguredAuthorizer`), `src/core/remote-token-transport.ts`, `src/rn/google-platform.ts` (`AuthBrowser`, `TokenEndpoint`)
- Create: `packages/config/test-infra/google-sign-in-stub.ts` (exported from `test-infra/index.ts`)
- Modify: `packages/mobile-core/src/protocol/platform-call.ts`, `src/core/platform-calls.ts`, `src/core/mobile-core-input.ts`, `src/core/start-core-host.ts` (`CoreHostInput.google?: MobileGoogleConfig`), `src/core/serve-core.ts` (`createOAuthHandlers(core.oauth)`), `src/rn/platform-host.ts`, `src/index.ts`, `test/support/core-host-harness.ts` and `test/support/platform-services.ts` (routes, Google services)
- Test: `packages/mobile-core/test/google-sign-in.greenmail.test.ts`, `test/google-redirect.test.ts`, `test/protocol.test.ts`, `test/platform-host.test.ts`, `packages/react-native-node/test/shims/crypto.test.ts`

**Interfaces:**

- Platform calls (zod in `platform-call.ts`): `{ type: 'oauth.browse'; url: string (URL); redirectUri: string; ephemeral: boolean }` answered by `AuthBrowseResultSchema = { type: 'success'; url: string } | { type: 'cancel' }`; `{ type: 'oauth.dismiss' }`; `{ type: 'oauth.token'; url: string (URL); form: Record<string, string> }` answered by `TokenHttpResponseSchema = { status: int; body: unknown }`.
- `PlatformCalls.call(call: PlatformCall, options?: { readonly timeoutMs?: number }): Promise<unknown>`.
- `PlatformServices` gains `authBrowser: AuthBrowser` (`browse(url, redirectUri, ephemeral): Promise<AuthBrowseResult>`, `dismiss(): Promise<void>`) and `tokenEndpoint: TokenEndpoint` (`post(url, form): Promise<TokenHttpResponse>`).
- `class RemoteTokenTransport implements TokenTransport` (constructor `(calls: PlatformCalls)`; validates the result with `TokenHttpResponseSchema`).
- `class MobileGoogleAuthorizer implements GoogleAuthorizer` (constructor `(config: MobileGoogleConfig, calls: PlatformCalls, timeoutMs = GOOGLE_SIGN_IN_TIMEOUT_MS)`): PKCE and state from mail-core, `buildGoogleAuthUrl` with `config.authEndpoint`, the scopes and login hint from the options; `oauth.browse` with `timeoutMs`; an aborted signal or a timeout posts `oauth.dismiss` and rejects with `OAuthCancelledError`; `cancel` rejects with `OAuthCancelledError`; `success` returns `{ grant: { code: readGoogleRedirect(url, config.redirectUri, state), codeVerifier, redirectUri }, config: await mobileGoogleClient(config).load() }`.
- `readGoogleRedirect(callbackUrl: string, redirectUri: string, expectedState: string): string`: the callback must start with `redirectUri` followed by `?`; params through `OAuthRedirectParamsSchema`; `error` gives `OAuthDeniedError` (`Prístup k pošte v Google účte nebol povolený.`), a wrong or missing state, a missing code or another prefix gives `OAuthRedirectInvalidError` (`Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.`); both extend `OAuthFlowError` and live in `google-redirect.ts`.
- `mobileGoogleClient(config: MobileGoogleConfig | undefined): GoogleClientConfigSource` (`{ clientId, clientSecret: null, tokenEndpoint?, authEndpoint? }`, or a rejection with `GoogleSignInNotConfiguredError`: `validation_failed`, `Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.`).
- `MobileCoreOptions.google?: MobileGoogleConfig`; `mobileCoreInput` sets `googleClient`, `googleAuthorizer` (`MobileGoogleAuthorizer` or `notConfiguredAuthorizer`) and `tokenTransport: new RemoteTokenTransport(deps.calls)`.
- `startGoogleSignInStub(options: { email: string; accessToken: string; port?: number; expiresInSeconds?: number }): Promise<GoogleSignInStub>` (test-infra, `node:http`): `GET /auth` answers 302 to `redirect_uri?code=...&state=<state>` (behavior `approve`, `deny` adds `error=access_denied`, `tamper-state`); `POST /token` answers `authorization_code` with `{ access_token: accessToken, refresh_token, expires_in, token_type, scope, id_token }` (id token email `email`) when `code_verifier` has at least 43 characters, and `refresh_token` with a new access token (still `accessToken`) or `invalid_grant` (`refresh: 'approve' | 'reject'`); records every token form; `authEndpoint`, `tokenEndpoint`, `setBehavior`, `close`. `followAuthRedirect(url: string, redirectUri: string): Promise<{ type: 'success'; url: string } | { type: 'cancel' }>` (a structural type, so `@relay/config` does not depend on `@relay/mobile-core`) does the GET without following redirects and answers `success` with the `Location` when it starts with `redirectUri`, otherwise `cancel`.

- [ ] **Step 1: Write the failing tests**
  - `google-sign-in.greenmail.test.ts` (core host harness over a real core and SQLite, a GreenMail user whose password is the stub's access token and whose address is the stub's email, one delivered mail, routes `imap.gmail.com:993` and `smtp.gmail.com:465` to GreenMail with its pins, `authBrowser` from `followAuthRedirect` that records each browse call, `tokenEndpoint` posting with Node's `fetch`, `google: { clientId: '123-abc.apps.googleusercontent.com', redirectUri: googleIosRedirectUri(...), authEndpoint, tokenEndpoint, ephemeralSession: true }`):
    - `signs in with Google and syncs the Gmail account over XOAUTH2`: `oauth.google.authorize { mode: 'local' }` answers a `gmail` account with the stub's email and `imap.gmail.com:993` settings; after `local.sync.now` the inbox lists the delivered subject; the token form has the client ID, a `code_verifier` of at least 43 characters and the redirect URI and no `client_secret`; the browse call had `ephemeral: true` and a URL at the stub's auth endpoint with `code_challenge_method=S256` and `scope=https://mail.google.com/ openid email`; the secret store holds the credentials and the SQLite file does not contain the refresh token.
    - `refreshes an expired token through the app` (`expiresInSeconds: 1`): a second `local.sync.now` sends `grant_type=refresh_token` through `oauth.token`, succeeds, and the stored credentials have the new expiry.
    - `answers cancelled when the sheet is closed` (browser answers `cancel`: the message equals `GOOGLE_SIGN_IN_CANCELLED`, no token form, no account).
    - `refuses a redirect with a wrong state` (`tamper-state`: `Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.`, no token form).
    - `refuses a denied consent` (`deny`: `Prístup k pošte v Google účte nebol povolený.`).
    - `refuses a redirect to another address` (the browser answers `success` with `sk.relay.mobile:/oauth2redirect?code=x&state=<state>`: the invalid message, no token form).
    - `refuses a second account with the same address` (the second sign-in answers `conflict`; the stored credentials of the first are unchanged).
    - `answers not configured without a Google config` (no `google`: `validation_failed` with the not configured text, no platform call).
    - `dismisses the sheet when the sign-in is cancelled` (a browser that never answers; `oauth.google.cancel`: one `oauth.dismiss` call, the authorize rejects with the cancelled text).
  - `google-redirect.test.ts`: `reads the code for the expected state`, `refuses a wrong state`, `refuses a missing code`, `reports a denied consent`, `refuses another scheme or path`.
  - `protocol.test.ts`: `validates the oauth platform calls and results` (a non-string form value, a missing URL and an unknown browse result type are refused).
  - `platform-host.test.ts`: `answers oauth calls through the app services`.
  - `crypto.test.ts` (react-native-node): `digests sha256 as base64url like node` (the PKCE challenge of a fixed verifier equals `node:crypto`'s).
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/mobile-core test -- google-sign-in google-redirect protocol platform-host`, `pnpm --filter @relay/react-native-node test -- crypto`. Expected: FAIL.
- [ ] **Step 3: Implement** the platform calls, the authorizer, the redirect reader, the client source, the transport, the core options and the handlers.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS (`idempotent-outputs.test.ts` covers the new result schemas).
- [ ] **Step 5: Commit** `feat(mobile-core): sign in with Google through the app`

## Task A4: Google config, auth sheet and token endpoint in the app

**Files:**

- Modify: `apps/mobile-native/package.json` (expo-web-browser), `app.config.ts`, `src/core/mobile-platform.ts` (`routes: DevRoutes`), `src/core/connect-app-side.ts` (passes `platform.routes` to `SocketHost`), `src/session/compose-mobile-client.ts`, `src/core/worker-boot.ts`, `src/core/worker-entry.ts`, `src/core/start-in-process-core.ts`, `test/support/memory-platform.ts` (routes and Google services with refusing defaults: `cancel` and a rejected token post)
- Create: `src/platform/google-sign-in-config.ts`, `src/platform/expo-auth-browser.ts`, `src/platform/fetch-token-endpoint.ts`, `src/platform/dev-routes.ts`, `src/core/core-options.ts` (replaces `e2e-core-options.ts`: `mobileCoreOptions(extra: unknown, bundleIdentifier: string | undefined): MobileCoreOptions` with the history hold and `google`), `packages/shared/src/domain/google-oauth-extra.ts`, `apps/mobile-native/test/support/node-http-post.ts`
- Test: `src/app/__tests__/app-config.test.ts`, `src/platform/__tests__/google-sign-in-config.test.ts`, `src/platform/__tests__/fetch-token-endpoint.test.ts`, `src/platform/__tests__/expo-auth-browser.test.ts`, `src/platform/__tests__/dev-routes.test.ts`, `src/core/__tests__/core-options.test.ts`

**Interfaces:**

- `app.config.ts`: when `RELAY_GOOGLE_IOS_CLIENT_ID` is set, `extra.googleOAuth = { iosClientId }` after `GoogleIosClientIdSchema` (a malformed value fails the config with `RELAY_GOOGLE_IOS_CLIENT_ID is not an iOS OAuth client ID (<number>-<hash>.apps.googleusercontent.com)`); the e2e variant always sets `googleOAuth.iosClientId = '000000000000-relaye2e.apps.googleusercontent.com'`, `e2eGoogle: { authEndpoint: 'http://127.0.0.1:8096/auth', tokenEndpoint: 'http://127.0.0.1:8096/token' }`, `e2eRoutes` for the two Gmail hosts and `ios.infoPlist.NSAppTransportSecurity.NSAllowsLocalNetworking: true`.
- `@relay/shared`: `GoogleOAuthExtraSchema = z.object({ googleOAuth: z.object({ iosClientId: GoogleIosClientIdSchema }) })`, `E2eGoogleExtraSchema` (loopback `http` URLs only).
- `googleSignInConfig(extra: unknown, bundleIdentifier: string | undefined, warn?: (line: string) => void): MobileGoogleConfig | undefined`: the redirect from `googleIosRedirectUri`; `e2eGoogle` endpoints and `ephemeralSession: true` only for `E2E_BUNDLE_IDENTIFIER` (otherwise dropped with a warning, like `devTrust`); production has no endpoints (mail-core defaults) and `ephemeralSession: false`.
- `class ExpoAuthBrowser implements AuthBrowser` (constructor `(config: MobileGoogleConfig, web = expo-web-browser)`): refuses a URL that does not start with the configured auth endpoint (`GOOGLE_AUTH_ENDPOINT` by default) or a different redirect with `validation_failed` and opens nothing; maps `success` with a string `url` to success and every other result type to `cancel` (zod); chains browse and dismiss on one serial queue.
- `type HttpPost = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ status: number; text(): Promise<string> }>`; `class FetchTokenEndpoint implements TokenEndpoint` (constructor `(allowedUrl: string, post: HttpPost = globalThis.fetch, timeoutMs = TOKEN_REQUEST_TIMEOUT_MS)`), behavior as in Rulings.
- `devRoutes(extra: unknown, bundleIdentifier: string | undefined, warn?): DevRoutes` (like `devTrust`).
- `nodeHttpPost: HttpPost` (test support over `node:http`, loopback URLs only).

- [ ] **Step 1: Write the failing tests**
  - `app-config.test.ts`: `reads the Google iOS client ID from the environment` (set: `extra.googleOAuth.iosClientId`; unset: no `googleOAuth`); `refuses a malformed client ID`; `keeps test endpoints, routes and local networking out of production` (production with the variable set has no `e2eGoogle`, `e2eRoutes` or `NSAllowsLocalNetworking`; the e2e variant has all three).
  - `google-sign-in-config.test.ts`: `derives the redirect from the client ID`; `uses Google's endpoints and the shared session in production`; `honours test endpoints only in the e2e build`; `refuses test endpoints that are not loopback`; `has no config without a client ID`.
  - `fetch-token-endpoint.test.ts` (the test-infra stub, `nodeHttpPost`): `posts the form to the allowed endpoint` (status and parsed body); `refuses another endpoint without a request`; `maps an unreachable endpoint to ENETUNREACH` (a closed loopback port); `maps a slow endpoint to ETIMEDOUT` (a server that never answers, `timeoutMs` 50).
  - `expo-auth-browser.test.ts` (the `expo-web-browser` native module stubbed at its module boundary): `opens the auth session with the redirect and the session kind`; `answers cancel for a closed sheet`; `refuses an unexpected URL without opening`; `dismisses before the next sheet opens`.
  - `dev-routes.test.ts`: `routes only in the e2e build`, `ignores malformed routes with a warning`.
  - `core-options.test.ts`: `passes the Google config and the history hold to the core`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- app-config google-sign-in-config fetch-token-endpoint expo-auth-browser dev-routes core-options`. Expected: FAIL.
- [ ] **Step 3: Implement** the config, adapters and wiring for both core transports (the worker boot captures `mobileCoreOptions(...)` like the history hold today).
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS (`worker-import-graph.test.ts` still keeps expo-web-browser out of the worker graph).
- [ ] **Step 5: Commit** `feat(mobile-native): Google sign-in sheet and token endpoint`

## Task A5: Sign-in screens

**Files:**

- Create: `apps/mobile-native/src/features/accounts/google/google-sign-in.ts` (port), `src/features/accounts/google/use-google-sign-in.ts`, `src/features/accounts/google/google-sign-in-problem.ts`, `src/features/accounts/AddAccountChoices.tsx`, `src/features/accounts/finish-account-add.ts` (the post-create navigation extracted from `use-add-account.ts`), `src/session/core-google-sign-in.ts`, `apps/mobile-native/test/support/demo-google-sign-in.ts`
- Modify: `packages/client/src/local/index.ts` (exports `unwrap`), `src/app/app-services.tsx` (`google: GoogleSignIn`), `src/session/compose-mobile-client.ts`, `src/features/welcome/WelcomeScreen.tsx`, `src/features/accounts/AccountsScreen.tsx`, `src/features/accounts/AddAccountScreen.tsx`, `src/features/accounts/use-add-account.ts`, the app test harnesses that build `AppServices` (`grep -rln "undoSendMs" apps/mobile-native/test apps/mobile-native/src`), `e2e/subflows/add-imap-account.yaml` (taps `Pridať IMAP účet` on Účty)
- Test: `src/features/accounts/__tests__/google-sign-in.test.tsx`, `src/features/accounts/__tests__/google-sign-in.greenmail.test.tsx`, `src/features/accounts/__tests__/google-sign-in-problem.test.ts`, `src/app/__tests__/accessibility-accounts.test.tsx` (new states)

**Interfaces:**

- `interface GoogleSignIn { signIn(input: { readonly loginHint?: string }): Promise<MailAccount>; cancel(): Promise<void> }`; `coreGoogleSignIn(bridge: RelayBridge): GoogleSignIn` (invokes `oauth.google.authorize { mode: 'local', loginHint? }`, unwraps with `unwrap` from `packages/client/src/local/unwrap.ts`, which `@relay/client/local` starts exporting, rejects an output that is not `mode: 'local'` with `internal`); `demoGoogleSignIn(client: MailClient): GoogleSignIn` (test support: `client.createAccount({ provider: 'gmail', oauth: { code: 'demo', codeVerifier: null, redirectUri: 'http://127.0.0.1/oauth/demo' } })`, as desktop demo mode does).
- `useGoogleSignIn(origin: AddAccountOrigin): { start(loginHint?: string): void; busy: boolean; problem: string | null }`: one sign-in at a time (a second `start` while busy does nothing); on success invalidates `queryKeys.accounts()` and the thread lists and runs `finishAccountAdd(navigation, origin)`; `problem` from `googleSignInProblem`, announced.
- `googleSignInProblem(error: unknown): string | null`: `null` for `GOOGLE_SIGN_IN_CANCELLED`; `conflict` -> `Tento účet už máš pridaný.`; a `Google token request failed` message -> `Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.`; a `Could not connect to` message -> the first `classifyConnectionError` message, else `Pripojenie ku Gmailu zlyhalo.`; anything else `describeError(error)` (the core's Slovak texts pass through).
- `AddAccountChoices({ origin })`: `Prihlásiť sa cez Google` (primary, `accessibilityState.busy`, shows `Prihlasujem cez Google...` while busy) and `Pridať IMAP účet` (secondary, opens `AddAccount { origin }`); the problem under them with `accessibilityLiveRegion="polite"`.
- Welcome: lead `Prihlás sa cez Google alebo pripoj inú schránku cez IMAP. Nastavenia servera doplníme podľa adresy.` above `AddAccountChoices origin="welcome"`. Účty: `AddAccountChoices origin="accounts"` replaces `Pridať účet`. AddAccount: when `presetFor(email)?.preset.supportsOAuth`, a `Prihlásiť sa cez Google` button under the preset note starts the sign-in with `loginHint` = the typed address.

- [ ] **Step 1: Write the failing tests**
  - `google-sign-in.test.tsx` (demo client with `demoGoogleSignIn`): `offers Google and IMAP on Welcome`; `opens the tabs after signing in from Welcome` (Pošta focused, the Gmail account in the account picker); `returns to Účty after signing in from Účty`; `starts one sign-in on a double tap` (one account created); `offers Google sign-in for a Gmail address in the IMAP form` (typing `jana@gmail.com` shows the button; its sign-in carries the login hint).
  - `google-sign-in.greenmail.test.tsx` (real in-process core, memory platform with `followAuthRedirect`, `FetchTokenEndpoint(stub.tokenEndpoint, nodeHttpPost)`, the Gmail routes, a `node:sqlite` database in a temp file, the core option `google`): `signs in with Google and shows the Gmail inbox` (Welcome, `Prihlásiť sa cez Google`, the inbox shows the delivered subject, Účty lists the address, the memory secret store holds oauth credentials for the account id and the database file does not contain the refresh token); `stays on Welcome without a message when the sheet is closed`; `shows the problem for a denied consent`; `refuses a Gmail account that is already added`; `shows the not configured message without a client ID`; `keeps the account after a restart` (the core is stopped and booted again on the same database and secret store: the inbox loads and a sync succeeds).
  - `google-sign-in-problem.test.ts`: one case per mapping above.
  - `accessibility-accounts.test.tsx`: Welcome, Účty and the AddAccount Gmail hint pass `auditAccessibility`, also in the busy and problem states.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- google-sign-in accessibility-accounts`. Expected: FAIL.
- [ ] **Step 3: Implement** the port, the hook, the choices and the screen changes.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): add a Gmail account with Google sign-in`

## Task A6: Simulator verification, E2E, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/gmail-sign-in.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (`BEFORE_FLOW` of `gmail-sign-in` creates a GreenMail user `gmail-e2e-<random>@gmail.com` whose password is the stub's access token, delivers one mail with a unique subject and starts `startGoogleSignInStub({ port: 8096, ... })`; `flowEnv` passes the address and subject), `e2e/support/e2e-servers.ts`, `e2e/README.md` (the Google stub, the routes, why the e2e sheet is ephemeral), `docs/ARCHITECTURE.md` ("Mobile native": a "Gmail sign-in" subsection with the flow, platform calls `oauth.browse` / `oauth.dismiss` / `oauth.token`, `TokenTransport`, config and redirect, `DevRoutes`; "Mail providers": `TokenTransport`; `local-runtime` line: `createOAuthHandlers`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for expo-web-browser and the config change), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: every flow of PR 2a to 4a passes in both modes; `gmail-sign-in`: clear state, `Prihlásiť sa cez Google`, the ephemeral sheet follows the stub and closes by itself, the inbox shows the seeded subject, Účty lists the Gmail address, a relaunch shows the inbox again.
- [ ] **Step 3: Owner device checks** (written into the PR as an unchecked list, done by the owner after merge): the items of Owner prerequisites point 4.
- [ ] **Step 4: Review gate before the last commit:** `coderabbit review --agent --base main` and `codex exec -m gpt-6.2-sol -s read-only` with a self-contained prompt that has the reviewer read `~/.claude/CLAUDE.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md` and this plan first and check the diff against them and the Review Focus (if CodeRabbit fails, run only the gpt-6.2-sol review and say so in the PR). Read the diff against the same rules. Fix every valid finding, rerun Step 1, keep a list of rejected findings with reasons.
- [ ] **Step 5: Commit** `test(mobile-native): cover Gmail sign-in on the simulator`, **open PR** `feat: Gmail sign-in in the React Native app` with the E2E table, the owner prerequisites and device checklist, then post one PR comment listing every rejected review finding with its reason.
