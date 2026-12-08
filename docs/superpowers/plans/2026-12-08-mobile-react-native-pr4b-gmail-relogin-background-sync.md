# Mobile React Native, PR 4b: Gmail re-sign-in and background sync - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep a Gmail account working on the phone. When Google rejects its refresh token or Gmail rejects its login, the app says so and offers `Prihlásiť sa znova`, which renews the same account's credentials without losing its mail or tasks. A Google configuration problem is shown as such, not as a login the person can fix. An unreachable token endpoint counts as offline. The app also syncs now and then in the background through iOS `BGAppRefreshTask`.

**Architecture:** Re-sign-in reuses the existing credential update use case, `AccountService.update` with its `AccountUpdater`, which the password fix already uses. A small change (owner approval needed, Rulings) lets it take replacement OAuth credentials as a typed internal parameter that is not part of the HTTP or IPC body. The replacement is probed on a copy of the account with a fresh id, bound to the stored Google `subject`, and committed conditionally inside the account's exclusive run. The mobile OAuth handler from PR 4a accepts an optional `accountId`; the coordinator, built with `reconnect: true` only on mobile, then calls `GoogleAccountConnector.reconnect`. The app classifies failures into recoverable login, configuration and transient. Background sync uses a small native module in `modules/relay-worker-glue`: it registers the `BGAppRefreshTask` launch handler before launch ends, schedules the next refresh, honours the expiration handler and completes each task exactly once. JavaScript acquires the core through a UI-independent `session-owner` that `BootGate` also uses; a background launch boots the core suspended and sync-only and runs one `syncNow` under one deadline.

**Tech Stack:** Everything from PR 4a, plus the iOS BackgroundTasks framework through one Swift app delegate subscriber and one ObjC module in the existing local module `modules/relay-worker-glue` (Expo modules core 58 supports `apple.appDelegateSubscribers`). No new npm dependency. Tests: Vitest, Jest (jest-expo) + React Native Testing Library, GreenMail 2.1.15, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md`. The relevant sections are:

- "Účty a prihlásenie": tokens and refresh as on desktop.
- "Synchronizácia a práca na pozadí": occasional background sync through `BGAppRefreshTask` when the system allows it, no notifications.
- "Obrazovky": the list shows the account error with a way to fix it.
- "Čomu sa vyhnúť": engine changes for mobile only as the two listed new use cases; native code only as thin glue.
- "Poradie práce" step 4.

This plan depends on PR 4a (`2026-12-08-mobile-react-native-pr4a-gmail-sign-in.md`) being merged. The Global Constraints and Rulings of PR 4a apply here too.

## Owner prerequisites

- The iOS client and `.env.local` from PR 4a. The owner creates the client later; the tasks run without it and the merge waits for the checks below.
- **Pre-merge acceptance on the owner's iPhone** (an unchecked list in the PR; the PR stays open until the owner confirms it):
  1. Revoke Relay at `myaccount.google.com/permissions`, see `Prihlásiť sa znova`, sign in again and see the account sync with its tasks.
  2. Try to sign in again with another Google account and see it refused.
  3. Test the background refresh with the Debug build after Relay was opened once (so a refresh request is pending). Either pause the app in Xcode and run `e -l objc -- (void)[[BGTaskScheduler sharedScheduler] _simulateLaunchForTaskWithIdentifier:@"sk.relay.mobile.refresh"]`, then continue and lock the phone; or use the `__DEV__`-only Účty row `Spustiť synchronizáciu na pozadí o 10 s` and lock the phone before the 10 s pass. The device log (Console.app) must show `relay-background-refresh finished: success` and one `relay-refresh completed` line while Relay is in the background, before Relay is opened again. Attach the log excerpt to the PR.

## Global Constraints

- Everything in the Global Constraints of PR 4a applies: copy, code rules, zod, secrets out of logs, tests, every commit green, verification, headless E2E, the review before every commit, PR evidence and commits.
- Desktop and server behavior does not change:
  - Desktop composes `GoogleOAuthCoordinator` with `reconnect: false` and keeps `createOAuthHandlers`, whose schema has no `accountId`. A desktop test proves an `accountId` is refused.
  - `UpdateAccountBodySchema` and the `local.accounts.update` handler stay as they are, so the replacement parameter is not reachable over HTTP or IPC.
  - Existing tests, including the password update tests of `AccountUpdater`, pass with unchanged expectations.
- IMAP accounts keep `Opraviť heslo` and `FixPassword` exactly as in PR 3c.
- The background refresh never runs a send, never shows anything and never throws. In its JS tests the only stubbed boundary is the native module (memory `RefreshTaskApi`).
- Native code stays thin: registration, scheduling, expiration and completion only; every decision about what to sync lives in TypeScript.
- Out of scope: notifications and push, a background sync schedule set by the user, revoking tokens at Google, Google Calendar.
- Branch `feat/mobile-native-gmail-relogin-background` from `main` after PR 4a.

## Rulings

- **Owner ruling (2026-12-08): no new engine use case.** The proposed `AccountService.reauthorize` is not approved. Re-sign-in reuses `AccountService.update` and `AccountUpdater` (the path behind `fix-password-pipeline.ts`: `testConnection`, then `updateAccount(id, { password })`, then `syncNow`).
- **Needs owner approval: the small change to `AccountService.update`.** The existing path cannot carry OAuth credentials unchanged, for three reasons found in the code: `UpdateAccountBody` has only `password` and `settings`; `AccountUpdater.credentials` rejects a non-IMAP account with `Only IMAP accounts use a password`; and `verify` tests on the real account id, where `RefreshingOAuthTokens.latestCredentials` prefers the vault entry over the supplied credentials. The exact change:
  1. `AccountService.update(userId, accountId, body, replacement?: CredentialReplacement)` with `CredentialReplacement = { readonly credentials: OAuthCredentials; readonly signal?: AbortSignal }`, a typed engine parameter, not a field of `UpdateAccountBodySchema`.
  2. `new AccountUpdater(accounts, vault, tester, runs: ExclusiveAccountRuns)`; `createAccountService` receives `sync.runs` from `createEngineServices`.
  3. When `replacement` is given, `AccountUpdater.update` takes a new branch (`replace-credentials.ts`); the password and settings branches stay byte for byte as they are.
  4. Nothing else in the engine changes. The account status is left to the next sync, exactly as after a password fix.
- **Replacement branch.**
  - It requires `account.provider === credentials.provider` and an OAuth account (`ValidationError` otherwise).
  - It verifies on `probeAccount(account)`, a copy with a fresh `AccountId` and the same settings, as `transientAccount` does for `testConnection`. `RefreshingOAuthTokens` finds no vault entry for that id, so IMAP and SMTP log in with the candidate only, and a refresh during the probe has nothing to write back.
  - It checks the signal before the probe, before the run and before the vault write. After the vault write it completes.
  - It runs the commit in `runs.exclusive(accountId, ...)`, the queue sync and search ingest use. Inside: require the account again (`NotFoundError` if removed), read the stored credentials, check the subject, `vault.setIfUnchanged(accountId, candidate, stored)`, then `accounts.update(userId, accountId, {})`.
  - If `accounts.update` rejects, the existing rollback `setIfUnchanged(accountId, stored, candidate)` runs. If it answers `null` (the account was removed between the check and the write), the new secret is deleted.
  - Because a sync of the account runs in the same queue, a sync with the old token finishes before the commit. The app's `syncNow` after the commit sets `connected` and clears the error.
- **Bind to Google's `sub`.**
  - `reconnect` requires a verified identity (PR 4a rules). The replacement branch compares `credentials.subject` with the stored one.
  - A different subject throws `ValidationError(GOOGLE_ACCOUNT_MISMATCH)`. The app shows `Prihlásil si sa iným Google účtom. Prihlás sa účtom {email}.`
  - A candidate without a subject throws `ValidationError(GOOGLE_IDENTITY_UNVERIFIED)`.
  - Stored credentials without a subject (added before PR 4a's binding) accept a candidate whose verified email equals the account address ignoring case, and the candidate's subject is stored with it.
  - `login_hint` is the account address, as a hint only.
  - `GOOGLE_ACCOUNT_MISMATCH` and `GOOGLE_IDENTITY_UNVERIFIED` live in `@relay/shared` and are mapped to Slovak copy in the app.
- **`accountId` only on mobile.** `MobileGoogleAuthorizeInputSchema` gains `accountId: AccountIdSchema.optional()`. The coordinator answers `validation_failed` for `accountId` unless it was built with `reconnect: true`.
- **Failure classes** (`account-problems.ts`), checked in this order:
  - **Configuration:** `Google token request failed: invalid_client` or `unauthorized_client`. Shown as `Prihlásenie cez Google pre {email} je v tejto verzii aplikácie nesprávne nastavené.` with no action.
  - **Recoverable login:** for a `gmail` account, `Google token request failed: invalid_grant`, or an IMAP or SMTP authentication failure (`AUTHENTICATIONFAILED`, `Invalid credentials`, `535`). The banner keeps `Účet {email} sa nevie prihlásiť.` and offers `Prihlásiť sa znova`.
  - **Transient:** `Google token request failed: ENETUNREACH`, `ETIMEDOUT` or `redirect`. The account joins the offline status like an unreachable IMAP server.
  - Everything else keeps today's classification.
- **Re-sign-in input.** `startRelogin(account)` calls `signIn({ accountId: account.id, loginHint: account.email })`, then `syncNow(account.id)`, and invalidates the accounts and thread lists. It does not navigate. A success shows no toast.
- **Owner ruling (2026-12-08): BGAppRefreshTask as the spec says.** BGProcessingTask through expo-background-task is not approved; expo-background-task and expo-task-manager are not added.
- **Native refresh module, a sibling of `RelayBackgroundTasks.mm`.** `RelayBackgroundTasks.mm` (PR 3b) wraps `UIApplication beginBackgroundTask`, the finite time after leaving the foreground, with its own lifecycle. `BGAppRefreshTask` comes from the BackgroundTasks framework, and its launch handler must be registered before the app finishes launching, which a lazily loaded React Native module cannot do. So the module is a sibling in the same local module:
  - `RelayRefreshLaunch.swift`, an `ExpoAppDelegateSubscriber` listed in `expo-module.config.json` (`apple.appDelegateSubscribers`), calls `[RelayRefreshTasks registerLaunchHandler]` from `application(_:didFinishLaunchingWithOptions:)`.
  - `RelayRefreshTasks.mm` (`RCTEventEmitter`) registers `<bundle identifier>.refresh` with `BGTaskScheduler`. Its launch handler first submits the next `BGAppRefreshTaskRequest` (`earliestBeginDate` = now + the last requested interval), then keeps the task as pending, sets `expirationHandler` and emits `refreshStarted { id }`.
  - **Completion exactly once:** each task has a claim-once entry (the `os_unfair_lock` pattern of `RelayBackgroundTaskEntry`). `finishRefresh(id, success)` and the expiration handler both claim it; only the first calls `setTaskCompleted(success:)` and logs `relay-refresh completed`; the expiration handler completes with `NO` and emits `refreshExpired { id }`; a late finish answers `false`.
  - `takePendingRefresh()` (synchronous) hands over a task whose handler ran before JavaScript subscribed (cold start).
  - `scheduleRefresh(minutes)` resolves `'scheduled' | 'unavailable' | 'too_many' | 'not_permitted' | 'failed'` from the `BGTaskSchedulerErrorCode` and never rejects (the simulator answers `unavailable`).
  - `simulateRefreshForTesting(delayMs)` exists only under `#if DEBUG`: it calls `_simulateLaunchForTaskWithIdentifier:` through `NSSelectorFromString` after the delay, for the owner's debug row. Release builds do not contain it.
  - The podspec adds `swift` sources, the `BackgroundTasks` framework and `ExpoModulesCore`.
- **Info.plist through `app.config.ts`.** Both variants get `UIBackgroundModes: ['fetch']` and `BGTaskSchedulerPermittedIdentifiers: ['<bundle identifier>.refresh']` in `ios.infoPlist` (merged with the e2e keys). The identifier is derived from the bundle identifier on both sides, so production uses `sk.relay.mobile.refresh` and the e2e build its own; nothing is hardcoded twice.
- **One session owner.**
  - `session-owner.ts` holds the only `MobileSession` of the JS runtime. `acquireSession(kind: 'foreground' | 'background')` boots it on first use. `BootGate` and the background refresh both use it.
  - A foreground acquire after a background boot gets the same core and posts `active`. A background acquire during a foreground session reuses it as is.
  - `index.ts` subscribes to the native module and takes the pending task in global scope, before `registerRootComponent`, so a refresh works without a mounted root.
- **Suspended, sync-only background boot.**
  - `RemotePowerEvents` takes an initial state. A background acquire boots with `suspend`, so `startBackgroundWhenActive` does not start background workers or due jobs.
  - The app side skips send recovery and `sendAwarePower` until the first `active` app state. The background run uses only `connection.request` for `accounts.list` and `local.sync.now`.
- **One deadline, no fake cancel.**
  - `BACKGROUND_REFRESH_BUDGET_MS = 25_000` (iOS gives an app refresh about 30 s) covers acquire, `ready`, `accounts.list` and `local.sync.now`. When it runs out, or when `refreshExpired` arrives, the run stops waiting, keeps the core suspended, logs `relay-background-refresh finished: failed (<reason>)` and finishes the task with `false`.
  - Partly rejected review finding: an engine sync that is already running cannot be cancelled from outside. When iOS suspends the process it ends on dead sockets, is retried on the next sync, and is safe by the sync's idempotent design.
  - Without accounts, the run finishes with `success` without a sync.
- **Schedule.** `BootGate` calls `scheduleRefresh(30)` each time the core becomes ready in the foreground (a new request replaces the pending one), and the native handler schedules the next one at every refresh. iOS decides the real times.

## Review Focus

- Google revokes the token, or Gmail rejects the login while the access token is still valid. The banner offers `Prihlásiť sa znova`, never `Opraviť heslo`, and after the sheet the same account syncs again with its tasks intact. Covered by Task B2 `asks to sign in again when Google rejects the token`, `asks to sign in again when Gmail rejects the login` and `signs in again and keeps the account`.
- A revoked old token approves a bad candidate, or a valid old token hides a bad candidate. Both are impossible because the probe uses only the candidate. Covered by Task B1 `verifies the new credentials, not the stored ones` and the two GreenMail cases.
- Re-sign-in with another Google account, the same address under another `sub`, or no verified identity. Each is refused and the stored credentials stay. Covered by Task B1 `refuses a different Google subject`, `refuses an unverified identity` and `binds a legacy account by its verified email`.
- Removal or sync during re-sign-in, or a failing account write. No orphan secret, no half-applied credentials, no old error after success. Covered by Task B1 `deletes the new secret when the account was removed meanwhile`, `restores the old credentials when saving the account fails` and `keeps the success when a sync was running`.
- The password fix changes behavior through the shared updater. Covered by the unchanged `AccountUpdater` password tests and Task B1 `keeps the password update unchanged`.
- A cold background launch without a mounted root, a slow account list or sync, native expiration, a pending send, a late finish after expiration, or the foreground arriving during the run. Each ends with one core, no send, one `setTaskCompleted` and `failed` within the budget, and nothing throws. Covered by Task B3 and Task B4 tests of the same names, and the owner's device check.

---

## Task B1: Re-sign-in through the existing credential update

**Files:**

- Create: `packages/engine/src/services/accounts/replace-credentials.ts`, `packages/engine/src/services/accounts/probe-account.ts`
- Modify: `packages/engine/src/services/accounts/account-service.ts` (`update` takes `replacement?`), `account-updater.ts` (the `runs` dependency and the call into the replacement branch), `create-account-service.ts`, `packages/engine/src/create-engine-services.ts` (passes `sync.runs`)
- Modify: `packages/shared/src/domain/google-sign-in.ts` (`GOOGLE_ACCOUNT_MISMATCH`, `GOOGLE_IDENTITY_UNVERIFIED`, `accountId` in `MobileGoogleAuthorizeInputSchema`), `packages/local-runtime/src/oauth/google-oauth-coordinator.ts` (`reconnect` option), `src/composition/google-account-connector.ts` (`reconnect` calls `accounts.update(userId, accountId, {}, { credentials, signal })`), `src/composition/local-core-input.ts`, `apps/desktop/src/main/composition/compose-ipc.ts` (explicit `reconnect: false`)
- Test: `packages/engine/test/services/account-credential-replacement.test.ts`, `packages/local-runtime/test/composition/local-core-google-reconnect.greenmail.test.ts`, `packages/local-runtime/test/ipc/oauth-handlers.test.ts`

**Interfaces:**

- `CredentialReplacement = { readonly credentials: OAuthCredentials; readonly signal?: AbortSignal }` (exported from `@relay/engine`).
- `AccountService.update(userId: UserId, accountId: AccountId, body: UpdateAccountBody, replacement?: CredentialReplacement): Promise<MailAccount>`. With `replacement` it throws `NotFoundError`, `ValidationError` (provider, `GOOGLE_ACCOUNT_MISMATCH`, `GOOGLE_IDENTITY_UNVERIFIED`) or `ProviderError('Could not connect to <email>: ...')`.
- `probeAccount(account: MailAccount): MailAccount`.
- `GoogleAccountConnector.reconnect(authorization: GoogleAuthorization, accountId: AccountId, signal: AbortSignal): Promise<MailAccount>`.
- `new GoogleOAuthCoordinator(..., options: { readonly reconnect: boolean })`. Local-runtime input `googleReconnect?: boolean` (default `false`); `mobileCoreInput` sets `true`.

- [ ] **Step 1: Write the failing tests**
  - `account-credential-replacement.test.ts` (engine, `createTestEngine`, in-memory adapters, a tester that records which account id and credentials it saw):
    - `replaces the credentials of a Gmail account`: the vault holds the candidate, the threads stay, and after `syncNow` the account is `connected` with `lastError: null`.
    - `verifies the new credentials, not the stored ones`: the tester saw only the candidate, on an account id other than the real one.
    - `keeps the old credentials when the new ones do not connect`.
    - `refuses a different Google subject`.
    - `refuses an unverified identity`.
    - `binds a legacy account by its verified email`.
    - `deletes the new secret when the account was removed meanwhile`: the account is removed while the probe waits, then `NotFoundError` and no secret.
    - `restores the old credentials when saving the account fails` (the memory repository's `failUpdate`).
    - `keeps the success when a sync was running`: a sync with the old token is queued before the commit, and after the app's `syncNow` the account is `connected`.
    - `stops before the commit when cancelled`.
    - `refuses a replacement for an IMAP account`.
    - `keeps the password update unchanged`: an IMAP password update without `replacement` behaves as before (same tester call on the real account, same vault and repository writes).
  - `local-core-google-reconnect.greenmail.test.ts` (local-runtime harness with real mail adapters, `ManualTime`, the PR 4a stub, GreenMail; the stub issues distinct access tokens through `issueAccessToken`, which rotates the GreenMail password):
    - `signs in again for an existing Gmail account`: same account id, the vault holds the second refresh token, threads and a manual task stay.
    - `refuses a revoked candidate while the stored token still works`.
    - `accepts a valid candidate while the stored token is revoked`.
    - `refuses a different Google subject for the re-sign-in`.
  - `oauth-handlers.test.ts`:
    - `refuses an account id on desktop`: desktop handlers and a `reconnect: false` coordinator answer `validation_failed`.
    - `routes an account id to reconnect on mobile`.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/engine test -- account-credential-replacement`, `pnpm --filter @relay/local-runtime test -- reconnect oauth-handlers`. Expected: FAIL.
- [ ] **Step 3: Implement** the replacement branch, the probe, the coordinator option and the connector path.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/server test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Review and commit** (PR 4a Global Constraints) `feat: replace the credentials of a Gmail account after a new Google sign-in`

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

This task is a lifecycle checkpoint that can be verified on its own, before any native refresh wiring.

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

## Task B4: Background refresh through BGAppRefreshTask

**Files:**

- Create: `apps/mobile-native/modules/relay-worker-glue/ios/RelayRefreshLaunch.swift`, `modules/relay-worker-glue/ios/RelayRefreshTasks.h`, `modules/relay-worker-glue/ios/RelayRefreshTasks.mm`, `modules/relay-worker-glue/refresh-tasks.ts` (zod-validated binding)
- Modify: `modules/relay-worker-glue/expo-module.config.json` (`apple.appDelegateSubscribers: ["RelayRefreshLaunch"]`), `modules/relay-worker-glue/ios/RelayWorkerGlue.podspec` (`swift` sources, `BackgroundTasks`, `ExpoModulesCore`), `app.config.ts` (`ios.infoPlist` keys for both variants), `index.ts` (starts the refresh listener in global scope before `registerRootComponent`), `src/session/BootGate.tsx` (schedules after ready), `src/features/accounts/AccountsScreen.tsx` (the `__DEV__`-only row)
- Create: `src/background/refresh-task-api.ts` (port), `src/background/run-background-refresh.ts`, `src/background/start-background-refresh.ts`, `src/background/DevRefreshTrigger.tsx`, `apps/mobile-native/test/support/memory-refresh-task-api.ts`
- Test: `src/background/__tests__/background-refresh.greenmail.test.tsx`, `src/background/__tests__/start-background-refresh.test.ts`, `modules/relay-worker-glue/__tests__/refresh-tasks.test.ts`, `src/app/__tests__/app-config.test.ts`

**Interfaces:**

- `interface RefreshTaskApi`:
  - `onStarted(listener: (id: string) => void): () => void`
  - `onExpired(listener: (id: string) => void): () => void`
  - `takePending(): string | null`
  - `finish(id: string, success: boolean): Promise<boolean>`
  - `schedule(minutes: number): Promise<'scheduled' | 'unavailable' | 'too_many' | 'not_permitted' | 'failed'>`
  - `simulateForTesting?(delayMs: number): Promise<void>` (present only in Debug)
- `nativeRefreshTasks: RefreshTaskApi` validates the native module and its events with zod; a missing module yields an inert implementation with a warning (as `background-tasks.ts` does).
- `startBackgroundRefresh(input: { readonly api: RefreshTaskApi; readonly acquire: () => MobileSession; readonly budgetMs: number; readonly log: (line: string) => void }): () => void`: takes the pending task, subscribes to new ones, runs each through `runBackgroundRefresh` and calls `finish` exactly once per id.
- `runBackgroundRefresh(input: { readonly acquire: () => MobileSession; readonly expired: AbortSignal; readonly budgetMs: number; readonly log: (line: string) => void }): Promise<'success' | 'failed'>`.
- `BACKGROUND_REFRESH_MINUTES = 30`, `BACKGROUND_REFRESH_BUDGET_MS = 25_000`, `refreshTaskIdentifier(bundleIdentifier: string): string` (`<bundle identifier>.refresh`, shared by `app.config.ts` and the tests).

- [ ] **Step 1: Write the failing tests**
  - `background-refresh.greenmail.test.tsx` (real in-process core with GreenMail, an IMAP account, a fresh session owner per test):
    - `syncs new mail in a background refresh`.
    - `does nothing without accounts`: `success`, no sync event.
    - `fails within the budget when the core never becomes ready`: a platform whose boot never settles, `budgetMs` 200, `failed` within 400 ms.
    - `fails within the budget when the account list hangs`.
    - `fails within the budget when the sync hangs`: GreenMail behind a socket factory that accepts and never answers.
    - `stops at native expiration`: the run resolves `failed (expired)` at once and the core stays suspended.
    - `reports a failed sync without throwing`: the GreenMail password is rotated, and the log line names the failure without the password.
    - `never sends from a background refresh`.
    - `shares the core with a foreground attach during the run`: one boot, both settle, the new mail is listed once.
  - `start-background-refresh.test.ts` (memory `RefreshTaskApi`):
    - `runs a refresh that started before JavaScript subscribed` (`takePending`).
    - `finishes each refresh exactly once` (success, failure, and an expiration followed by a late result: one `finish` call per id).
    - `starts at import without rendering`: importing `index.ts` subscribes before any component renders.
    - `schedules the next refresh after the core is ready` (`BootGate`, 30 minutes).
    - `keeps working when scheduling is unavailable` (`unavailable` is logged, nothing throws).
  - `refresh-tasks.test.ts` (the native module stubbed at its boundary): `validates the native module and its events`; `answers an inert API without the native module`.
  - `app-config.test.ts`: `registers the refresh identifier and the fetch mode for both variants` (`UIBackgroundModes` contains `fetch`, `BGTaskSchedulerPermittedIdentifiers` equals `[refreshTaskIdentifier(bundleIdentifier)]`, the e2e keys stay).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- background-refresh start-background-refresh refresh-tasks app-config`. Expected: FAIL.
- [ ] **Step 3: Implement** the native module per Rulings, the binding, the runner, the starter, the debug row and the wiring.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS. `worker-import-graph.test.ts` keeps the binding out of the worker graph.
- [ ] **Step 5: Review and commit** `feat(mobile-native): sync now and then in the background with BGAppRefreshTask`

## Task B5: Simulator flows, verification, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/gmail-relogin.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts`:
  - append `'gmail-relogin'` to `FLOWS`;
  - its `BEFORE_FLOW` creates the user and starts the stub with `control: true` and `expiresInSeconds: 75`;
  - the flow's `finally` closes the stub and deletes the user.
- Modify: `e2e/scripts/google-stub.js` (sets the refresh answer), `packages/config/test-infra/google-sign-in-stub.ts` (`/control` accepts `refresh`), `e2e/README.md`
- Modify: `docs/ARCHITECTURE.md`:
  - "Mobile native": failure classes, re-sign-in, the session owner, the suspended boot, the native refresh module (registration at launch, scheduling, expiration, completion once), the identifier and the `Info.plist` keys;
  - the accounts use cases: `AccountService.update` takes a credential replacement for OAuth accounts.

- [ ] **Step 1: Write the flow** `gmail-relogin`:
  1. Sign in.
  2. `google-stub.js` switches refresh to `reject`.
  3. `wait-ms.js` waits 20 s, then pull to refresh.
  4. `Prihlásiť sa znova` appears.
  5. Switch refresh back to `approve` and tap it.
  6. The banner disappears and the inbox shows the seeded subject.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 3: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for the native module, `xcodebuild`, `xcrun simctl install`), once per core runtime: `pnpm --filter @relay/mobile-native e2e`. Expected: every flow passes in both modes, and the app log shows the launch handler registered and `scheduleRefresh` answered (`unavailable` on the simulator). Record `plutil -p ios/RelayE2E/Info.plist` (`UIBackgroundModes` with `fetch`, `BGTaskSchedulerPermittedIdentifiers` with the e2e refresh identifier) in the PR. The simulator cannot run a scheduled refresh; that is the owner's device check.
- [ ] **Step 4: PR evidence:**
  - Screenshots of the banner and the Účty row in the login and configuration states.
  - The Release baseline statement: Task B3 changes the boot path, so rerun the Release first sync of 500 mails and the reload check and attach the numbers.
- [ ] **Step 5: Review gate** (PR 4a Global Constraints) over the final diff against this plan's Review Focus. Fix valid findings and rerun Steps 2 and 3 for what changed.
- [ ] **Step 6: Commit** `test(mobile-native): cover Gmail re-sign-in on the simulator`.
- [ ] **Step 7: Open the PR** `feat: Gmail re-sign-in and background sync in the React Native app` with the E2E table, the evidence and the pre-merge device list. Post one PR comment that lists every rejected review finding with its reason. Do not merge before the owner confirms the device list.
