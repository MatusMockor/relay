# Mobile React Native, PR 4b: Gmail re-sign-in and background sync - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep a Gmail account working on the phone: when Google rejects its refresh token the app says so and offers `Prihlásiť sa znova`, which renews the same account's credentials without losing its mail or tasks; an unreachable token endpoint counts as offline, not as a login problem; and the app syncs now and then in the background through iOS background tasks.

**Architecture:** The engine gets one new use case, `AccountService.reauthorize`, which verifies new OAuth credentials for an existing account, stores them and marks the account connected; it is a use case like `createOAuth`, so desktop and server get it too without UI changes. `oauth.google.authorize` takes an optional `accountId`; the coordinator then calls `GoogleAccountConnector.reconnect`, which exchanges the code, checks that Google returned the same address and calls `reauthorize`. The app classifies the Google token errors that PR 4a formats (`Google token request failed: <reason>`) in `account-problems.ts` and routes the login problem of a Gmail account to the sign-in sheet instead of `FixPassword`. Background sync uses expo-background-task: the task is defined at startup, waits for the app session the composition root publishes, calls `syncNow` within a 25 s budget and never throws.

**Tech Stack:** Everything from PR 4a, plus expo-background-task and expo-task-manager (the Expo SDK 58 versions `npx expo install` selects, pinned exactly, at least two weeks old). Tests: Vitest, Jest (jest-expo) + React Native Testing Library, GreenMail 2.1.15, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Účty a prihlásenie": tokens and refresh as on desktop; "Synchronizácia a práca na pozadí": occasional background sync through `BGAppRefreshTask` with expo-background-task when the system allows it, no notifications; "Obrazovky": the list shows the account error with a way to fix it; "Poradie práce" step 4). Depends on PR 4a (`2026-12-08-mobile-react-native-pr4a-gmail-sign-in.md`) being merged; its Global Constraints and Rulings apply.

## Global Constraints

- Everything in the Global Constraints of PR 4a applies (copy, code rules, zod, tests, verification, headless E2E, review gate, commits).
- Desktop and server behavior does not change: `AccountService.reauthorize` and the optional `accountId` of `GoogleAuthorizeInputSchema` are additions that desktop never calls; existing tests pass with unchanged expectations.
- IMAP accounts keep `Opraviť heslo` and `FixPassword` exactly as in PR 3c.
- The background task never runs a send, never shows anything and never throws; the native expo-background-task and expo-task-manager modules are the only stubbed boundary in its tests (`BackgroundTaskApi` memory implementation).
- Out of scope: notifications and push, a background sync schedule set by the user, revoking tokens at Google, Google Calendar.
- Branch `feat/mobile-native-gmail-relogin-background` from `main` after PR 4a.

## Rulings

- **Re-sign-in keeps the account.** `reauthorize` replaces the Keychain credentials of the same account id after the new credentials log in over IMAP and SMTP (`verify: true`), sets `status: 'connected'` and `lastError: null`, closes the account's lingering read sessions and publishes the account like `update` does. Mail, tasks, reminders and the account's place in the order stay. A failed verification leaves the stored credentials unchanged.
- **Same Google account only.** The connector compares the address from Google's ID token with the account's address ignoring case; a different one answers `validation_failed` with `Prihlásil si sa účtom {google}. Prihlás sa účtom {email}.` and stores nothing. The sheet gets the account's address as `login_hint`.
- **`accountId` only in local mode.** The coordinator refuses `{ mode: 'synced', accountId }` with `validation_failed`; `accountId` of an IMAP account answers `validation_failed` from `reauthorize` (`Only Gmail accounts sign in with Google`, not shown in the app because the app never sends it).
- **Problem classes.** A Gmail account whose `lastError` contains `Google token request failed: invalid_grant`, `invalid_client` or `unauthorized_client` has a login problem. One that contains `Google token request failed: ENETUNREACH` or `ETIMEDOUT` (PR 4a's token endpoint) is unreachable, so it joins the offline status like an unreachable IMAP server. Everything else keeps today's classification.
- **Copy.** The banner keeps `Účet {email} sa nevie prihlásiť.` and offers `Prihlásiť sa znova` for a Gmail account; the Účty row of a Gmail account with a login problem opens the sign-in sheet; after success the banner disappears without a toast.
- **Background schedule.** The task `relay-background-refresh` is registered once per install with `minimumInterval: 30` minutes (iOS decides the real times); `BACKGROUND_REFRESH_BUDGET_MS = 25_000`. A run with no session within the budget, with a session whose core never becomes ready, or with a failed or unfinished sync reports `BackgroundTaskResult.Failed`; a finished sync or a run without accounts reports `Success`.
- **Background type.** Task B3 starts by reading which `BGTaskRequest` kind expo-background-task 58 schedules and which `Info.plist` keys its config plugin writes (`UIBackgroundModes`, `BGTaskSchedulerPermittedIdentifiers`); that is recorded in `docs/ARCHITECTURE.md`. The spec names `BGAppRefreshTask`; whatever kind the library uses is accepted without a native module of our own.
- **No session hand-off over storage.** The task finds the session through the in-memory `appSessions` registry that `composeMobileClient` publishes to and clears on shutdown. A background launch renders the app like a foreground launch (the same `BootGate`), so the session appears there; the app state is `background`, so `sendAwarePower` keeps the core suspended and only the requested sync runs.

## Review Focus

- Google revokes the token (password change, removed access, the 7-day limit of a Testing consent screen): the banner offers `Prihlásiť sa znova`, never `Opraviť heslo`, and after the sheet the same account syncs again with its tasks intact (Task B2 `asks to sign in again when Google rejects the token`, `signs in again and keeps the account`).
- The person signs in again with a different Google account: refused with the Slovak message, the old credentials and the problem stay (Task B1 `refuses a different Google account for the re-sign-in`, Task B2 `refuses another Google account on re-sign-in`).
- The phone is offline when the access token expires: the list shows `Offline - zobrazujem uloženú poštu`, not a login problem, and the next online sync recovers without a sheet (Task B2 `shows offline instead of a login problem when Google cannot be reached`).
- iOS launches the app in the background before the session or the core is ready, or the sync outlasts the budget: the task reports failure within the budget and never throws (Task B3 `fails within the budget when no session appears`, `fails within the budget when the core never becomes ready`, `reports a failed sync without throwing`).
- A background refresh runs while a send waits in the journal or while the app comes to the foreground: no send starts from the task, the foreground sync and the task do not break each other (Task B3 `never sends from a background refresh`, `runs next to a foreground sync`).

---

## Task B1: Re-authorize a Gmail account in the engine and the coordinator

**Files:**

- Modify: `packages/engine/src/services/accounts/account-service.ts` (`reauthorize`), `packages/engine/src/services/accounts/create-account-service.ts` if its deps change
- Modify: `packages/shared/src/ipc/oauth-channels.ts` (`accountId: AccountIdSchema.optional()`), `packages/local-runtime/src/oauth/google-oauth-coordinator.ts` (`GoogleAccountConnector.reconnect`), `src/composition/google-account-connector.ts`
- Test: `packages/engine/test/services/accounts.test.ts`, `packages/local-runtime/test/composition/local-core-google.test.ts`

**Interfaces:**

- `AccountService.reauthorize(userId: UserId, accountId: AccountId, input: { readonly credentials: OAuthCredentials; readonly verify: boolean }): Promise<MailAccount>` (`NotFoundError` for an unknown account, `ValidationError` when `account.provider !== credentials.provider`, `ProviderError('Could not connect to <email>: ...')` for a failed verification).
- `GoogleAccountConnector.reconnect(authorization: GoogleAuthorization, accountId: AccountId, signal: AbortSignal): Promise<MailAccount>`.
- `GoogleOAuthCoordinator.authorize(input)` with `input.accountId` in local mode calls `reconnect` with `loginHint` set to the account's address by the caller; output `{ mode: 'local', account }` as for a new account.

- [ ] **Step 1: Write the failing tests**
  - `accounts.test.ts` (engine, `createTestEngine`): `reauthorizes a Gmail account with new credentials` (the vault holds the new credentials, the account is `connected` with `lastError: null`, its threads stay); `keeps the old credentials when the new ones do not connect` (the tester fails: rejects, vault unchanged, status unchanged); `refuses new credentials for an IMAP account`.
  - `local-core-google.test.ts` (local-runtime harness from PR 4a): `signs in again for an existing Gmail account` (second authorize with `accountId`: same account id, the vault holds the second refresh token, the account's threads and a manual task stay); `refuses a different Google account for the re-sign-in` (the token answer's ID token names another address: `Prihlásil si sa účtom ina@gmail.com. Prihlás sa účtom jana@gmail.com.`, vault unchanged); `refuses an account id in synced mode`.
- [ ] **Step 2: Run** `pnpm --filter @relay/engine test -- accounts`, `pnpm --filter @relay/local-runtime test -- local-core-google`. Expected: FAIL.
- [ ] **Step 3: Implement** the use case, the schema field and the reconnect path.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/server test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: sign an existing Gmail account in again`

## Task B2: Gmail login problems and `Prihlásiť sa znova` in the app

**Files:**

- Modify: `apps/mobile-native/src/features/accounts/account-problems.ts` (Google token rules), `src/features/accounts/AccountErrorBanner.tsx`, `src/features/accounts/AccountRow.tsx` (`onFixLogin` replaces `onFixPassword`; the screen decides by provider), `src/features/accounts/AccountsScreen.tsx`, `src/features/accounts/google/google-sign-in.ts` (`signIn` input gains `accountId?`), `src/features/accounts/google/use-google-sign-in.ts` (`startRelogin(account: MailAccount)`: `accountId` and `loginHint` = `account.email`, then `syncNow(account.id)` and invalidates the accounts and thread lists; no navigation), `src/session/core-google-sign-in.ts`, `apps/mobile-native/test/support/demo-google-sign-in.ts`, `packages/config/test-infra/google-sign-in-stub.ts` (`setTokenEmail(email)` for the wrong-account case)
- Test: `src/features/accounts/__tests__/account-problems.test.ts`, `src/features/accounts/__tests__/gmail-relogin.greenmail.test.tsx`, `src/features/accounts/__tests__/account-error-banner.test.tsx`, `src/app/__tests__/accessibility-accounts.test.tsx`

**Interfaces:**

- `accountProblemsOf(accounts)` and `isOffline(accounts)` keep their signatures; `failureKindOf` checks the Google token reasons of the Rulings first.
- Banner: `copyOf` returns `{ message: 'Účet {email} sa nevie prihlásiť.', action: 'Prihlásiť sa znova' }` for a Gmail login problem, otherwise today's copy; the action runs `startRelogin(account)` and shows its problem text in the banner row (`accessibilityLiveRegion="polite"`).

- [ ] **Step 1: Write the failing tests**
  - `account-problems.test.ts`: `treats a rejected Google token as a login problem` (each of the three reasons); `treats an unreachable Google token endpoint as offline` (`ENETUNREACH` and `ETIMEDOUT`; with an IMAP account that is online the Gmail account is a sync problem, not offline, matching today's rule for mixed accounts).
  - `account-error-banner.test.tsx` (demo client): `offers Prihlásiť sa znova for a Gmail login problem`; `keeps Opraviť heslo for an IMAP login problem`.
  - `gmail-relogin.greenmail.test.tsx` (the PR 4a GreenMail harness, stub with `expiresInSeconds: 1`): `asks to sign in again when Google rejects the token` (stub `refresh: 'reject'`, pull to refresh: the banner shows `Účet {email} sa nevie prihlásiť.` with `Prihlásiť sa znova` and no `Opraviť heslo`; the Účty row shows the login problem); `signs in again and keeps the account` (a manual task added before; stub `refresh: 'approve'`, tap `Prihlásiť sa znova`: the banner disappears, a mail delivered meanwhile shows in the inbox, the account id and the task are unchanged, the browse URL carried `login_hint` = the address); `refuses another Google account on re-sign-in` (`setTokenEmail('ina@...')`: the Slovak message shows in the banner row, the banner stays, the stored credentials are unchanged); `shows offline instead of a login problem when Google cannot be reached` (the stub is closed before the token expires and the account is the only one: `Offline - zobrazujem uloženú poštu`, no banner; after the stub is back a pull to refresh syncs without a sheet).
  - `accessibility-accounts.test.tsx`: the banner and the Účty row in the Gmail login state pass `auditAccessibility`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- account-problems account-error-banner gmail-relogin accessibility-accounts`. Expected: FAIL.
- [ ] **Step 3: Implement** the rules, the copy and the relogin path.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): sign a Gmail account in again after Google rejects it`

## Task B3: Background sync

**Files:**

- Modify: `apps/mobile-native/package.json` (expo-background-task, expo-task-manager), `app.config.ts` (`'expo-background-task'` in `plugins`), `index.ts` (defines the task before `registerRootComponent`), `src/session/compose-mobile-client.ts` (publishes the session to `appSessions` and clears it in `shutdown`), `src/session/BootGate.tsx` (registers the task once the core is ready)
- Create: `src/background/session-registry.ts`, `src/background/background-task-api.ts`, `src/background/run-background-refresh.ts`, `src/background/background-refresh-task.ts`, `apps/mobile-native/test/support/memory-background-task-api.ts`
- Test: `src/background/__tests__/background-refresh.greenmail.test.tsx`, `src/background/__tests__/background-refresh-task.test.ts`, `src/app/__tests__/app-config.test.ts`

**Interfaces:**

- `class SessionRegistry { publish(session: MobileSession): void; clear(session: MobileSession): void; next(timeoutMs: number): Promise<MobileSession | null> }`; `appSessions = new SessionRegistry()`.
- `interface BackgroundTaskApi { define(name: string, run: () => Promise<'success' | 'failed'>): void; isRegistered(name: string): Promise<boolean>; register(name: string, minimumIntervalMinutes: number): Promise<void> }`; `expoBackgroundTaskApi` maps `'success' | 'failed'` to `BackgroundTaskResult.Success | Failed` and catches every rejection of the native calls (logged, never thrown).
- `runBackgroundRefresh(input: { readonly sessions: SessionRegistry; readonly budgetMs: number; readonly log: (line: string) => void }): Promise<'success' | 'failed'>`: waits for a session and its `connection.ready` within the budget, lists the accounts (none: `success` without a sync), then `client.syncNow()` raced against the rest of the budget; catches everything.
- `BACKGROUND_REFRESH_TASK = 'relay-background-refresh'`, `BACKGROUND_REFRESH_MINUTES = 30`, `BACKGROUND_REFRESH_BUDGET_MS = 25_000`; `defineBackgroundRefresh(api: BackgroundTaskApi, sessions: SessionRegistry): void`; `registerBackgroundRefresh(api: BackgroundTaskApi): Promise<void>` (registers only when `isRegistered` answers false).

- [ ] **Step 1: Read** the expo-background-task 58 sources for the scheduled request kind and the plugin's `Info.plist` keys; note them for `docs/ARCHITECTURE.md` in Task B4.
- [ ] **Step 2: Write the failing tests**
  - `background-refresh.greenmail.test.tsx` (real in-process core with GreenMail, an IMAP account added through the client, the session published to a fresh `SessionRegistry`): `syncs new mail in a background refresh` (a mail delivered after the first sync is in `listThreads({ view: 'inbox' })` after `runBackgroundRefresh` answers `success`); `does nothing without accounts` (`success`, no sync progress event); `fails within the budget when no session appears` (`budgetMs` 200: `failed` within 400 ms); `fails within the budget when the core never becomes ready` (a session whose `connection.ready` never settles, from `never-happens.ts`); `reports a failed sync without throwing` (the GreenMail password rotated: `failed`, the log line names the failure); `never sends from a background refresh` (a `pending` journal entry from an earlier process stays `pending` and GreenMail's recipient receives nothing); `runs next to a foreground sync` (a pull to refresh `syncNow` started at the same time: both settle, the new mail is listed once).
  - `background-refresh-task.test.ts` (memory `BackgroundTaskApi`): `defines the task at startup` (importing `index.ts` defines `relay-background-refresh` before the root component registers); `registers the task once with a 30 minute interval`; `maps a failed run to Failed and never rejects` (the expo adapter over a stubbed native module that rejects).
  - `app-config.test.ts`: `adds the background task plugin`.
- [ ] **Step 3: Run** `pnpm --filter @relay/mobile-native test -- background-refresh app-config`. Expected: FAIL.
- [ ] **Step 4: Implement** the registry, the adapter, the runner, the task and the wiring.
- [ ] **Step 5: Run** `pnpm --filter @relay/mobile-native test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS (`worker-import-graph.test.ts` keeps both modules out of the worker graph).
- [ ] **Step 6: Commit** `feat(mobile-native): sync now and then in the background`

## Task B4: Simulator verification, E2E, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/gmail-relogin.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (`BEFORE_FLOW` of `gmail-relogin` starts the stub with `expiresInSeconds: 1`; the flow calls `e2e/scripts/google-stub-refresh.js`, a new script that switches the stub's refresh answer through a loopback control endpoint), `e2e/scripts/google-stub-refresh.js`, `packages/config/test-infra/google-sign-in-stub.ts` (option `control: true` serves `POST /control` with `{ "refresh": "approve" | "reject" }`; off by default, so Jest and Vitest suites keep the in-process setters), `e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": Gmail login problems and re-sign-in, offline classification of the token endpoint, background sync with the request kind and `Info.plist` keys found in Task B3; "Domain model" or accounts line: `AccountService.reauthorize`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for the new modules), once per core runtime: `pnpm --filter @relay/mobile-native e2e`. Expected: every flow passes in both modes; `gmail-relogin`: sign in, switch the stub to reject refreshes, pull to refresh, `Prihlásiť sa znova` appears, switch the stub back, tap it, the banner disappears and the inbox shows the seeded subject.
- [ ] **Step 3: Owner device checks** (unchecked list in the PR): revoke Relay at `myaccount.google.com/permissions`, see `Prihlásiť sa znova`, sign in again; leave the phone locked for some hours with new mail arriving and open the app to see it already listed (iOS decides whether the background task ran; Xcode's `_simulateLaunchForTaskWithIdentifier` is an optional manual check for the owner, not part of the headless E2E).
- [ ] **Step 4: Review gate before the last commit** as in PR 4a Task A6 Step 4, against this plan's Review Focus.
- [ ] **Step 5: Commit** `test(mobile-native): cover Gmail re-sign-in on the simulator`, **open PR** `feat: Gmail re-sign-in and background sync in the React Native app` with the E2E table and the device checklist, then post one PR comment listing every rejected review finding with its reason.
