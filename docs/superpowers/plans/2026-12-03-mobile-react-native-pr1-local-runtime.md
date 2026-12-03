# Mobile React Native, PR 1: shared local runtime - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the local-mode mail stack (engine composition, background work, store, mail adapters) runnable outside Node and Electron, with no change to desktop behavior, so PR 2 can start the React Native app on top of it.

**Architecture:** A new package `@relay/local-runtime` receives the platform-neutral parts of `apps/desktop/src/main` and a `createLocalCore` composition that takes every platform service as a port. `@relay/store-sqlite` gets a driver port (better-sqlite3 on desktop, the Drizzle expo-sqlite driver on mobile) and a transaction scope that does not need `AsyncLocalStorage`. `@relay/engine` and `@relay/mail-core` get small portability fixes, a yield port and the manual task use case. Desktop keeps AI, MCP, calendar, server sessions, IPC and all file-based storage, and builds its runtime on top of `createLocalCore`.

**Tech Stack:** TypeScript 5.9.3 strict ESM, Drizzle ORM 0.45.4 (`drizzle-orm/better-sqlite3` and `drizzle-orm/expo-sqlite`), better-sqlite3 13.2.0, `node:sqlite` (tests only, Node 24 from `.nvmrc`), Vitest 3.2.7.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` (sections "Balíky", "Jadro mimo UI vlákna", "Obrazovky" for manual tasks, "Overenie", "Poradie práce" item 1). Spike evidence: branch `worktree-agent-a56abc195214ce7d7`, folder `spikes/rn-mail-spike`.

## Global Constraints

- Desktop behavior does not change. Every existing desktop, engine, store-sqlite and mail-core test passes with unchanged expectations. Moving a test file and fixing its imports is allowed, changing what it asserts is not.
- Packages never import from apps. `engine` imports only `shared`. `@relay/local-runtime` must not import `node:*`, `electron`, `better-sqlite3`, `@relay/ai`, `@relay/mcp-mail`, `@relay/task-systems` or `@relay/calendar` (new lint boundary kind `portable`, Task 6).
- No re-export shims left in desktop after a move. Use `git mv` to keep history.
- TypeScript strict, no `any`, no `else`/`else if`, no code comments, files aim < 150 lines (hard limit 300). Validate external input with zod.
- Tests use real collaborators: real SQLite (better-sqlite3 `:memory:` or files, `node:sqlite` for the expo path), GreenMail from `docker-compose.test.yml` where mail servers are needed, in-memory engine ports from `packages/engine/test/support`. Never mock our services or repositories. Never `throw` in tests.
- Pin exact versions. New dependencies must be published at least two weeks before 2026-12-03.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (run `pnpm test:infra:up` first). Never run a production build.
- Out of scope for PR 1: provider presets and account form rules moving to `@relay/client` (PR 2), `@relay/react-native-node`, third-party patches and anything in an app other than desktop.
- Branch `refactor/shared-local-runtime` from current `main` after the docs PR is merged. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Review Focus

- Two unrelated operations run while a unit of work is open under the explicit transaction scope: the outside operation waits for the commit and is not rolled back with the transaction (Task 3).
- A unit of work fails after writing: nothing it wrote is visible afterwards, on both drivers (Task 3, Task 4).
- An international sender domain such as `bücher.example` or `例え.テスト`: address parsing produces exactly the same ASCII form as before (Task 2).
- Background timers on a runtime where `setTimeout`/`setInterval` return a number without `unref`: timers still fire and do not crash (Task 1, Task 6).
- A manual task for a thread with an empty subject: the title falls back to the default text instead of failing the 1-character minimum (Task 5).

---

## Task 1: Engine portability and the yield port

**Files:**

- Create: `packages/engine/src/ports/scheduler.ts`
- Create: `packages/engine/src/services/shared/immediate-scheduler.ts`
- Modify: `packages/engine/src/engine-deps.ts:80-112`, `packages/engine/src/create-engine-services.ts`, `packages/engine/src/services/sync/message-fetch-steps.ts:13-67` and the factory that builds `MessageFetchSteps`
- Modify: `packages/engine/src/services/shared/system-interval-timer.ts`, `packages/engine/src/services/compose/attachment-naming.ts`
- Modify: `packages/engine/src/ports/index.ts` (export `Scheduler`)
- Test: `packages/engine/test/services/sync/message-fetch-yield.test.ts`, `packages/engine/test/services/compose/attachment-naming.test.ts` (extend), `packages/engine/test/services/shared/system-interval-timer.test.ts`

**Interfaces:**

- Produces: `interface Scheduler { yield(): Promise<void> }`, `immediateScheduler: Scheduler` (resolves at once), `EngineDeps.scheduler?: Scheduler` (default `immediateScheduler`), `MessageFetchStepsDeps.scheduler: Scheduler`.

- [ ] **Step 1: Write failing tests**
  - `message-fetch-yield.test.ts`: sync an account with 3 messages through the in-memory mail provider and engine services built with a counting scheduler (`yield` increments a counter); `expect(count).toBe(3)` and the 3 messages are stored.
  - `attachment-naming.test.ts`: with `Intl.Segmenter` temporarily removed via `vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })` and the module re-imported (`vi.resetModules`), a 300-character name of emoji (`'😀'.repeat(300)`) truncates to at most 255 UTF-16 units and never ends with a lone surrogate.
  - `system-interval-timer.test.ts`: with `setInterval` stubbed to return a plain number, `systemIntervalTimer.repeat(10, task)` does not throw and the stop function clears it.
- [ ] **Step 2: Run** `pnpm --filter @relay/engine test -- message-fetch-yield attachment-naming system-interval-timer`. Expected: FAIL.
- [ ] **Step 3: Implement**
  - `MessageFetchSteps.ingest` awaits `this.deps.scheduler.yield()` once after each message, also after a skipped one. The engine never decides how long to run; a time-sliced scheduler is the mobile app's job (PR 2).
  - `attachment-naming.ts`: create the grapheme segmenter only when `typeof Intl.Segmenter === 'function'`; otherwise split with `Array.from(value)` (code points).
  - `system-interval-timer.ts`: call `unref` only when the handle is an object with an `unref` function. Behavior on Node is unchanged.
- [ ] **Step 4: Run** the same command and `pnpm --filter @relay/engine test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): add a yield port and run without Intl.Segmenter or timer unref`

## Task 2: mail-core portability

**Files:**

- Create: `packages/mail-core/src/parser/domain-to-ascii.ts`
- Modify: `packages/mail-core/src/parser/addresses.ts:3,13`, `packages/mail-core/src/smtp/tcp-connection.ts`, `packages/mail-core/src/smtp/smtp-transport.ts:35-68`, `packages/mail-core/src/smtp/smtp-mail-sender.ts` (deps), `packages/mail-core/package.json`
- Test: `packages/mail-core/test/parser/domain-to-ascii.test.ts`, `packages/mail-core/test/smtp/custom-tcp-opener.test.ts`

**Interfaces:**

- Produces: `domainToAscii(domain: string): string` (same contract as `node:url` `domainToASCII`, returns `''` for invalid input); `type TcpOpener = (request: TcpConnectionRequest, observer: TcpConnectionObserver) => void`; `SmtpMailSenderDeps.openTcp?: TcpOpener` (default `openTcpConnection`), passed down to the SMTP transport.

- [ ] **Step 1: Write failing tests**
  - `domain-to-ascii.test.ts`: for each of `['example.com', '127.1', 'a\tb.com', 'a%41.com', 'bücher.example', 'BÜCHER.example', '例え.テスト', 'xn--bcher-kva.example', 'a..b', '', 'ex ample.com', 'faß.de', 'straße.de', '-lead.example', 'ab--c.example']`, `expect(domainToAscii(input)).toBe(domainToASCII(input))` with `domainToASCII` imported from `node:url` in the test only.
  - `custom-tcp-opener.test.ts`: send one mail to GreenMail SMTP through `SmtpMailSender` with an `openTcp` that records the request and delegates to `openTcpConnection`; expect one recorded request with GreenMail host and port, and the mail arrives in GreenMail IMAP.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- domain-to-ascii custom-tcp-opener`. Expected: FAIL.
- [ ] **Step 3: Implement** `domainToAscii` with the runtime's own WHATWG `URL` host parser when it supports IDNA (detected once at module load, e.g. `new URL('http://bücher.example').hostname === 'xn--bcher-kva.example'`), which is what Node's `domainToASCII` does, so desktop keeps Node's exact behavior including inputs like `127.1` -> `127.0.0.1`. Fall back to `tr46` `toASCII` (pure JS) only when the runtime `URL` has no IDNA (Hermes), with options `{ checkBidi: true, checkHyphens: false, checkJoiners: true, useSTD3ASCIIRules: false, verifyDNSLength: false, transitionalProcessing: false }`, mapping `null` to `''`. Pin the `tr46` version already resolved in `pnpm-lock.yaml` if one is present. Replace the `node:url` import in `addresses.ts`. Thread `openTcp` from `SmtpMailSender` to the transport's `getSocket`.
- [ ] **Step 4: Run** the same command and `pnpm --filter @relay/mail-core test`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(mail-core): drop node:url and allow a custom SMTP socket opener`

## Task 3: store-sqlite driver port and transaction scope

**Files:**

- Create: `packages/store-sqlite/src/database/sqlite-client.ts`, `packages/store-sqlite/src/database/better-sqlite-client.ts`
- Create: `packages/store-sqlite/src/database/transaction-scope.ts`, `packages/store-sqlite/src/database/explicit-transaction-scope.ts`, `packages/store-sqlite/src/database/async-local-transaction-scope.ts`
- Delete: `packages/store-sqlite/src/database/transaction-context.ts`
- Modify: `database/sqlite-database.ts`, `database/open-database.ts`, `executor/run-atomically.ts`, `executor/run-in-open-transaction.ts`, `executor/queued-executor.ts`, `sqlite-unit-of-work.ts`, `database/backfill-html-snippets.ts`, `database/backfill-normalized-subjects.ts`, `database/repair-label-name-keys.ts`, `src/index.ts`
- Test: `packages/store-sqlite/test/unit-of-work-scopes.test.ts`

**Interfaces:**

- Produces:
  - `interface SqliteClient { exec(sql: string): void; readonly inTransaction: boolean; atomically<Result>(work: () => Result): Result; close(): void }`. `atomically` runs `work` in a transaction, or in a savepoint when one is open (better-sqlite3 `transaction()` semantics).
  - `type RelayDb = BaseSQLiteDatabase<'sync', unknown>` (both Drizzle sync drivers satisfy it). Repositories keep taking `RelayDb`.
  - `interface SqliteDatabase { readonly client: SqliteClient; readonly db: RelayDb; readonly queue: SerialQueue; readonly transactions: TransactionScope; close(): void }`.
  - `interface NodeSqliteDatabase extends SqliteDatabase { readonly sqlite: Database.Database }`, returned by `openDatabase(path, options)` so existing tests that use `database.sqlite` keep compiling.
  - `interface TransactionScope { current(): ActiveTransaction | null; runWithin<Result>(active: ActiveTransaction, work: () => Promise<Result>): Promise<Result> }` with `ActiveTransaction { repositories: Repositories; isOpen(): boolean }` (same shape as today).
  - `asyncLocalTransactionScope(): TransactionScope` (today's behavior, `node:async_hooks`), `explicitTransactionScope(): TransactionScope` (`current()` always returns `null`).
  - `OpenDatabaseOptions.transactionScope?: 'async-local' | 'explicit'`, default `'async-local'`. Env `RELAY_SQLITE_TX_SCOPE=explicit` overrides the default (used by Task 5).

Why explicit is correct: the unit of work already passes transaction-bound repositories to `work`. Under the explicit scope, every operation through the global repositories and every outer `unitOfWork.run` waits in the `SerialQueue` until the open transaction commits or rolls back, so an unrelated caller can never join or lose writes with someone else's transaction. The only hazard is engine code that uses global repositories inside `work`, which would wait forever; Task 5 finds and removes such paths.

- [ ] **Step 1: Write the failing test** `unit-of-work-scopes.test.ts`, parameterized with `describe.each(['async-local', 'explicit'])` over a `:memory:` database with migrations:
  - `commits writes made through the transaction repositories`.
  - `rolls back every write when work rejects`: `work` writes an account then rejects; `expect(await repositories.accounts.list(userId)).toEqual([])`.
  - `keeps an outside write out of a rolled back transaction`: start a unit of work that writes, awaits a deferred promise, then rejects; meanwhile call a global repository write; release the deferred; expect the outside write persisted and the inside write absent.
  - `runs outside operations after the transaction commits`: record order; expect `['inside', 'outside']`.
  - Explicit only: `does not expose the transaction to concurrent callers`: `database.transactions.current()` is `null` inside `work`.
  - Contract difference: under the explicit scope a nested `unitOfWork.run` or a global repository call made inside `work` is not joined, it waits for the unit and therefore deadlocks. The existing `unit-of-work.test.ts` case `joins nested units and plain repository calls into the open transaction` asserts the async-local contract, so it runs only under the async-local scope (`it.skipIf` on the scope). No other existing assertion changes.
- [ ] **Step 2: Run** `pnpm --filter @relay/store-sqlite test -- unit-of-work-scopes`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the interfaces. All direct better-sqlite3 calls move behind `SqliteClient` (`BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK` via `exec`, `sqlite.transaction(...)()` via `atomically`, pragmas stay in `openDatabase`). Only `better-sqlite-client.ts`, `open-database.ts` and `async-local-transaction-scope.ts` may import `better-sqlite3`, `drizzle-orm/better-sqlite3` or `node:*`.
- [ ] **Step 4: Run** `pnpm --filter @relay/store-sqlite test`, then the same suite with `RELAY_SQLITE_TX_SCOPE=explicit`. Expected: PASS both (the join case skipped under explicit). Run `pnpm --filter @relay/desktop test`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(store-sqlite): add a driver port and a transaction scope without AsyncLocalStorage`

## Task 4: store-sqlite expo driver and bundled migrations

**Files:**

- Create: `packages/store-sqlite/src/expo/expo-sqlite-like.ts`, `src/expo/expo-sqlite-client.ts`, `src/expo/open-expo-database.ts`, `src/expo/index.ts`
- Create: `packages/store-sqlite/src/database/migrate-bundled.ts`, `src/migrations/bundled-migrations.ts` (generated), `scripts/bundle-migrations.ts`
- Modify: `packages/store-sqlite/package.json` (`exports['./expo'] = './src/expo/index.ts'`, script `db:bundle`), `src/database/migrate.ts` (share the post-migration steps)
- Test: `packages/store-sqlite/test/support/node-expo-sqlite.ts`, `test/expo/expo-driver.test.ts`, `test/expo/bundled-migrations.test.ts`

**Interfaces:**

- Consumes: `SqliteClient`, `SqliteDatabase`, `explicitTransactionScope` (Task 3).
- Produces:
  - `interface ExpoSqliteLike` = the subset of expo-sqlite `SQLiteDatabase` that `drizzle-orm/expo-sqlite` and our client call (`execSync`, `prepareSync`, `getAllSync`, `getFirstSync`, `runSync`, `closeSync`, plus whatever the Drizzle session uses; derive the list from `node_modules/drizzle-orm/expo-sqlite/session.js`).
  - `openExpoDatabase(client: ExpoSqliteLike): SqliteDatabase`: Drizzle expo driver, `PRAGMA foreign_keys = ON`, `explicitTransactionScope()`, `atomically` via `SAVEPOINT`/`RELEASE`/`ROLLBACK TO` when `inTransaction`, otherwise `BEGIN`/`COMMIT`/`ROLLBACK`. `inTransaction` reads SQLite's real state through `isInTransactionSync()` (expo-sqlite has it; the `node:sqlite` adapter maps it to `DatabaseSync.isTransaction`), never a flag the client keeps, because SQLite can roll a transaction back on its own after an error.
  - `migrateBundled(database: SqliteDatabase, options: { migrations: BundledMigrations; snippetBuilder: SnippetBuilder }): void` running the same post-migration backfills and repairs as `migrate`.
  - `bundledMigrations: BundledMigrations` (`{ journal, migrations: Record<string, string> }`, the shape `drizzle-kit` generates for `driver: 'expo'`).
  - `@relay/store-sqlite/expo` exports `openExpoDatabase`, `migrateBundled`, `bundledMigrations`, `type ExpoSqliteLike`. Nothing reachable from it imports `better-sqlite3`, `drizzle-orm/better-sqlite3`, `drizzle-orm/better-sqlite3/migrator` or `node:*`.
- [ ] **Step 1: Write failing tests**
  - `test/support/node-expo-sqlite.ts`: implements `ExpoSqliteLike` over `node:sqlite` `DatabaseSync` (test support, a working adapter, not a mock).
  - `expo-driver.test.ts`: open with `openExpoDatabase(nodeExpoSqlite(':memory:'))`, `migrateBundled`, then run the Task 3 scope suite cases (commit, rollback, outside write) and a repository round trip for accounts, threads with messages, and tasks; expect the same values as on better-sqlite3. Include the existing `refuses writes after SQLite rolled the unit back on its own` case (a `RAISE(ROLLBACK)` trigger, then a later write inside the unit is refused and nothing persists).
  - `expo-driver.test.ts`: `has no node-only imports`: walk the import graph of `src/expo/index.ts` with a regex over source files and expect no forbidden specifier.
  - `bundled-migrations.test.ts`: `matches the migrations folder` (every SQL file and journal entry equal to `drizzle/`), and a database migrated with `migrateBundled` has the same `sqlite_master` schema as one migrated with `migrate`.
- [ ] **Step 2: Run** `pnpm --filter @relay/store-sqlite test -- expo`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces and `scripts/bundle-migrations.ts` (reads the drizzle folder, writes `bundled-migrations.ts`, formatted with Prettier). Run `pnpm --filter @relay/store-sqlite db:bundle`.
- [ ] **Step 4: Run** `pnpm --filter @relay/store-sqlite test`. Expected: PASS. The `node:sqlite` experimental warning is acceptable.
- [ ] **Step 5: Commit** `feat(store-sqlite): open databases through the expo-sqlite driver`

## Task 5: Explicit transaction scope audit

**Files:**

- Modify: whichever engine services the run below exposes; `apps/desktop/test/main/support/local-runtime-harness.ts` only if the env variable does not reach `openDatabase`
- Test: existing desktop and store-sqlite suites

- [ ] **Step 1: Run** `RELAY_SQLITE_TX_SCOPE=explicit pnpm --filter @relay/desktop test` and `RELAY_SQLITE_TX_SCOPE=explicit pnpm --filter @relay/store-sqlite test`. A hang or timeout means a path uses global repositories or a nested `unitOfWork.run` inside `work`.
- [ ] **Step 2: For each hang**, find the code path (`vitest --reporter=verbose --testTimeout=10000` names the test) and change the engine code to use the `repositories` passed to `work`, or move the call after the unit of work. Add an engine test in the owning service's test file that would hang without the fix (in-memory unit of work from `packages/engine/test/support` with a queue that rejects reentrant global access).
- [ ] **Step 3: Run** both commands again, then without the variable. Expected: PASS all four. Record the list of fixed paths (or "none") in the PR description.
- [ ] **Step 4: Commit** `fix(engine): use transaction repositories inside units of work` (skip if nothing changed).

## Task 6: `@relay/local-runtime` package and neutral modules

Paths: `D/` = `apps/desktop/src/main`, `L/` = `packages/local-runtime/src`, `DT/` = `apps/desktop/test/main`, `LT/` = `packages/local-runtime/test`.

**Files:**

- Create: `packages/local-runtime/package.json` (`@relay/local-runtime`, deps `@relay/engine`, `@relay/shared`, `@relay/mail-core`, `zod`), `tsconfig.json`, `eslint.config.js` (boundary kind `portable`), `vitest.config.ts`, `src/index.ts`
- Modify: `packages/config/eslint/boundaries.js` (new kind `portable`: package rules plus patterns `^node:`, `^electron`, `^better-sqlite3`, `^@relay/(ai|mcp-mail|task-systems|calendar)(/|$)`), its test if one exists, `apps/desktop/package.json` and `apps/desktop/workspace-packages.ts` (add `@relay/local-runtime`)
- Move (`git mv`, then fix imports in `D/`, `DT/`, `apps/desktop/qa`):
  - `D/events/event-hub.ts`, `D/events/hub-event-publisher.ts` -> `L/events/`
  - `D/platform/timers.ts` (interfaces only), `D/platform/power-events.ts`, `D/platform/url-opener.ts` -> `L/platform/`. `systemTimers` moves to `L/platform/system-timers.ts` with `unref` only when available.
  - `D/background/**` -> `L/background/**`
  - `D/secure/secret-store.ts`, `namespaced-secret-store.ts`, `secret-store-credential-vault.ts` -> `L/secrets/`. Calendar, Google Calendar and task-system secret adapters, `encrypted-file-secret-store.ts`, `resolve-within.ts` stay in desktop.
  - `D/settings/device-offline-window.ts`, `D/settings/device-settings-store.ts` -> `L/settings/`; `DeviceSettingsStore` constructor takes only `JsonDocument<DeviceSettings>` and `JsonDocument` moves to `L/settings/json-document.ts`. Desktop passes `new JsonFile(path, DeviceSettingsSchema)`.
  - `D/ai/ai-location-gate.ts` -> `L/ai/`
  - `D/composition/local-due-jobs.ts`, `local-sync-trigger.ts`, `local-sync-options.ts` -> `L/composition/`
  - `SyncTrigger`, `assertSynced`, `HistoryProgressList`, `SyncOutcome` out of `D/handlers/local/sync-handlers.ts` -> `L/sync/sync-trigger.ts`; the handler imports them.
  - Matching tests from `DT/` -> `LT/` (same relative layout).

**Interfaces:**

- Produces: `L/index.ts` exports every moved public symbol under its current name. Later tasks and desktop import from `@relay/local-runtime`.

- [ ] **Step 1: Write the failing test** `LT/portable-boundary.test.ts`: run ESLint programmatically on a fixture file under `LT/fixtures/` that imports `node:fs` with the `portable` config and expect one `no-restricted-imports` error. Fixture is excluded from typecheck and the package lint run.
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test`. Expected: FAIL (package missing).
- [ ] **Step 3: Scaffold the package**, add the boundary kind, then do the moves. Keep code identical apart from imports and the two constructor/`unref` changes above.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime lint`, `pnpm --filter @relay/local-runtime typecheck`, `pnpm --filter @relay/local-runtime test`, and the same three for `@relay/desktop`. Expected: PASS. `grep -rn "node:\|electron" packages/local-runtime/src` prints nothing.
- [ ] **Step 5: Commit** `refactor(local-runtime): move platform-neutral local mode modules out of desktop`

## Task 7: `createLocalCore` composition

**Files:**

- Create: `L/oauth/google-authorizer.ts`, `L/store/local-store.ts`, `L/composition/local-core.ts`, `L/composition/local-core-input.ts`, `L/composition/local-engine-services.ts`
- Move: `D/composition/mail-adapters.ts`, `D/composition/google-account-connector.ts`, `D/oauth/google-oauth-coordinator.ts`, `single-flight-oauth.ts`, `oauth-errors.ts`, `google-client-config-source.ts`, `first-available-google-client-config-source.ts`, `provided-google-client-config.ts`, `lazy-google-token-refresher.ts`, `D/background/history/history-progress-source.ts`, `history-state-relay.ts` (if not already moved in Task 6) -> matching folders under `L/`, with their tests
- Create: `packages/store-sqlite/src/sqlite-local-store.ts` (exported from `.` and `./expo`)
- Modify: `D/composition/local-runtime.ts`, `D/composition/local-engine.ts`, `D/composition/main-infrastructure.ts`, `D/oauth/google-loopback-flow.ts` (implements `GoogleAuthorizer`), `D/oauth/google-calendar-oauth-coordinator.ts` (depends on `GoogleAuthorizer`)
- Test: `LT/composition/local-core.test.ts`

**Interfaces:**

- Consumes: Task 6 exports, `SqliteDatabase` (Task 3).
- Produces:
  - `interface GoogleAuthorizer { authorize(options?: GoogleAuthorizeOptions): Promise<GoogleAuthorization> }` with `GoogleAuthorizeOptions` and `GoogleAuthorization` moved from `google-loopback-flow.ts` unchanged.
  - `interface LocalStore { repositories; unitOfWork; messageAttachmentLookup; messageBodyRepairs; historyBackfills; messageUids; messageBodies; attachmentReferences; close(): void }`, field types taken from `EngineDeps`.
  - `createSqliteLocalStore(database: SqliteDatabase): LocalStore` in store-sqlite (the wiring now in `local-engine.ts:63-90`). store-sqlite does not import local-runtime; the type matches structurally.
  - `interface LocalCoreInput { userId: UserId; store: LocalStore; secrets: SecretStore; deviceSettings: DeviceSettingsStore; attachments: (references: AttachmentReferenceRepository) => { store: AttachmentStore; blobs: AttachmentBlobCatalog }; ids: IdGenerator; clock: Clock; logger: Logger; timers: Timers; power: PowerEvents; googleClient: GoogleClientConfigSource; googleAuthorizer: GoogleAuthorizer; openTcp?: TcpOpener; scheduler?: Scheduler; intervalTimer?: IntervalTimer; allowPlaintextMail?: boolean; verifyGoogleAccounts?: boolean; historyCadence?: Partial<HistoryCadence>; historyOptions?: Partial<HistoryOptions>; extensions: LocalEngineExtensions }`.
  - `interface LocalEngineExtensions { aiRunnerRegistry; calendar; googleCalendar; taskSystems; mailTools: AiMailToolsEndpoint | null; googleSyncSeconds?: number; extraDueJobs?: readonly DueJob[] }` (types from `EngineDeps`). Desktop passes its real AI, calendar and task-system wiring; the local-ai-jobs and calendar due jobs move into desktop's `extraDueJobs` if they need desktop-only types.
  - `interface LocalCore { services: EngineServices; repositories: Repositories; mail: MailAdapters; hub: EventHub<RealtimeEvent>; vault: SecretStoreCredentialVault; background: LocalBackground; sync: SyncTrigger; history: HistoryProgressSource; oauth: GoogleOAuthCoordinator; aiGate: AiLocationGate; start(): Promise<void>; close(): Promise<void> }`.
  - `createLocalCore(input: LocalCoreInput): LocalCore`. Secret namespaces stay `'credentials'` for the vault; desktop keeps creating `'renderer'`, calendar and task-system namespaces from the same `SecretStore`.
  - Desktop `LocalRuntime` keeps its exact public shape (`infrastructure`, `engine`, `aiRunners`, `serverSessions`, `background`, `ipc`, `userSettings`, `sync`, `history`, `mailToolsEndpoint`, `start`, `close`), so `index.ts`, `native-shell.ts`, `tray-shell.ts`, compose-ipc and all handlers compile unchanged apart from import paths. `engine.database` stays available for `history-backfill.e2e.test.ts`.
- [ ] **Step 1: Write the failing test** `local-core.test.ts` using store-sqlite (devDependency) with an explicit-scope `:memory:` database, an in-memory `SecretStore` and `JsonDocument` from `LT/support/`, manual `Timers`, and the engine's in-memory attachment store if one exists (otherwise a `Map`-backed one in `LT/support/`):
  - `starts and closes with no accounts`: `await core.start(); await core.sync.syncNow(); await core.close();` resolve.
  - `adds an IMAP account and syncs mail from GreenMail`: add a GreenMail account through `core.services.accounts`, deliver 2 mails, `await core.sync.syncNow(account.id)`, expect 2 threads in the inbox and an `account.upserted` event on `core.hub`.
  - `stores account secrets under the credentials namespace`: after adding the account, the in-memory `SecretStore` has exactly one key starting with `credentials`.
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test -- local-core`. Expected: FAIL.
- [ ] **Step 3: Implement** `createLocalCore` from the current `createLocalRuntime`/`createLocalEngine` code, then rewrite desktop `createLocalRuntime` on top of it with unchanged inputs and outputs.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime test` and `pnpm --filter @relay/desktop test`. Expected: PASS with unchanged desktop expectations.
- [ ] **Step 5: Commit** `refactor(local-runtime): compose local mode from platform ports`

## Task 8: Manual task use case

**Files:**

- Modify: `packages/engine/src/services/tasks/task-service.ts`, `packages/shared/src/domain/task.ts` (input schema)
- Test: `packages/engine/test/services/tasks/manual-task.test.ts`

**Interfaces:**

- Produces: `ManualTaskInputSchema = z.object({ threadId: ThreadIdSchema, title: z.string().trim().max(500).optional(), priority: TaskPrioritySchema.optional() })`, `type ManualTaskInput`; `TaskService.createManual(userId: UserId, input: ManualTaskInput): Promise<Task>`; `MANUAL_TASK_FALLBACK_TITLE = 'Úloha'` exported from `@relay/shared/domain`.
- [ ] **Step 1: Write failing tests** in `manual-task.test.ts` with in-memory repositories and a fixed clock:
  - `creates an open manual task titled by the thread subject`: `source: 'manual'`, `state: 'open'`, `jiraKey: null`, `aiWhat: null`, `threadId` set, `priority` `DEFAULT_TASK_PRIORITY`, `title` equal to the subject, `createdAt === updatedAt` = clock time, and one `task.upserted` event.
  - `uses the given title and priority`.
  - `falls back to Úloha when the subject and title are empty`: subject `''`, title `'   '` -> `'Úloha'`.
  - `truncates a subject longer than 500 characters to 500`.
  - `rejects an unknown thread with NotFoundError`.
- [ ] **Step 2: Run** `pnpm --filter @relay/engine test -- manual-task`. Expected: FAIL.
- [ ] **Step 3: Implement** `createManual`, reusing `save` and the existing thread lookup used by `createFromAi`.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): create manual tasks from a thread`

## Task 9: Branch verification and PR

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** `coderabbit review --agent --base main` (fallback: `codex review -c model="gpt-6.2-sol"` if CodeRabbit is unavailable) and a diff read focused on Review Focus; fix valid findings.
- [ ] **Step 3: Open PR** `refactor: share the local mode runtime with mobile` with the Task 5 list of fixed paths and the confirmation that desktop test expectations are unchanged.
