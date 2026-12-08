# Mobile React Native, PR 4b: Gmail re-sign-in and background sync - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep a Gmail account working on the phone. When Google rejects its refresh token or Gmail rejects its login, the app says so and offers `Prihlásiť sa znova`, which renews the same account's credentials without losing its mail or tasks. A Google configuration problem is shown as such, not as a login the person can fix. An unreachable token endpoint counts as offline. The app also syncs now and then in the background through expo-background-task.

**Architecture:** The engine gets one new use case, `AccountService.reauthorize` (approval needed, Rulings). It probes candidate OAuth credentials on a copy of the account with a fresh id, so the vault entry of the real account cannot answer for them. Then, inside the account's exclusive run, it binds them to the stored Google `subject`, replaces the Keychain entry conditionally and marks the account connected. The mobile OAuth handler from PR 4a accepts an optional `accountId`; the coordinator, built with `reconnect: true` only on mobile, then calls `GoogleAccountConnector.reconnect`. The app classifies failures into recoverable login, configuration and transient. Background sync acquires the core through a UI-independent `session-owner` that `BootGate` also uses. A background launch boots the core suspended and sync-only, runs one `syncNow` under one deadline and ends on Expo's expiration event.

**Tech Stack:** Everything from PR 4a, plus expo-background-task and expo-task-manager (the Expo SDK 58 versions `npx expo install` selects, pinned exactly, at least two weeks old). Tests: Vitest, Jest (jest-expo) + React Native Testing Library, GreenMail 2.1.15, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md`. The relevant sections are:

- "Účty a prihlásenie": tokens and refresh as on desktop.
- "Synchronizácia a práca na pozadí": occasional background sync through `BGAppRefreshTask` with expo-background-task when the system allows it, no notifications.
- "Obrazovky": the list shows the account error with a way to fix it.
- "Čomu sa vyhnúť": engine changes for mobile only as the two listed new use cases.
- "Poradie práce" step 4.

This plan depends on PR 4a (`2026-12-08-mobile-react-native-pr4a-gmail-sign-in.md`) being merged. The Global Constraints and Rulings of PR 4a apply here too.

## Owner prerequisites

- The iOS client and `.env.local` from PR 4a.
- **Pre-merge acceptance on the owner's iPhone** (an unchecked list in the PR; the PR stays open until the owner confirms it):
  1. Revoke Relay at `myaccount.google.com/permissions`, see `Prihlásiť sa znova`, sign in again and see the account sync with its tasks.
  2. Try to sign in again with another Google account and see it refused.
  3. Test the background task with the Debug build. In Účty, the `__DEV__`-only row `Spustiť synchronizáciu na pozadí o 10 s` calls `BackgroundTask.triggerTaskWorkerForTestingAsync()` after 10 s. Before the 10 s pass, lock the phone or switch to another app. The device log (Console.app) must show `relay-background-refresh finished: success` while Relay is in the background, before Relay is opened again. Attach the log excerpt to the PR.

## Global Constraints

- Everything in the Global Constraints of PR 4a applies: copy, code rules, zod, secrets out of logs, tests, every commit green, verification, headless E2E, the review before every commit, PR evidence and commits.
- Desktop and server behavior does not change:
  - Desktop composes `GoogleOAuthCoordinator` with `reconnect: false` and keeps `createOAuthHandlers`, whose schema has no `accountId`. A desktop test proves an `accountId` is refused.
  - `AccountService.reauthorize` is a use case that desktop never calls.
  - Existing tests pass with unchanged expectations.
- IMAP accounts keep `Opraviť heslo` and `FixPassword` exactly as in PR 3c.
- The background task never runs a send, never shows anything and never throws. In its tests the only stubbed boundaries are the native expo-background-task and expo-task-manager modules (memory `BackgroundTaskApi`).
- Out of scope: notifications and push, a background sync schedule set by the user, revoking tokens at Google, Google Calendar.
- Branch `feat/mobile-native-gmail-relogin-background` from `main` after PR 4a.

## Rulings

- **Needs owner approval: the new engine use case `AccountService.reauthorize`.** "Čomu sa vyhnúť" allows two engine changes for mobile (the manual task from a thread and the port that yields the thread during sync). Re-sign-in needs a third, because a Gmail account cannot renew its credentials through `update`: `update` handles passwords only.
- **Needs owner approval: BGProcessingTask, not BGAppRefreshTask.** expo-background-task 58 schedules a `BGProcessingTaskRequest` with `requiresNetworkConnectivity = true` and the identifier `com.expo.modules.backgroundtask.processing`. Its config plugin writes `UIBackgroundModes: [processing]` and that identifier into `BGTaskSchedulerPermittedIdentifiers`. Supporting `BGAppRefreshTask` would take a native module of our own, which goes against the spec's thin glue rule. iOS runs processing tasks less often, mostly while the phone charges. Task B4 records the generated `Info.plist` (`plutil -p`) in the PR and in `docs/ARCHITECTURE.md`.
- **Probe with the candidate only.**
  - `reauthorize` verifies on `probeAccount(account)`, a copy with a fresh `AccountId` and the same settings, the same pattern `transientAccount` uses for `testConnection`.
  - `RefreshingOAuthTokens.latestCredentials` finds no vault entry for that id, so IMAP and SMTP log in with the candidate credentials only.
  - The probe writes nothing. A refresh during the probe has no vault entry to update.
- **Bind to Google's `sub`.**
  - `reconnect` requires a verified identity (PR 4a rules). The engine compares `credentials.subject` with the stored one.
  - A different subject throws `ValidationError(GOOGLE_ACCOUNT_MISMATCH)`. The app shows `Prihlásil si sa iným Google účtom. Prihlás sa účtom {email}.`
  - Stored credentials without a subject (added before PR 4a's binding) accept a candidate whose verified email equals the account address ignoring case, and then store the subject.
  - `login_hint` is the account address, as a hint only.
  - The shared constants `GOOGLE_ACCOUNT_MISMATCH` and `GOOGLE_IDENTITY_UNVERIFIED` live in `@relay/shared` and are mapped to Slovak copy in the app.
- **Commit under the account's run.**
  - After the probe, `reauthorize` runs `runs.exclusive(accountId, ...)` (`ExclusiveAccountRuns`, the queue sync and search ingest use). Inside it, it:
    1. requires the account again (`NotFoundError` if it was removed);
    2. reads the stored credentials and checks the subject;
    3. calls `vault.setIfUnchanged(accountId, candidate, stored)`;
    4. sets `{ status: 'connected', lastError: null }` through `accounts.updateStatus`.
  - If `updateStatus` fails, the stored credentials are restored with `setIfUnchanged(accountId, stored, candidate)` and the error is rethrown.
  - After the run, if the account no longer exists, its secret is deleted. This covers a removal that raced the commit.
  - The signal is checked before the probe, before the run and before `setIfUnchanged`. After `setIfUnchanged` the operation completes.
  - Because a sync of the same account runs in the same queue, it cannot write an old error after the success.
- **`accountId` only on mobile.** `MobileGoogleAuthorizeInputSchema` gains `accountId: AccountIdSchema.optional()`. The coordinator answers `validation_failed` for `accountId` unless it was built with `reconnect: true`, and `reauthorize` answers `validation_failed` for an account that is not `gmail`.
- **Failure classes** (`account-problems.ts`), checked in this order:
  - **Configuration:** `Google token request failed: invalid_client` or `unauthorized_client`. Shown as `Prihlásenie cez Google pre {email} je v tejto verzii aplikácie nesprávne nastavené.` with no action.
  - **Recoverable login:** for a `gmail` account, `Google token request failed: invalid_grant`, or an IMAP or SMTP authentication failure (`AUTHENTICATIONFAILED`, `Invalid credentials`, `535`). The banner keeps `Účet {email} sa nevie prihlásiť.` and offers `Prihlásiť sa znova`.
  - **Transient:** `Google token request failed: ENETUNREACH`, `ETIMEDOUT` or `redirect`. The account joins the offline status like an unreachable IMAP server.
  - Everything else keeps today's classification.
- **Re-sign-in input.** `startRelogin(account)` calls `signIn({ accountId: account.id, loginHint: account.email })`, then `syncNow(account.id)`, and invalidates the accounts and thread lists. It does not navigate. A success shows no toast.
- **One session owner.**
  - `session-owner.ts` holds the only `MobileSession` of the JS runtime. `acquireSession(kind: 'foreground' | 'background')` boots it on first use. `BootGate` and the background task both use it.
  - A foreground acquire after a background boot gets the same core and posts `active`. A background acquire during a foreground session reuses it as is.
  - `defineTask` runs in global scope in `index.ts`, so the task works when iOS launches JavaScript without mounting the root component.
- **Suspended, sync-only background boot.**
  - `RemotePowerEvents` takes an initial state. A background acquire boots with `suspend`, so `startBackgroundWhenActive` does not start background workers or due jobs.
  - The app side skips send recovery and `sendAwarePower` until the first `active` app state. The background run uses only `connection.request` for `accounts.list` and `local.sync.now`.
- **One deadline, no fake cancel.**
  - `BACKGROUND_REFRESH_BUDGET_MS = 25_000` covers acquire, `ready`, `accounts.list` and `local.sync.now`. When it runs out, or when `addExpirationListener` fires, the run stops waiting, keeps the core suspended, logs `relay-background-refresh finished: failed (<reason>)` and resolves `failed`.
  - Partly rejected finding: an engine sync that is already running cannot be cancelled from outside. When iOS suspends the process it ends on dead sockets, is retried on the next sync, and is safe by the sync's idempotent design.
  - Without accounts, the run resolves `success` without a sync.
- **Schedule.** The task `relay-background-refresh` is registered once per install with `minimumInterval: 30` minutes. iOS decides the real times.

## Review Focus

- Google revokes the token, or Gmail rejects the login while the access token is still valid. The banner offers `Prihlásiť sa znova`, never `Opraviť heslo`, and after the sheet the same account syncs again with its tasks intact. Covered by Task B2 `asks to sign in again when Google rejects the token`, `asks to sign in again when Gmail rejects the login` and `signs in again and keeps the account`.
- A revoked old token approves a bad candidate, or a valid old token hides a bad candidate. Both are impossible because the probe uses only the candidate. Covered by Task B1 `verifies the new credentials, not the stored ones` in both directions.
- Re-sign-in with another Google account, the same address under another `sub`, or no verified identity. Each is refused and the stored credentials stay. Covered by Task B1 `refuses a different Google subject`, `refuses an unverified identity` and `binds a legacy account by its verified email`.
- Removal or sync during re-sign-in, or a failing status write. In every case there are no orphan secrets, no half-applied credentials and no old error after success. Covered by Task B1 `deletes the new secret when the account was removed meanwhile`, `restores the old credentials when the status write fails` and `keeps the success when a sync was running`.
- A cold background launch without a mounted root, a slow account list or sync, native expiration, a pending send, or the foreground arriving during the run. Each ends with one core, no send and `failed` within the budget, and the task never throws. Covered by Task B3 and Task B4 tests of the same names.

---

## Task B1: Re-authorize a Gmail account in the engine and the coordinator

**Files:**

- Create: `packages/engine/src/services/accounts/account-reauthorizer.ts`, `packages/engine/src/services/accounts/probe-account.ts`
- Modify: `packages/engine/src/services/accounts/account-service.ts`, `create-account-service.ts` (passes `runs: ExclusiveAccountRuns` from the sync service), `packages/engine/test/support/memory/memory-account-repository.ts` (gains `failUpdateStatus()`)
- Modify: `packages/shared/src/domain/google-sign-in.ts` (`GOOGLE_ACCOUNT_MISMATCH`, `GOOGLE_IDENTITY_UNVERIFIED`, `accountId` in `MobileGoogleAuthorizeInputSchema`), `packages/local-runtime/src/oauth/google-oauth-coordinator.ts` (`reconnect` option), `src/composition/google-account-connector.ts` (`reconnect`), `src/composition/local-core-input.ts`, `apps/desktop/src/main/composition/compose-ipc.ts` (explicit `reconnect: false`)
- Test: `packages/engine/test/services/account-reauthorize.test.ts`, `packages/local-runtime/test/composition/local-core-google-reconnect.greenmail.test.ts`, `packages/local-runtime/test/ipc/oauth-handlers.test.ts`

**Interfaces:**

- `AccountService.reauthorize(userId: UserId, accountId: AccountId, input: { readonly credentials: OAuthCredentials; readonly verify: boolean; readonly signal?: AbortSignal }): Promise<MailAccount>`. It throws `NotFoundError`, `ValidationError` (not `gmail`, `GOOGLE_ACCOUNT_MISMATCH`, `GOOGLE_IDENTITY_UNVERIFIED` when the candidate has no subject) or `ProviderError('Could not connect to <email>: ...')`.
- `probeAccount(account: MailAccount): MailAccount`.
- `GoogleAccountConnector.reconnect(authorization: GoogleAuthorization, accountId: AccountId, signal: AbortSignal): Promise<MailAccount>`.
- `new GoogleOAuthCoordinator(..., options: { readonly reconnect: boolean })`. Local-runtime input `googleReconnect?: boolean` (default `false`); `mobileCoreInput` sets `true`.

- [ ] **Step 1: Write the failing tests**
  - `account-reauthorize.test.ts` (engine, `createTestEngine`, in-memory adapters, a tester that records which credentials it saw):
    - `reauthorizes a Gmail account with new credentials`: the vault holds the candidate, the account is `connected` with `lastError: null`, its threads stay.
    - `verifies the new credentials, not the stored ones`: the tester saw only the candidate, on an account id other than the real one.
    - `keeps the old credentials when the new ones do not connect`.
    - `refuses a different Google subject`.
    - `refuses an unverified identity`.
    - `binds a legacy account by its verified email`: the stored credentials have no subject, the email matches, the subject is stored.
    - `deletes the new secret when the account was removed meanwhile`: the account is removed while the probe waits, then `NotFoundError` and no secret.
    - `restores the old credentials when the status write fails` (`failUpdateStatus`).
    - `keeps the success when a sync was running`: a sync of the account that fails with the old token is queued before the commit, and the account ends `connected`.
    - `stops before the commit when cancelled`.
    - `refuses new credentials for an IMAP account`.
  - `local-core-google-reconnect.greenmail.test.ts` (local-runtime harness with real mail adapters, `ManualTime`, the PR 4a stub, GreenMail; the stub issues distinct access tokens through `issueAccessToken`, which rotates the GreenMail password):
    - `signs in again for an existing Gmail account`: same account id, the vault holds the second refresh token, threads and a manual task stay.
    - `refuses a revoked candidate while the stored token still works`.
    - `accepts a valid candidate while the stored token is revoked`.
    - `refuses a different Google subject for the re-sign-in`.
  - `oauth-handlers.test.ts`:
    - `refuses an account id on desktop`: desktop handlers and a `reconnect: false` coordinator answer `validation_failed`.
    - `routes an account id to reconnect on mobile`.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/engine test -- account-reauthorize`, `pnpm --filter @relay/local-runtime test -- reconnect oauth-handlers`. Expected: FAIL.
- [ ] **Step 3: Implement** the use case, the probe, the coordinator option and the connector path.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/server test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Review and commit** (PR 4a Global Constraints) `feat: sign an existing Gmail account in again`

## Task B2: Gmail problems and `Prihlásiť sa znova` in the app

**Files:**

- Modify: `apps/mobile-native/src/features/accounts/account-problems.ts` (failure classes), `AccountErrorBanner.tsx`, `AccountRow.tsx` (`onFixLogin` replaces `onFixPassword`; the screen decides by provider), `AccountsScreen.tsx`, `google/google-sign-in.ts` (`signIn` input gains `accountId?`), `google/use-google-sign-in.ts` (`startRelogin`), `google/google-sign-in-problem.ts` (mismatch and unverified copy), `src/session/core-google-sign-in.ts`, `apps/mobile-native/test/support/demo-google-sign-in.ts`
- Modify: `packages/config/test-infra/google-sign-in-stub.ts` (`setIdentity({ subject, email })`, `setRefresh('approve' | 'reject')`)
- Test: `src/features/accounts/__tests__/account-problems.test.ts`, `__tests__/account-error-banner.test.tsx`, `__tests__/gmail-relogin.greenmail.test.tsx`, `src/app/__tests__/accessibility-accounts.test.tsx`

**Interfaces:**

- `accountProblemsOf(accounts)` and `isOffline(accounts)` keep their signatures. `failureKindOf(account)` answers `'configuration' | 'login' | 'unreachable' | ...` per the Rulings.
- Banner `copyOf`:
  - Gmail login: `{ message: 'Účet {email} sa nevie prihlásiť.', action: 'Prihlásiť sa znova' }`.
  - Configuration: the configuration message and no action.
  - Otherwise today's copy.
  - The action's problem text shows in the banner row with `accessibilityLiveRegion="polite"`.

- [ ] **Step 1: Write the failing tests**
  - `account-problems.test.ts`:
    - `treats a rejected Google token as a login problem` (`invalid_grant`).
    - `treats a rejected Gmail login as a login problem` (`AUTHENTICATIONFAILED`, no token error).
    - `treats a Google client problem as configuration` (`invalid_client`, `unauthorized_client`).
    - `treats an unreachable Google token endpoint as offline` (`ENETUNREACH`, `ETIMEDOUT`, `redirect`; together with an IMAP account that is online it is a sync problem, as today's rule for mixed accounts says).
  - `account-error-banner.test.tsx` (demo client):
    - `offers Prihlásiť sa znova for a Gmail login problem`.
    - `offers no action for a Google configuration problem`.
    - `keeps Opraviť heslo for an IMAP login problem`.
    - `opens the sign-in from the Účty row of a Gmail account`: `accountId` and `loginHint` are the account's id and address.
  - `gmail-relogin.greenmail.test.tsx` (the PR 4a app GreenMail harness with a controlled clock, an initial `expires_in` of 3600):
    - `asks to sign in again when Google rejects the token`: `setRefresh('reject')`, the clock passes the refresh threshold, pull to refresh; the banner shows `Prihlásiť sa znova` and no `Opraviť heslo`.
    - `asks to sign in again when Gmail rejects the login`: the GreenMail password is rotated without a refresh.
    - `signs in again and keeps the account`: a manual task added before, then tap `Prihlásiť sa znova`. The banner disappears, a mail delivered meanwhile is listed, the account id and the task are unchanged, and the browse URL carried `login_hint` = the address.
    - `refuses another Google account on re-sign-in`: `setIdentity` with another subject; the mismatch copy shows, the banner stays, the credentials are unchanged.
    - `shows offline instead of a login problem when Google cannot be reached`: `pause()` before the threshold. `Offline - zobrazujem uloženú poštu`, no banner. After `resume()` a pull to refresh syncs without a sheet.
  - `accessibility-accounts.test.tsx`: the banner and the Účty row pass `auditAccessibility` in the login and configuration states.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- account-problems account-error-banner gmail-relogin accessibility-accounts`. Expected: FAIL.
- [ ] **Step 3: Implement** the classes, the copy and the relogin path.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Review and commit** `feat(mobile-native): sign a Gmail account in again after Google rejects it`

## Task B3: Session owner and suspended, sync-only boot

This task is a lifecycle checkpoint that can be verified on its own, before any background task wiring.

**Files:**

- Create: `apps/mobile-native/src/session/session-owner.ts`
- Modify: `packages/mobile-core/src/core/core-ports.ts` (`new RemotePowerEvents(initial?: CorePowerEvent)`), `src/core/start-core-host.ts` and `src/core/mobile-core-input.ts` (`initialPower`), `apps/mobile-native/src/core/worker-entry.ts` and `src/core/run-in-process-core.ts` (pass it through), `apps/mobile-native/src/session/compose-mobile-client.ts` (`kind` parameter; send recovery and `sendAwarePower` start on the first `active` state), `src/session/BootGate.tsx` (uses `acquireSession('foreground')`), `src/core/start-worker-core.ts`, `src/core/start-in-process-core.ts`
- Test: `packages/mobile-core/test/suspended-boot.greenmail.test.ts`, `apps/mobile-native/src/session/__tests__/session-owner.test.tsx`

**Interfaces:**

- `acquireSession(kind: 'foreground' | 'background'): MobileSession`; `releaseForTests(): Promise<void>` (test support only).
- `MobileCoreOptions.initialPower?: CorePowerEvent` (default: `resume`, today's behavior).

- [ ] **Step 1: Write the failing tests**
  - `suspended-boot.greenmail.test.ts` (core host harness with GreenMail):
    - `boots suspended without background work`: no due job runs and no live sync starts until `resume`.
    - `syncs on request while suspended`: `local.sync.now` lists a new mail.
    - `starts background work on the first resume`.
  - `session-owner.test.tsx` (memory platform, in-process core):
    - `boots one core for a background acquire without a mounted root`.
    - `reuses the core when the foreground attaches`: `BootGate` renders afterwards, one boot, the inbox shows, `active` is posted.
    - `does not recover sends while booted for the background`: a `pending` journal entry stays `pending` and GreenMail receives nothing, until the first `active` state.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/mobile-core test -- suspended-boot`, `pnpm --filter @relay/mobile-native test -- session-owner`. Expected: FAIL.
- [ ] **Step 3: Implement** the initial power state, the owner and the deferred send start.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Review and commit** `refactor(mobile-native): one session owner with a suspended boot`

## Task B4: Background sync task

**Files:**

- Modify: `apps/mobile-native/package.json` (expo-background-task, expo-task-manager), `app.config.ts` (`'expo-background-task'` in `plugins`), `index.ts` (defines the task in global scope before `registerRootComponent`), `src/session/BootGate.tsx` (registers the task once the core is ready), `src/features/accounts/AccountsScreen.tsx` (the `__DEV__`-only trigger row)
- Create: `src/background/background-task-api.ts`, `src/background/run-background-refresh.ts`, `src/background/background-refresh-task.ts`, `src/background/DevBackgroundTrigger.tsx`, `apps/mobile-native/test/support/memory-background-task-api.ts`
- Test: `src/background/__tests__/background-refresh.greenmail.test.tsx`, `src/background/__tests__/background-refresh-task.test.ts`, `src/app/__tests__/app-config.test.ts`

**Interfaces:**

- `interface BackgroundTaskApi`:
  - `define(name: string, run: () => Promise<'success' | 'failed'>): void`
  - `isRegistered(name: string): Promise<boolean>`
  - `register(name: string, minimumIntervalMinutes: number): Promise<void>`
  - `onExpiration(listener: () => void): () => void`
  - `triggerForTesting(): Promise<boolean>`
- `expoBackgroundTaskApi` maps the result to `BackgroundTaskResult` and catches every native rejection: it logs and never throws.
- `runBackgroundRefresh(input: { readonly acquire: () => MobileSession; readonly api: BackgroundTaskApi; readonly budgetMs: number; readonly log: (line: string) => void }): Promise<'success' | 'failed'>`.
- `BACKGROUND_REFRESH_TASK = 'relay-background-refresh'`, `BACKGROUND_REFRESH_MINUTES = 30`, `BACKGROUND_REFRESH_BUDGET_MS = 25_000`.
- `defineBackgroundRefresh(api)` and `registerBackgroundRefresh(api)`. The second registers only when `isRegistered` answers false.

- [ ] **Step 1: Write the failing tests**
  - `background-refresh.greenmail.test.tsx` (real in-process core with GreenMail, an IMAP account, a fresh session owner per test):
    - `syncs new mail in a background refresh`.
    - `does nothing without accounts`: `success`, no sync event.
    - `fails within the budget when the core never becomes ready`: a platform whose boot never settles, `budgetMs` 200, `failed` within 400 ms.
    - `fails within the budget when the account list hangs`.
    - `fails within the budget when the sync hangs`: GreenMail behind a socket factory that accepts and never answers.
    - `stops at native expiration`: the memory API fires the expiration, the run resolves `failed (expired)` at once, and the core stays suspended.
    - `reports a failed sync without throwing`: the GreenMail password is rotated, and the log line names the failure without the password.
    - `never sends from a background refresh`.
    - `shares the core with a foreground attach during the run`: one boot, both settle, the new mail is listed once.
  - `background-refresh-task.test.ts` (memory API):
    - `defines the task at startup without rendering`: importing `index.ts` defines `relay-background-refresh` before any component renders.
    - `registers the task once with a 30 minute interval`.
    - `maps a failed run to Failed and never rejects`.
  - `app-config.test.ts`: `adds the background task plugin`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- background-refresh app-config`. Expected: FAIL.
- [ ] **Step 3: Implement** the adapter, the runner, the task, the trigger row and the wiring.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS. `worker-import-graph.test.ts` keeps both modules out of the worker graph.
- [ ] **Step 5: Review and commit** `feat(mobile-native): sync now and then in the background`

## Task B5: Simulator flows, verification, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/gmail-relogin.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts`:
  - append `'gmail-relogin'` to `FLOWS`;
  - its `BEFORE_FLOW` creates the user and starts the stub with `control: true` and `expiresInSeconds: 75`;
  - the flow's `finally` closes the stub and deletes the user.
- Modify: `e2e/scripts/google-stub.js` (sets the refresh answer), `packages/config/test-infra/google-sign-in-stub.ts` (`/control` accepts `refresh`), `e2e/README.md`
- Modify: `docs/ARCHITECTURE.md`:
  - "Mobile native": failure classes, re-sign-in, the session owner, the suspended boot, background sync with the request kind, the identifier and the `Info.plist` keys;
  - the accounts use cases: `AccountService.reauthorize`.

- [ ] **Step 1: Write the flow** `gmail-relogin`:
  1. Sign in.
  2. `google-stub.js` switches refresh to `reject`.
  3. `wait-ms.js` waits 20 s, then pull to refresh.
  4. `Prihlásiť sa znova` appears.
  5. Switch refresh back to `approve` and tap it.
  6. The banner disappears and the inbox shows the seeded subject.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 3: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for the new modules, `xcodebuild`, `xcrun simctl install`), once per core runtime: `pnpm --filter @relay/mobile-native e2e`. Expected: every flow passes in both modes. Record `plutil -p ios/RelayE2E/Info.plist` (`UIBackgroundModes`, `BGTaskSchedulerPermittedIdentifiers`) in the PR.
- [ ] **Step 4: PR evidence:**
  - Screenshots of the banner and the Účty row in the login and configuration states.
  - The Release baseline statement: if Task B3 changed the boot path, rerun the Release first sync of 500 mails and the reload check and attach the numbers; otherwise say that the measurements still apply.
- [ ] **Step 5: Review gate** (PR 4a Global Constraints) over the final diff against this plan's Review Focus. Fix valid findings and rerun Steps 2 and 3 for what changed.
- [ ] **Step 6: Commit** `test(mobile-native): cover Gmail re-sign-in on the simulator`.
- [ ] **Step 7: Open the PR** `feat: Gmail re-sign-in and background sync in the React Native app` with the E2E table, the evidence and the pre-merge device list. Post one PR comment that lists every rejected review finding with its reason. Do not merge before the owner confirms the device list.
