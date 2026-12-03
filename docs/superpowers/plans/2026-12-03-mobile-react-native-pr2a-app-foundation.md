# Mobile React Native, PR 2a: app foundation - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Start the React Native app `apps/mobile-native` with the local mail core running in a separate worker runtime, verified end-to-end on the iOS simulator: add an IMAP account (with Slovak connection errors), sync it from GreenMail and show a minimal inbox list, in both core modes (worker and in-process). PR 2b adds the full inbox, thread screen, attachments and inline images on top.

**Architecture:** The UI talks to a `MailClient` (`@relay/client/local`) over a `RelayBridge`. On mobile the bridge is a `TransportRelayBridge` from the new portable package `@relay/mobile-core`, which sends the desktop IPC envelopes (`IpcInvokeEnvelope`, `IpcStreamStartEnvelope`) over a `Channel`. On the other end a `CoreHost` (also `@relay/mobile-core`) opens SQLite, migrates, builds `createLocalCore` and serves the requests with the desktop `IpcInvokeRouter`/`IpcStreamRouter`, which move from `apps/desktop/src/main` into `@relay/local-runtime`. Two channel implementations exist: worklets (`scheduleOnRuntime`/`scheduleOnRN` into a Bundle Mode worker runtime, the default) and in-process (same JS runtime, for debugging). The worker reaches the platform (Keychain, files, sockets, logging) by `platform.call` and `socket` messages on the same channel; the RN runtime answers through a `PlatformHost`. SQLite is op-sqlite installed into the worker by a small native glue (local Expo module), behind store-sqlite's `ExpoSqliteLike` port. Node built-ins are provided by `@relay/react-native-node` (Metro aliases, shims, worker globals, socket relay).

**Tech Stack:**

- App: Expo SDK 58.0.25 (dev build, CNG, no committed `ios/`/`android/`), React Native 0.88.1 (new architecture, Hermes), React 19.3.0, TypeScript 5.9.3 strict ESM.
- Worker: react-native-worklets 0.13.1 (Bundle Mode), react-native-reanimated 4.7.2, react-native-gesture-handler 3.3.0.
- SQLite: @op-engineering/op-sqlite 19.0.5 (`fts5`, `performanceMode`), drizzle-orm 0.45.4.
- Sockets: react-native-tcp-socket 6.4.3.
- Expo modules: expo-modules-core 58.1.0, expo-file-system 58.0.14, expo-secure-store 58.0.3, expo-dev-client 58.0.21, expo-status-bar 58.0.5, expo-font 58.0.12, @expo-google-fonts/inter 0.4.2.
- Navigation: @react-navigation/native 7.5.2, @react-navigation/native-stack 7.21.1, react-native-screens 4.30.1, react-native-safe-area-context 5.11.1, react-native-svg 15.16.0.
- Data: @tanstack/react-query 5.90.21, zustand 5.0.16, zod 4.1.13 (all already in the workspace).
- Mail: imapflow 1.7.8, mailparser 3.7.5, nodemailer 7.0.13 (patched with `pnpm patch`).
- Node shims: buffer 6.0.3, process 0.11.10, events 3.3.0, readable-stream 4.8.0, util 0.12.5, url 0.11.4, string_decoder 1.3.0, path-browserify 1.0.1, browserify-zlib 0.2.0, @noble/hashes 2.4.0, punycode 2.3.1 (+ @types/punycode 2.1.4), whatwg-url-without-unicode 8.0.0, event-target-shim 6.0.2, @ungap/structured-clone 1.4.0.
- Build tooling: babel-preset-expo 58.0.25, @babel/core 7.29.13, @react-native/metro-config 0.88.1.
- Tests: Vitest 3.2.7 in packages; in the app only jest 30.5.2, jest-expo 58.0.15, @react-native/jest-preset 0.88.1, @testing-library/react-native 14.1.0, @types/jest 30.0.0; Maestro CLI 2.12.1 for simulator E2E.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` (sections "Balíky", "Aplikácia", "Jadro mimo UI vlákna", "Účty a prihlásenie", "Obmedzenia", "Overenie", "Poradie práce" item 2) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Obrazovky a správanie" for the account form and list states). Spike evidence: `.claude/worktrees/spike-off-ui-thread-report.md` and `spikes/rn-offthread-spike` (worker, op-sqlite, glue), `spikes/rn-mail-spike` on branch `worktree-agent-a56abc195214ce7d7` (STARTTLS, dates, Buffer, shims). PR 1 plan: `docs/superpowers/plans/2026-12-03-mobile-react-native-pr1-local-runtime.md`.

## Global Constraints

- Desktop behavior does not change. Every existing desktop, engine, store-sqlite, mail-core, local-runtime and client test passes with unchanged expectations; moving a test and fixing its imports is allowed, changing what it asserts is not. The desktop IDNA path stays byte-identical (Task 4 test). No desktop production build.
- Packages never import from apps. `@relay/mobile-core` and `@relay/local-runtime` are boundary kind `portable` (no `node:*`, no bare built-ins, no `react-native`, no Expo). `@relay/react-native-node` is kind `package`: it is the shim layer, so it may reference built-in names only as alias keys, never import them in `src`. Add `mobile-native` to `appsRestriction` (Task 12).
- Nothing throws out of a worker entry point. Every `scheduleOnRuntime`/`scheduleOnRN` target wraps its body, validates the payload with zod, and turns any failure into an envelope (`invoke.result` with `ok: false`, `stream.message` kind `error`, `boot.failed`, or a `log` record). An uncaught worker exception aborts a Release app.
- TypeScript strict, no `any`, no `else`/`else if`, no code comments (tooling annotations only, e.g. `@ts-expect-error`), files aim < 150 lines (hard limit 300). Validate every external input (channel messages, platform results, socket events, Keychain/file contents, env) with zod.
- Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library only in `apps/mobile-native`. Real collaborators: real SQLite (better-sqlite3, `node:sqlite` shaped as op-sqlite), GreenMail from `docker-compose.test.yml`, in-memory local-runtime ports from `packages/local-runtime/test/support`, the real `@relay/client/demo` client for pure screen tests. Stubs only at true third-party or native boundaries (the native CSPRNG function, `react-native-tcp-socket`, Expo native modules through jest-expo's own mocks). Never mock our services or repositories. Never `throw` in tests.
- Third-party fixes go through `pnpm patch` only, each with a Vitest test or a documented device check in the patch's task.
- Pin exact versions; every new dependency was published before 2026-11-19 (versions above).
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (after `pnpm test:infra:up`), the iOS simulator dev build and the Maestro flows (Task 17). Never run a desktop production build.
- iOS only. Android needs are written down in the design doc (Task 1), not implemented.
- UI copy is Slovak with diacritics, no em dash or en dash characters.
- Out of scope for 2a (PR 2b): sync status banner, account error banner, folder and account pickers, paging, thread screen, WebView, attachments, cid images, moving `apps/mobile` modules into `@relay/client`. Out of scope for PR 2: Gmail sign-in (PR 4), sending, background fetch, push.
- Branch `feat/mobile-native-foundation` from current `main`. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

Owner and orchestrator decisions; tasks below follow them.

- Maestro needs JDK 17+: install `temurin@21` with `brew install --cask temurin@21` as a dev prerequisite (Task 17 `e2e/README.md`).
- STARTTLS is handled in our socket host (`@relay/react-native-node`), not by patching react-native-tcp-socket (Task 11).
- Desktop IPC routers, local handlers and `LocalMailClient` move into packages for reuse; desktop behavior is unchanged and desktop tests stay green (Tasks 7, 8).
- Thread WebView (PR 2b): JavaScript is enabled only for one injected script we own; mail scripts are stripped by the sanitizer and blocked by `script-src 'none'`, our script comes through `injectedJavaScript` (a WKUserScript, which page CSP does not block).
- Attachments cross runtimes as base64; PR 2b measures a 20 MB attachment in Release and lowers the 25 MB cap if memory or time is bad.
- The GreenMail and STARTTLS test certificates are trusted only by the separate `e2e` app variant (loopback hosts, pinned per port); the production configuration never contains them (Tasks 11, 14, 15, 17).

## Review Focus

- A malformed or unexpected message reaches either side of the channel, a handler throws, or the core fails to boot (bad database file, migration error): the app does not abort, the call settles as a `MailClientError`, and the boot screen shows "Aplikáciu sa nepodarilo spustiť" with "Skúsiť znova" (Task 12 `drops a malformed message and answers with validation_failed`, Task 13 `reports boot.failed instead of throwing when migration fails`, Task 15 `BootGate shows the boot error and retries`).
- Adding an account with a wrong password, an unreachable host or an untrusted certificate shows the matching Slovak message, keeps the form filled and saves no account; a production build never trusts the GreenMail test certificate (Task 9 `classifies connection failures`, Task 16 `add-account.greenmail.test.tsx`, Task 11 `pins only loopback hosts on the configured ports`, Task 15 `production configuration has no test trust`, Task 17 production-variant simulator check).
- A user enters GreenMail's 3993/3465 or any non-standard port: the chosen security (TLS or STARTTLS) is used instead of guessing from the port, while desktop still infers TLS from 993/465 only (Task 9 `uses the chosen security instead of the port`, `desktop port inference is unchanged`).
- An IMAP server sends `INTERNALDATE "02-Dec-2026 23:20:42 +0000"` and a `Date: 1 Dec 2026 10:00:00 +0100` header, which Hermes cannot parse: the message keeps its real date instead of the string, "now" or Invalid Date; on V8 the patched code path is unreachable (Task 5 `hermes-date-parsing.test.ts`, `desktop parsing is unchanged for malformed dates`).
- A sender at `bücher.example` or `例え.テスト` syncs in the worker: address parsing gives the same ASCII form as desktop and does not throw at module load (Task 4 `matches node:url domainToASCII through the punycode path`, Task 10 `installs URL without whatwg-url`).
- An account with STARTTLS (IMAP 143, SMTP 587) or SMTP 465 through the relay socket: the whole plaintext reply reaches the worker before the upgrade, the upgrade completes and the connection does not hang; a rejected certificate or a server that closes mid-handshake ends in an error, not a pending promise (Task 11 `forwards a fragmented STARTTLS reply completely before the upgrade`, `reports a rejected certificate during the upgrade`, `ends with ECONNRESET when the server closes mid-handshake`, `upgrades a STARTTLS connection through the host`, `reconnects directly with TLS when wrapping a fresh plain socket`; Task 17 `add-account-starttls.yaml` on the simulator).

---

## Task 1: Design doc update

**Files:**

- Modify: `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` (sections "Overenie realizovateľnosti (hotové)", "Databáza v telefóne", "Architektúra" diagram, "Balíky", "Aplikácia", "Jadro mimo UI vlákna", "Overenie", "Poradie práce", "Riziká"; new section "Android dvojča")

- [ ] **Step 1: Write the update** in Slovak with diacritics, hyphens only:
  - "Overenie realizovateľnosti": add the worker spike result (500 správ, medián 3 Release behov: worker 5618 ms, najdlhší blok hlavného JS 47 ms, 0 medzier nad 50 ms, max RSS 370 MB; hlavné vlákno 5633 ms, blok 500 ms, 14 medzier, 478 MB; delenie času nepomohlo, prenos 692 KB cez vlákna 9 ms).
  - "Databáza v telefóne": op-sqlite 19.0.5 vybrané (natívna knižnica sa dá nainštalovať do worker runtime, expo-sqlite nie); store-sqlite port `ExpoSqliteLike` zostáva, adaptér nad op-sqlite nedrží pripravené príkazy, preto netreba opravu Drizzle ovládača; pragmy WAL, synchronous NORMAL, busy_timeout 5000, foreign_keys ON. expo-sqlite jadro nepoužíva.
  - "Jadro mimo UI vlákna": overené; react-native-worklets 0.13.1 Bundle Mode; natívna spojka ako lokálny Expo modul (`modules/relay-worker-glue`) inštaluje op-sqlite, natívne logovanie a kryptograficky bezpečný zdroj náhody; sockety a platformové služby (Keychain, súbory, stav aplikácie, otváranie odkazov) zostávajú na RN runtime a worker ich volá cez ten istý kanál; dva transporty (worker, v procese) prepína jedno nastavenie v kompozícii; nič nesmie vyhodiť výnimku z workera, chyby idú ako obálky.
  - "Balíky": `@relay/mobile-core` (protokol, kanál, CoreHost, TransportRelayBridge, PlatformHost), `@relay/react-native-node`, IPC smerovače a lokálne handlery presunuté do `@relay/local-runtime`, `LocalMailClient` do `@relay/client/local`, predvoľby a pravidlá formulára účtu do `@relay/client`. Opravy cez `pnpm patch`: dátumy v imapflow a mailparser. `smtp-transport` v `@relay/mail-core` importuje `node:net` už pri načítaní; Metro alias ho mapuje na shim socketov, kód sa nemení. STARTTLS rieši hostiteľ socketov v `@relay/react-native-node`, nie oprava `react-native-tcp-socket`. whatwg-url nahradené punycode pre každú časť domény.
  - "Aplikácia": `apps/mobile-native` (`@relay/mobile-native`), Expo dev build s CNG, Jest + React Native Testing Library len v aplikácii.
  - "Overenie": Maestro proti GreenMail v oboch režimoch jadra, Release meranie, kontrola reloadu (op-sqlite pri GC); testovacie certifikáty (GreenMail, STARTTLS server) pozná iba samostatná varianta aplikácie `e2e` (iné bundle id, len loopback, pripnuté podľa portu), produkčná konfigurácia ich nemá a test to overuje; GreenMail 2.1.15 STARTTLS neponúka, preto STARTTLS overuje malý lokálny testovací server.
  - "Poradie práce": položka 2 rozdelená na 2a (základ, overený na simulátore) a 2b (zoznam a vlákno s prílohami a cid obrázkami).
  - "Android dvojča": JNI/C++ modul, ktorý volá `opsqlite::install` na worker runtime, CMake prepojenie s RNWorklets, `SecureRandom` pre náhodu, logovanie cez `__android_log_write`; `react-native-tcp-socket` na Androide nekontroluje SNI ani meno servera v certifikáte, treba vlastnú opravu alebo iný socket modul pred vydaním na Android; Keystore namiesto Keychain cez expo-secure-store funguje bez zmeny.
- [ ] **Step 2: Run** `pnpm prettier --check docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` and `grep -nP '[\x{2013}\x{2014}]' docs/superpowers/specs/2026-12-03-mobile-react-native-design.md`. Expected: prettier PASS, grep prints nothing.
- [ ] **Step 3: Commit** `docs(mobile): record the worker runtime, op-sqlite and the PR 2 split`

## Task 2: Queue stall watchdog and typed expo driver

**Files:**

- Create: `packages/store-sqlite/src/database/queue-stall.ts`, `packages/store-sqlite/src/expo/expo-sqlite-module.d.ts`
- Modify: `packages/store-sqlite/src/database/serial-queue.ts`, `src/sqlite-unit-of-work.ts`, `src/executor/queued-executor.ts`, `src/expo/open-expo-database.ts`, `src/expo/index.ts`, `src/database/index.ts`
- Test: `packages/store-sqlite/test/queue-stall-watchdog.test.ts`, `packages/store-sqlite/test/expo/expo-driver-types.test.ts`

**Interfaces:**

- Produces:
  - `type QueueWorkKind = 'unit-of-work' | 'operation'`.
  - `interface QueueStall { readonly heldMs: number; readonly waiting: number; readonly waiterKind: QueueWorkKind; readonly waiterStack: string | undefined }`.
  - `interface QueueStallOptions { readonly onStall: (stall: QueueStall) => void; readonly stallAfterMs?: number }`, `DEFAULT_STALL_AFTER_MS = 10_000`.
  - `class SerialQueue { constructor(stall?: QueueStallOptions); enqueue<Result>(task: () => Promise<Result> | Result, kind?: QueueWorkKind): Promise<Result> }` (default kind `'operation'`; without `stall` no timer is ever created, so desktop is unchanged).
  - `interface OpenExpoDatabaseOptions { readonly onQueueStall?: (stall: QueueStall) => void; readonly stallAfterMs?: number }`, `openExpoDatabase(sqlite: ExpoSqliteLike, options?: OpenExpoDatabaseOptions): SqliteDatabase`.
  - Ambient `declare module 'expo-sqlite'` in `expo-sqlite-module.d.ts` that declares `SQLiteDatabase` as `ExpoSqliteLike` and the `SQLiteRunResult`/`SQLiteBindParams` names the Drizzle driver types import, so `drizzle(sqlite)` is typed and no `any` leaks into `RelayDb`.
- Consumed by: Task 3 (`openOpSqliteDatabase`), Task 13 (CoreHost logs stalls).

- [ ] **Step 1: Write failing tests**
  - `queue-stall-watchdog.test.ts` (fake timers via `vi.useFakeTimers()`, `deferred` from `test/support/deferred.ts`):
    - `reports an operation waiting behind an open unit of work after the threshold`: queue with `stallAfterMs: 50`; enqueue a `'unit-of-work'` task awaiting a deferred, then an `'operation'`; after `vi.advanceTimersByTime(49)` no report; after 1 more ms exactly one report with `waiting: 1`, `waiterKind: 'operation'`, `heldMs >= 50`, and `waiterStack` containing `queue-stall-watchdog.test`.
    - `reports once per unit of work with several waiters`: 3 waiters, one report with `waiting: 3`.
    - `does not report when the unit of work finishes in time`.
    - `does not report waiters behind a plain operation`.
    - `reports the global repository deadlock pattern`: `openExpoDatabase(nodeExpoSqlite(':memory:'), { onQueueStall, stallAfterMs: 50 })`, migrate, `unitOfWork.run` whose work awaits a deferred while the test calls a global repository write; advance 50 ms; one report with `waiterKind: 'operation'`; release the deferred; both writes persisted.
  - `expo-driver-types.test.ts`: `expectTypeOf(openExpoDatabase(nodeExpoSqlite(':memory:')).db).not.toBeAny()`, and a line `// @ts-expect-error` above `drizzle({})` (imported from `drizzle-orm/expo-sqlite/driver`) so the file fails `tsc` if the driver argument becomes `any` again.
- [ ] **Step 2: Run** `pnpm --filter @relay/store-sqlite test -- queue-stall-watchdog expo-driver-types` and `pnpm --filter @relay/store-sqlite typecheck`. Expected: FAIL (no watchdog, unused `@ts-expect-error`).
- [ ] **Step 3: Implement**
  - `SerialQueue` tracks the running task's kind and start time. When a task is enqueued while a `'unit-of-work'` runs, capture `new Error().stack` for the first waiter and start one `setTimeout` per running unit; when it fires and the same unit still runs, call `onStall` once. Clear the timer when the unit settles. `SqliteUnitOfWork.run` enqueues with `'unit-of-work'`, `QueuedExecutor` with `'operation'`.
  - `openExpoDatabase` passes `{ onStall: options.onQueueStall, stallAfterMs }` only when `onQueueStall` is set.
- [ ] **Step 4: Run** `pnpm --filter @relay/store-sqlite test` and `pnpm --filter @relay/store-sqlite typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(store-sqlite): report work queued behind an open unit of work and type the expo driver`

## Task 3: op-sqlite adapter and mobile pragmas

**Files:**

- Create: `packages/store-sqlite/src/op-sqlite/op-sqlite-database-like.ts`, `src/op-sqlite/op-sqlite-as-expo.ts`, `src/op-sqlite/op-sqlite-bind.ts`, `src/op-sqlite/open-op-sqlite-database.ts`, `src/op-sqlite/index.ts`
- Create: `packages/store-sqlite/test/support/node-op-sqlite.ts`
- Modify: `packages/store-sqlite/package.json` (exports `"./op-sqlite": "./src/op-sqlite/index.ts"` and `"./testing": "./test/support/node-op-sqlite.ts"`, the latter used only as a devDependency by the app's Task 15 tests)
- Test: `packages/store-sqlite/test/op-sqlite/op-sqlite-as-expo.test.ts`, `test/op-sqlite/open-op-sqlite-database.test.ts`, `test/op-sqlite/op-sqlite-import-graph.test.ts`

**Interfaces:**

- Produces:
  - `type OpSqliteScalar = string | number | boolean | null | ArrayBuffer | ArrayBufferView`.
  - `interface OpSqliteDatabaseLike { executeSync(query: string, params?: OpSqliteScalar[]): { rowsAffected: number; insertId?: number; rows: Record<string, unknown>[] }; executeRawSync(query: string, params?: OpSqliteScalar[]): { rowsAffected: number; insertId?: number; rawRows: unknown[][] }; inTransaction?: () => boolean; close(): void }` (the subset of op-sqlite 19.0.5 `DB` the store needs; the app passes the real `DB`).
  - The port keeps the name `ExpoSqliteLike`: it is the protocol Drizzle's `expo-sqlite` driver speaks, and op-sqlite is adapted to it rather than renamed.
  - `opSqliteAsExpo(db: OpSqliteDatabaseLike): ExpoSqliteLike`. `prepareSync(sql)` returns a statement that calls `executeSync`/`executeRawSync` on every call and holds no native statement, which is the fix for "the Drizzle expo session never finalizes prepared statements". Booleans bind as `1`/`0`, `Uint8Array` passes through, named params are rejected with `TypeError('Named SQLite parameters are not supported')`, `ArrayBuffer` cells come back as `Uint8Array`. Refuses with `TypeError` when `inTransaction` is missing (called during boot, caught by CoreHost).
  - `MOBILE_PRAGMAS = ['PRAGMA journal_mode = WAL', 'PRAGMA synchronous = NORMAL', 'PRAGMA busy_timeout = 5000', 'PRAGMA foreign_keys = ON'] as const`.
  - `openOpSqliteDatabase(db: OpSqliteDatabaseLike, options?: OpenExpoDatabaseOptions): SqliteDatabase` (runs `MOBILE_PRAGMAS`, then `openExpoDatabase`).
  - Test support `nodeOpSqlite(path: string): OpSqliteDatabaseLike` over `node:sqlite` `DatabaseSync` with op-sqlite result shapes (BLOBs returned as `ArrayBuffer`).
- Consumed by: Task 13 (CoreHost tests), Task 15 (worker boot).

- [ ] **Step 1: Write failing tests**
  - `op-sqlite-as-expo.test.ts`:
    - `round-trips repositories through op-sqlite` using `repositoryRoundTrip` from `test/support/repository-round-trip.ts` over `openOpSqliteDatabase(nodeOpSqlite(':memory:'))`.
    - `passes the shared unit-of-work scope cases` using `unitOfWorkScopeCases` (same cases as the expo and better-sqlite3 paths).
    - `binds booleans as integers and returns blobs as Uint8Array`.
    - `rejects named parameters`: `expect(() => statement.executeSync({ id: 1 })).toThrow('Named SQLite parameters are not supported')`.
    - `holds no prepared statement between calls`: prepare once, execute 1000 times with a counting `OpSqliteDatabaseLike` wrapper; expect 1000 `executeSync` calls and no other method used.
    - `refuses a database without inTransaction`.
  - `open-op-sqlite-database.test.ts` (file database in `mkdtemp`): after open, `PRAGMA journal_mode` is `wal`, `synchronous` is `1`, `busy_timeout` is `5000`, `foreign_keys` is `1`.
  - `op-sqlite-import-graph.test.ts`: `walkImportGraph('src/op-sqlite/index.ts')` has no `node:*`, `better-sqlite3` or `async_hooks` specifier and no unresolved file.
- [ ] **Step 2: Run** `pnpm --filter @relay/store-sqlite test -- op-sqlite`. Expected: FAIL.
- [ ] **Step 3: Implement** the adapter from the spike's `src/offthread/sqlite/op-sqlite-like.ts`, split into binding (`op-sqlite-bind.ts`) and statement/database (`op-sqlite-as-expo.ts`).
- [ ] **Step 4: Run** `pnpm --filter @relay/store-sqlite test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(store-sqlite): open the store on op-sqlite with mobile pragmas`

## Task 4: Hermes-safe IDNA

**Files:**

- Create: `packages/mail-core/src/parser/punycode-domain-to-ascii.ts`, `packages/mail-core/src/types/punycode.d.ts` (module `'punycode/punycode.js'`)
- Delete: `packages/mail-core/src/parser/whatwg-domain-to-ascii.ts`
- Modify: `packages/mail-core/src/parser/domain-to-ascii.ts`, `src/parser/url-domain-to-ascii.ts`, `packages/mail-core/package.json` (remove `whatwg-url` and `@types/whatwg-url`, add `punycode` 2.3.1 and `@types/punycode` 2.1.4)
- Test: `packages/mail-core/test/parser/domain-to-ascii.test.ts` (extend), `test/parser/punycode-domain-to-ascii.test.ts`

**Interfaces:**

- Produces: `createPunycodeDomainToAscii(UrlCtor: typeof URL): (domain: string) => string`; `domainToAsciiKind: 'url' | 'punycode'` (which path the runtime chose at load; `'url'` on Node). `domainToAscii` keeps its contract.

- [ ] **Step 1: Write failing tests**
  - `punycode-domain-to-ascii.test.ts`, for every input of the existing domain list (`example.com`, `127.1`, `bücher.example`, `BÜCHER.example`, `例え.テスト`, `xn--bcher-kva.example`, `faß.de`, `straße.de`, `a..b`, `''`, `ex ample.com`, `-lead.example`, `ab--c.example`, `例え。テスト`): `matches node:url domainToASCII through the punycode path`, comparing `createPunycodeDomainToAscii(URL)(input)` with `domainToASCII` from `node:url` (test only). Inputs where Node's UTS 46 mapping differs from NFKC plus punycode (if any) are listed in an explicit `KNOWN_DIFFERENCES` table with the exact expected output, so the difference is visible, not silent.
  - `does not load whatwg-url`: `walkImportGraph`-style scan of `src/parser` finds no `whatwg-url` specifier, and `package.json` has no `whatwg-url` dependency.
  - `domain-to-ascii.test.ts`: `expect(domainToAsciiKind).toBe('url')` on Node, so desktop keeps the native path byte-identical.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- domain-to-ascii punycode-domain-to-ascii`. Expected: FAIL.
- [ ] **Step 3: Implement** per label: lowercase, `normalize('NFKC')`, map `。．｡` to `.`, `toASCII` from `punycode/punycode.js`, then pass the ASCII host through the runtime `URL` host parser (`new URL('http://' + ascii).hostname`) so IPv4 shorthand and forbidden characters behave like Node; any failure returns `''`. `domainToAscii` picks the URL path when the runtime URL supports IDNA (existing detection), otherwise the punycode path. Remove whatwg-url.
- [ ] **Step 4: Run** `pnpm --filter @relay/mail-core test` and `pnpm --filter @relay/local-runtime test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(mail-core): replace whatwg-url with a Hermes-safe punycode fallback`

## Task 5: Hermes date patches for imapflow and mailparser

**Files:**

- Create: `patches/imapflow@1.7.8.patch`, `patches/mailparser@3.7.5.patch` (via `pnpm patch imapflow@1.7.8` / `pnpm patch-commit`, same for mailparser), root `package.json` `pnpm.patchedDependencies` entries
- Create: `packages/mail-core/test/hermes/hermes-date.ts`
- Test: `packages/mail-core/test/hermes/hermes-date-parsing.test.ts`

**Interfaces:**

- Produces (inside each patched file, no exports): `relayParseMailDate(value: string): Date`. It returns `new Date(value)` unchanged unless the runtime is Hermes (`typeof globalThis.HermesInternal === 'object' && globalThis.HermesInternal !== null`, read on every call). Only on Hermes and only when `new Date(value)` is invalid, it normalizes IMAP `DD-Mon-YYYY HH:MM:SS +ZZZZ` and RFC 5322 `[Day, ]D Mon YYYY HH:MM[:SS] (+ZZZZ|UT|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|Z)` (comments in parentheses stripped) to ISO 8601 and parses that. Gating on Hermes, not on "invalid in V8", is what makes desktop provably byte-identical: V8's legacy parser rejects some strings the normalizer would accept (for example out-of-range days), and those must keep today's raw-string or `new Date()` fallback on desktop.
- Patched sites: imapflow `lib/tools.js` INTERNALDATE (~780), `parseEnvelope` date (~940), `toValidDate` (~1309); mailparser `lib/mail-parser.js` date header (~330, which today falls back to `new Date()`).

- [ ] **Step 1: Write failing tests**
  - `hermes-date.ts`: `class HermesDate extends Date` whose constructor, given one string that is not ISO 8601 (`/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/`), behaves like `new Date(NaN)`; every other call delegates to `Date`. This stands in for Hermes's parser. `stubHermes()` stubs both `Date` (`HermesDate`) and `HermesInternal` (`{}`) with `vi.stubGlobal`.
  - `hermes-date-parsing.test.ts`, each Hermes case with `stubHermes()` and `vi.unstubAllGlobals()` after:
    - `keeps the real INTERNALDATE`: parse `* 1 FETCH (UID 7 INTERNALDATE "02-Dec-2026 23:20:42 +0000")` with imapflow's `lib/handler/imap-handler.js` parser and run `tools.formatMessageResponse`; `internalDate` is a Date with `toISOString() === '2026-12-02T23:20:42.000Z'`.
    - `keeps the envelope date`: `tools.parseEnvelope` with `'Tue, 1 Dec 2026 10:00:00 +0100 (CET)'` gives `2026-12-01T09:00:00.000Z`.
    - `keeps the header date in mailparser`: `simpleParser` of a message with `Date: 1 Dec 2026 10:00:00 +0100` gives `date.toISOString() === '2026-12-01T09:00:00.000Z'`, not the current time.
    - `normalizes obsolete zones`: `'1 Dec 2026 10:00 EST'` gives `2026-12-01T15:00:00.000Z`.
    - `leaves garbage invalid`: imapflow keeps the raw string for `'not a date'` as it does today.
    - `does not normalize without HermesInternal`: only `Date` stubbed with `HermesDate`, no `HermesInternal`; the INTERNALDATE stays the raw string, as it would on an unpatched runtime.
    - Without any stub (`desktop parsing is unchanged`): the valid inputs above give exactly `new Date(input)`.
    - `desktop parsing is unchanged for malformed dates` (no stub, `vi.useFakeTimers({ now: new Date('2026-12-03T12:00:00Z') })`): for `'not a date'`, `''`, `'32-Dec-2026 10:00:00 +0000'`, `'1 Foo 2026 10:00 +0100'`, `'Tue, 1 Dec 2026 25:61:00 +0100'`, `'1 Dec 2026 10:00 XYZ'`, `'02-Dec-2026 23:20:42'` (no zone) the imapflow results (INTERNALDATE, envelope date, `toValidDate`) and the mailparser `date` equal a table of expected values captured from the unpatched libraries on Node 22 before Step 3 (raw string, `Invalid Date` or the fake "now"), stored in the test file.
  - Step 1 also records that table: run the malformed inputs against the unpatched libraries once and paste the results as literals.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- hermes-date-parsing`. Expected: FAIL.
- [ ] **Step 3: Implement** both patches with `pnpm patch`; keep each patch minimal (the helper plus the call sites, each site replacing `new Date(x)` with `relayParseMailDate(x)` and nothing else). Remove nothing else.
- [ ] **Step 4: Run** `pnpm install --frozen-lockfile` (patch hashes in the lockfile), `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(mail-core): parse IMAP and header dates on Hermes through pnpm patches`

## Task 6: local-runtime overrides, mobile defaults and portable infrastructure

**Files:**

- Move (`git mv`): `packages/local-runtime/test/support/disabled-extensions.ts` -> `src/composition/disabled-extensions.ts`, `test/support/unavailable-google.ts` -> `src/oauth/unavailable-google.ts`, `apps/desktop/src/main/infra/random-id-generator.ts`, `structured-logger.ts`, `log-sink.ts`, `system-clock.ts` -> `packages/local-runtime/src/infra/`
- Create: `packages/local-runtime/src/composition/no-upload-attachments.ts`, `src/composition/unavailable-unsubscribe-sender.ts`
- Modify: `src/composition/local-core-input.ts`, `src/composition/local-engine-services.ts`, `src/index.ts`, every import site in `apps/desktop` and `packages/local-runtime/test`
- Modify: `packages/local-runtime/src/settings/device-settings-store.ts`, `packages/local-runtime/package.json` (export `"./testing": "./test/support/index.ts"`, used only as a devDependency by `@relay/client`, `@relay/mobile-core` and `@relay/mobile-native` tests)
- Create: `packages/local-runtime/test/support/index.ts` (re-exports the memory secret store, memory JSON document, memory log sink, manual time, GreenMail helpers and the local-core harness)
- Test: `packages/local-runtime/test/composition/local-core-overrides.test.ts`, `test/composition/local-core-lifecycle.test.ts`, `test/settings/device-settings-defaults.test.ts`, `test/infra/random-id-generator.test.ts` (moved desktop test if one exists, otherwise new)

**Interfaces:**

- Produces:
  - `LocalCoreInput.unsubscribeSender?: UnsubscribeSender` (default `new HttpsUnsubscribeSender()`), `LocalCoreInput.attachmentExtractor?: AttachmentExtractor` (default `new MailparserAttachmentExtractor()`).
  - `disabledExtensions(): LocalEngineExtensions`, `noAiRunners`, `disabledCalendar`, `unconfiguredGoogleClient`, `refusingGoogleAuthorizer` exported from `src`.
  - `noUploadAttachments(): LocalAttachments` (`put` rejects with `ValidationError('Prílohy sa v telefóne zatiaľ neposielajú')`, `get` resolves `null`, `delete` resolves `false`, blob catalog lists nothing and deletes nothing).
  - `unavailableUnsubscribeSender: UnsubscribeSender` (rejects with `NotImplementedError`).
  - `@relay/local-runtime/testing`: the in-memory ports and GreenMail helpers above, so other packages' tests do not reach into `test/support` by relative path.
  - `new DeviceSettingsStore(file, defaults?: DeviceSettings)` (default `DEFAULT_DEVICE_SETTINGS`, so desktop is unchanged).
  - `RandomIdGenerator` using `globalThis.crypto.randomUUID()` (same prefixes as today), `StructuredLogger`, `LogSink`, `systemClock` from `src/infra`.
  - Lifecycle contract on `LocalCore` (documented by tests, not comments): the caller calls `core.start()` and then `core.background.start()`; `core.close()` stops background work and sessions but does not close the store; the caller calls `store.close()` after `core.close()`.
- Consumed by: Task 7, Task 13.

- [ ] **Step 1: Write failing tests**
  - `local-core-overrides.test.ts` (harness from `test/support/local-core-harness.ts`, GreenMail):
    - `uses the given unsubscribe sender`: a recording sender (a real `UnsubscribeSender` implementation in `test/support`, it is a third-party HTTPS boundary) receives the request when `services.unsubscribe` runs on a GreenMail message with `List-Unsubscribe-Post`.
    - `uses the given attachment extractor`: a counting extractor wrapping `MailparserAttachmentExtractor` is called once when reading a received attachment's content.
    - `refuses uploads with the Slovak message`: `noUploadAttachments().store.put(userId, upload)` rejects with `ValidationError` and message `Prílohy sa v telefóne zatiaľ neposielajú`; `get` resolves `null`.
  - `device-settings-defaults.test.ts`: `uses the given defaults when the document is empty`: `new DeviceSettingsStore(emptyMemoryDocument, { ...DEFAULT_DEVICE_SETTINGS, offlineWindow: '3m' }).get()` resolves `offlineWindow: '3m'`; without the argument it stays `DEFAULT_OFFLINE_WINDOW`.
  - `local-core-lifecycle.test.ts`:
    - `does not start background work on its own`: after `core.start()` no account sync runs until `core.background.start()` (manual timers advanced 10 minutes, GreenMail mail not synced).
    - `close leaves the store open for the caller`: after `await core.close()`, `store.repositories.accounts.list(userId)` still resolves; after `store.close()` it rejects.
  - `random-id-generator.test.ts`: ids have the existing prefix format and 1000 ids are unique, with `node:crypto` absent from the module graph.
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test -- local-core-overrides local-core-lifecycle device-settings-defaults random-id-generator`. Expected: FAIL.
- [ ] **Step 3: Implement** the overrides in `createLocalEngineServices`, the moves (no desktop re-export shims) and the two small adapters.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime test` and `pnpm --filter @relay/desktop test`. Expected: PASS with unchanged desktop expectations.
- [ ] **Step 5: Commit** `refactor(local-runtime): accept mobile overrides and own the portable infrastructure`

## Task 7: Move the IPC routers and local handlers into local-runtime

**Files:**

- Move (`git mv`): `apps/desktop/src/main/ipc/invoke-router.ts`, `stream-router.ts`, `to-api-error.ts`, `transport-failure.ts` -> `packages/local-runtime/src/ipc/`; `apps/desktop/src/main/handlers/merge-handlers.ts` and all 19 files in `handlers/local/` -> `packages/local-runtime/src/handlers/`; `apps/desktop/src/main/events/hub-stream.ts` -> `packages/local-runtime/src/events/`; `apps/desktop/test/main/invoke-router.test.ts` and the stream router and local handler tests -> `packages/local-runtime/test/ipc/`
- Create: `packages/local-runtime/src/handlers/local-handlers.ts`, `src/ipc/ipc-error-reporter.ts`, `src/encoding/base64.ts`
- Modify: `apps/desktop/src/main/composition/compose-ipc.ts`, `src/handlers/local/attachment-handlers.ts` (after move), `packages/local-runtime/src/index.ts`, `packages/local-runtime/package.json` (export `"./ipc": "./src/ipc/index.ts"`)
- Test: `packages/local-runtime/test/ipc/local-handlers.test.ts`, `test/encoding/base64.test.ts`

**Interfaces:**

- Produces (from `@relay/local-runtime/ipc`):
  - `IpcInvokeRouter`, `IpcStreamRouter`, `IpcInvokeHandlers`, `IpcStreamHandlers`, `IpcErrorReporter`, `mergeInvokeHandlers`, `mergeStreamHandlers` (moved unchanged).
  - `interface LocalIpcDeps { userId; services: EngineServices; sync: SyncTrigger; history: HistoryProgressList; hub: EventHub<RealtimeEvent> }` (moved from compose-ipc).
  - `createLocalInvokeHandlers(deps: LocalIpcDeps): IpcInvokeHandlers` (the full set desktop uses today), `createLocalMailHandlers(deps: LocalIpcDeps): IpcInvokeHandlers` (threads, messages, search, labels, sync, attachments, accounts, folders, settings: the mobile subset; calendar, AI jobs, tasks, task systems, Google calendar, compose and draft attachments are absent and answer `not_implemented` through the router), `createLocalStreamHandlers(hub): IpcStreamHandlers` (`local.events`).
  - `createIpcErrorReporter(logger?: Logger): IpcErrorReporter` (today's `errorReporter`).
  - `encodeBase64(bytes: Uint8Array): string`, `decodeBase64(value: string): Uint8Array` (portable, no `Buffer`).
- Consumed by: Task 13 (CoreHost), desktop compose-ipc.

- [ ] **Step 1: Write failing tests**
  - `local-handlers.test.ts` (local-core harness, GreenMail):
    - `serves the mail subset through the router`: `new IpcInvokeRouter(createLocalMailHandlers(deps)).dispatch({ channel: 'local.accounts.list', input: undefined })` resolves `{ ok: true, data: [] }`.
    - `answers not_implemented for calendar channels on mobile`: `local.calendar.*` channel -> `{ ok: false, error: { code: 'not_implemented' } }`.
    - `keeps the full desktop set`: the key set of `createLocalInvokeHandlers(deps)` equals the 19-factory merge (snapshot of sorted channel names taken before the move).
    - `returns attachment content as base64 without Buffer`: deliver a GreenMail mail with a 3-byte attachment `[0, 255, 16]`; `local.attachments.content` returns `contentBase64 === 'AP8Q'`.
  - `base64.test.ts`: round-trips random byte arrays of lengths 0 to 70 000 and matches `Buffer.from(bytes).toString('base64')` (test only).
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test -- local-handlers base64`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the two factories and `encodeBase64` in the attachment handler; desktop `composeIpc` calls `createLocalInvokeHandlers`, `createLocalStreamHandlers` and `createIpcErrorReporter`, and keeps its Electron-only handlers and `register-ipc.ts`/`trusted-sender.ts`.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/desktop typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(local-runtime): own the IPC routers and local mode handlers`

## Task 8: Move LocalMailClient into @relay/client

**Files:**

- Move (`git mv`): `apps/desktop/src/renderer/src/data/local/LocalMailClient.ts`, `local-calendar-client.ts`, `local-google-calendar-client.ts`, `local-task-system-client.ts`, `attachment-file.ts` -> `packages/client/src/local/` (file names kebab-case: `local-mail-client.ts`)
- Create: `packages/client/src/local/index.ts`
- Modify: `packages/client/package.json` (export `"./local": "./src/local/index.ts"`, peer `react` widened to `19.2.9 || 19.3.0`), `apps/desktop/src/renderer/src/session/services.ts` and other import sites
- Test: `packages/client/test/local/local-mail-client.test.ts`

**Interfaces:**

- Produces: `createLocalMailClient(bridge: RelayBridge, attachmentFiles?: AttachmentFileFactory): MailClient`; `type AttachmentFileFactory = (content: LocalAttachmentContent) => AttachmentFile`; `blobAttachmentFile: AttachmentFileFactory` (today's `attachmentFileOf`, default). The `./local` entry imports no React and no DOM-only API at load.
- Consumed by: Task 15 (mobile composition passes `refusingAttachmentFile`, which throws `MailClientError({ code: 'not_implemented', ... })` so `downloadAttachment` rejects; PR 2b opens attachments through its own opener instead).

- [ ] **Step 1: Write failing tests** `local-mail-client.test.ts` with a bridge built from the real `IpcInvokeRouter` over `createLocalMailHandlers` (local-runtime as devDependency, local-core harness without GreenMail):
  - `maps an error result to MailClientError`: `getThread` of an unknown id rejects with `MailClientError` whose `code` is `not_found`.
  - `forwards realtime events from local.events`: an event emitted on `core.hub` reaches a listener registered through the client's event subscription.
  - `uses the given attachment file factory`.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- local-mail-client`. Expected: FAIL.
- [ ] **Step 3: Implement** the move and the factory parameter.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/desktop typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(client): share the local mail client with mobile`

## Task 9: Provider presets and account form rules in @relay/client

**Files:**

- Move (`git mv`): `packages/mail-core/src/presets/*` -> `packages/client/src/accounts/provider-presets/` (not `rules/presets.ts`, which holds the remind presets; remove the `./presets` export from `packages/mail-core/package.json`, desktop is its only user); `apps/desktop/src/renderer/src/lib/provider-presets.ts` (preset hints), `features/accounts/account-form.ts`, `server-summary.ts`, the pure parts of `suggested-sender-name.ts` (`optionalText`, `suggestSenderName`) -> `packages/client/src/accounts/`; tests `apps/desktop/src/renderer/test/account-form.test.ts`, `packages/mail-core/test/presets/guess-settings.test.ts` -> `packages/client/test/accounts/`
- Create: `packages/client/src/accounts/connection-problem.ts`, `src/accounts/connection-security.ts`, `src/accounts/index.ts`
- Modify: `packages/client/package.json` (export `"./accounts"`), `src/accounts/account-form.ts` (after the move: optional security argument), desktop import sites (the session-store hook stays in desktop)
- Test: `packages/client/test/accounts/connection-problem.test.ts`, `test/accounts/account-form-security.test.ts`

**Interfaces:**

- Produces: `withGuessedServers`, `EMPTY_ACCOUNT_FORM`, `serverSummary`, `optionalText`, `suggestSenderName`, presets and `guessSettings` (moved unchanged); `validateAccountForm(values: AccountFormValues, security?: ServerSecurity): FormResult` (without `security` the port rule stays exactly as today: `secure` only for IMAP 993 and SMTP 465, which is what desktop calls; with `security` the chosen values decide `secure`); `type ConnectionSecurity = 'tls' | 'starttls'`; `interface ServerSecurity { readonly imap: ConnectionSecurity; readonly smtp: ConnectionSecurity }`; `DEFAULT_SERVER_SECURITY: ServerSecurity = { imap: 'tls', smtp: 'tls' }`; `securityOfSettings(settings: ImapSmtpSettings): ServerSecurity` (for presets). The validated `settings` are what `testConnection` and `createAccount` receive, so the choice flows through both without new parameters. There is no "none" option: `ServerEndpoint` has only `secure: boolean`, and `secure: false` means STARTTLS is required (mail-core sets `doSTARTTLS`/`requireTLS`) unless the whole core runs with `allowPlaintextMail`, which mobile keeps `false`; a per-account plaintext choice would need a domain schema change and is out of scope; `type ConnectionProblemKind = 'unreachable' | 'login' | 'certificate' | 'other'`; `interface ConnectionProblem { readonly kind: ConnectionProblemKind; readonly protocol: 'imap' | 'smtp'; readonly message: string }`; `classifyConnectionTest(result: ConnectionTestResult): readonly ConnectionProblem[]`; `classifyConnectionError(error: unknown): readonly ConnectionProblem[]` (for the `ProviderError` text from `createAccount`).
- Slovak copy: unreachable `Server {host} je nedostupný. Skontrolujte adresu a port.`; login `Prihlásenie zlyhalo. Skontrolujte e-mail a heslo.`; certificate `Certifikát servera nie je dôveryhodný.`; other `Pripojenie k serveru zlyhalo.` (prefixed `IMAP:` / `SMTP:` when both are shown).

- [ ] **Step 1: Write failing tests** `connection-problem.test.ts`, `classifies connection failures` for the raw texts GreenMail and Node produce (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, `Invalid credentials`, `AUTHENTICATIONFAILED`, `535 Authentication failed`, `self-signed certificate`, `unable to verify the first certificate`, `CERT_HAS_EXPIRED`, `Hostname/IP does not match certificate's altnames`, an unknown text), and the combined `ProviderError` message `Could not connect to x: IMAP: ...; SMTP: ...` split into two problems. Moved tests keep their assertions.
  - `account-form-security.test.ts`: `uses the chosen security instead of the port`: IMAP 3993 with `tls` -> `secure: true`, IMAP 993 with `starttls` -> `secure: false`, SMTP 3465 with `tls` -> `secure: true`, SMTP 587 with `starttls` -> `secure: false`; `desktop port inference is unchanged`: without the argument 993 and 465 -> `secure: true`, 143, 587, 3993 and 3465 -> `secure: false`; `reads the security of a preset`: `securityOfSettings(guessSettings('a@gmail.com'))` equals `{ imap: 'tls', smtp: 'tls' }`.
  - Desktop regression: `apps/desktop/src/renderer/test/features-units.test.ts` (it stays in desktop and only changes its import to `@relay/client/accounts`) gets one new case in `account form ports`: `infers TLS from the port only`: `validateAccountForm` with IMAP 3993 / SMTP 3465 gives `secure: false` for both and 993 / 465 gives `true`. Desktop `use-add-account.ts` keeps calling `validateAccountForm(values)` with no security argument.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- accounts`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the classifier (table of regex -> kind, one file) and the security argument (a guard picks the chosen value when `security` is given, otherwise the port rule).
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/desktop test`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(client): share provider presets and account form rules`

## Task 10: @relay/react-native-node shims and worker globals

**Files:**

- Create: `packages/react-native-node/package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`
- Create: `src/shims/buffer.ts`, `process.ts`, `crypto.ts`, `util.ts`, `url.ts`, `os.ts`, `dns.ts`, `dns-promises.ts`, `async-hooks.ts`, `empty.ts`
- Create: `src/globals/install-worker-globals.ts`, `src/globals/secure-random.ts`, `src/globals/text-codec.ts`, `src/globals/base64-globals.ts`
- Create: `src/metro/node-aliases.cjs` (export `"./metro"`)
- Test: `test/shims/buffer.test.ts`, `crypto.test.ts`, `util-url.test.ts`, `test/globals/install-worker-globals.test.ts`, `test/metro/node-aliases.test.ts`

**Interfaces:**

- Produces:
  - Shims matching the Node API surface imapflow, mailparser, nodemailer and our packages use: `buffer` (buffer 6.0.3 plus `base64url` and `subarray` returning a `Buffer`), `process` (process 0.11.10 with microtask `nextTick`, `env: {}`, `platform: 'ios'`), `crypto` (`createHash` md5/sha1/sha256/sha512, `createHmac`, `randomBytes`, `randomUUID`, `timingSafeEqual` over @noble/hashes 2.4.0 and `globalThis.crypto.getRandomValues`), `util` (util 0.12.5 plus `isDeepStrictEqual`), `url` (url 0.11.4 plus `domainToASCII`/`domainToUnicode` on punycode 2.3.1, `URL`/`URLSearchParams` from globals), `os`, `dns` (passthrough lookup, the socket host resolves names), `async_hooks` (`AsyncLocalStorage` without `node:async_hooks`), `empty` (for `fs`, `child_process`, `http`, `https`, `worker_threads`, `diagnostics_channel`, `better-sqlite3`).
  - `nodeAliases(shimRoot?: string): Record<string, string>`: `net`, `tls` (Task 11), the shims above, `stream` -> readable-stream 4.8.0, `events` -> events 3.3.0, `path` -> path-browserify 1.0.1, `zlib` -> browserify-zlib 0.2.0, `string_decoder` -> string_decoder 1.3.0; keys with and without `node:`.
  - `interface NativeRandom { (target: ArrayBuffer, byteOffset: number, byteLength: number): void }`, `installWorkerGlobals(native: { getRandomValues: NativeRandom | undefined; log?: (level: string, line: string) => void }): void`. Installs `URL`/`URLSearchParams` from whatwg-url-without-unicode 8.0.0 (host parsing delegated to the punycode path so IDN hosts work), `EventTarget`/`Event` from event-target-shim 6.0.2, `structuredClone` from @ungap/structured-clone 1.4.0, `atob`/`btoa`, `TextEncoder`/`TextDecoder` (utf-8 and latin1), `setInterval`/`clearInterval` when missing, and `crypto.getRandomValues`/`crypto.randomUUID` backed only by `native.getRandomValues`. When `native.getRandomValues` is undefined it installs a `getRandomValues` that throws `Error('Secure random source is not available')` at call time and reports it once through `log`; there is no seeded or expanded fallback. Arrays over 65 536 bytes throw `QuotaExceededError` like the Web Crypto spec. Existing globals are never replaced.
- Consumed by: Task 11, Task 14 (Metro), Task 15 (worker boot).

- [ ] **Step 1: Write failing tests**
  - `buffer.test.ts`: `Buffer.from('aGk', 'base64url').toString() === 'hi'`, `toString('base64url')`, `subarray(...)` is a `Buffer` with `readUInt32BE`, `Buffer.concat`, latin1 round-trip, each compared with Node's `Buffer`.
  - `crypto.test.ts`: `createHash('md5'|'sha1'|'sha256').update('abc').digest('hex'|'base64')` and `createHmac('md5', 'key').update('msg').digest('hex')` equal `node:crypto` output; `randomBytes(32)` has 32 bytes and two calls differ.
  - `util-url.test.ts`: `isDeepStrictEqual` cases; `url.domainToASCII('bücher.example') === 'xn--bcher-kva.example'`.
  - `install-worker-globals.test.ts` (runs on a fresh object passed as the target global, so Node's own globals are untouched; the native function is a stub because it is the native boundary):
    - `fills getRandomValues from the native source`: the stub receives the view's buffer, offset and length; a `Uint8Array(16)` subarray at offset 4 is filled in place.
    - `refuses to produce random values without a native source`: `getRandomValues` throws `Secure random source is not available` and `log` is called once.
    - `rejects requests over 65536 bytes`.
    - `installs URL without whatwg-url`: `new URL('http://bücher.example/a?b=1').hostname === 'xn--bcher-kva.example'` and the module graph of `install-worker-globals.ts` has no `whatwg-url` specifier.
    - `decodes latin1 and utf-8`, `keeps an existing global`.
  - `node-aliases.test.ts`: every alias path exists on disk, `node:net` and `net` map to the same file, no alias points into `node_modules/whatwg-url`.
- [ ] **Step 2: Run** `pnpm --filter @relay/react-native-node test`. Expected: FAIL.
- [ ] **Step 3: Implement** from the two spikes' shims and `worker-polyfills.ts`, replacing the seeded SHA-256 random with the native source and the spike's `mini-url` with whatwg-url-without-unicode.
- [ ] **Step 4: Run** `pnpm --filter @relay/react-native-node test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(react-native-node): add Node shims and worker globals for Hermes`

## Task 11: Socket relay with STARTTLS and direct TLS

**Files:**

- Create: `packages/react-native-node/src/sockets/socket-protocol.ts`, `relay-socket.ts`, `socket-link.ts`, `net-shim.ts`, `tls-shim.ts`, `socket-host.ts`, `host-socket-state.ts`, `starttls-watch.ts`, `raw-socket.ts`, `socket-errors.ts`, `dev-trust.ts`
- Create: `packages/react-native-node/test/fixtures/greenmail-cert.pem`, `test/fixtures/starttls-cert.pem`, `test/fixtures/starttls-key.pem`
- Create: `packages/react-native-node/test/support/node-raw-socket-factory.ts`, `test/support/scripted-raw-socket.ts`, `test/support/starttls-server.ts`, `test/support/test-certificates.ts`, `test/support/index.ts`
- Modify: `src/metro/node-aliases.cjs` (`net`, `tls`, `node:net`, `node:tls`), `package.json` (exports `"./sockets"`, `"./package.json"` (so the app config can locate the fixtures) and `"./testing": "./test/support/index.ts"` for `nodeRawSocketFactory`, `startStartTlsServer` and the test certificates, used only by mobile-core and app tests and the app's E2E script)
- Test: `packages/react-native-node/test/sockets/socket-host-starttls.test.ts`, `test/sockets/socket-relay.greenmail.test.ts`, `test/sockets/socket-protocol.test.ts`, `test/sockets/dev-trust.test.ts`

**Interfaces:**

- Produces:
  - `SocketToHostSchema` (zod discriminated union): `connect { id, host, port, tls: boolean, servername?: string }`, `write { id, data: ArrayBuffer }`, `upgrade { id, servername }`, `pause { id }`, `resume { id }`, `end { id }`, `destroy { id }`. The worker never sends trust material; pins are decided by the host. `SocketToWorkerSchema`: `connected { id, authorized: boolean }`, `data { id, data: ArrayBuffer }`, `secured { id }`, `error { id, code, message }`, `closed { id }`, `drain { id }`.
  - `interface SocketLink { post(message: SocketToHost): void; receive(message: unknown): void }`, `createSocketLink(post: (message: SocketToHost) => void): SocketLink` (invalid incoming messages are dropped and logged, never thrown).
  - `net-shim` and `tls-shim` expose `connect`, `createConnection`, `Socket`, `TLSSocket`, `isIP` over a module-level link set by `installSocketLink(link)`; `RelaySocket extends Duplex` (readable-stream) with Node socket events and properties used by imapflow/nodemailer (`setTimeout`, `setKeepAlive`, `setNoDelay`, `remoteAddress`, `authorized`, `encrypted`, `bytesReceived`). `tls-shim` `connect({ socket })` on a relay socket sends `upgrade` and emits `secureConnect` when `secured` arrives.
  - `interface RawTlsOptions { readonly servername: string; readonly pinnedCertificatePem?: string }`.
  - `interface RawSocket { write(data: Uint8Array): void; holdReads(): void; readNext(): void; releaseReads(): void; startTls(options: RawTlsOptions): void; end(): void; destroy(): void; on(event: 'data' | 'error' | 'close' | 'drain', listener: (value?: unknown) => void): void }`. `holdReads` stops issuing native reads after the one in flight without buffering anything on the JS side; `readNext` allows exactly one more native read and holds again; `releaseReads` reads continuously again; `startTls` upgrades the same native socket in place.
  - `interface RawSocketFactory { connect(options: { host: string; port: number; tls?: RawTlsOptions }, onConnect: () => void): RawSocket }`.
  - `class SocketHost { constructor(factory: RawSocketFactory, post: (message: SocketToWorker) => void, trust: DevTrust); receive(message: unknown): void; closeAll(): void }`.
  - `interface DevTrustPin { readonly port: number; readonly certificatePem: string }`, `interface DevTrust { pinFor(host: string, port: number): string | undefined }`, `createDevTrust(pins: readonly DevTrustPin[]): DevTrust` (validates each PEM with zod as one `-----BEGIN CERTIFICATE-----` block, because react-native-tcp-socket raises an Objective-C exception on an unparsable `ca`; returns a pin only when `isLoopbackHost(host)` and the port matches), `NO_DEV_TRUST: DevTrust` (never pins), `isLoopbackHost(host: string): boolean` (`localhost`, `127.0.0.1`, `::1`).
- Behavior (STARTTLS lives in the host, not in a tcp-socket patch; the facts below come from react-native-tcp-socket 6.4.3 and CocoaAsyncSocket as used by the spikes):
  - Why reads must be held: GCDAsyncSocket starts TLS only after every read queued before `startTLS` has completed, and tcp-socket keeps one open-ended read queued at all times, so a STARTTLS upgrade deadlocks unless no read is pending. tcp-socket's JS `Socket.pause()` cannot be used for this: it also parks every later `data` event in the wrapper's `_pausedDataEvents`, so the server's `OK`/`220` would never reach the worker. The app adapter therefore calls the native `TcpSockets.pause(id)`/`resume(id)` directly (Task 15), which only stops re-issuing native reads.
  - Arming: when a `write` is exactly one command line `^(\S+ )?STARTTLS\r\n$` (case-insensitive; imapflow writes `A1 STARTTLS`, nodemailer writes `STARTTLS`), `starttls-watch.ts` arms a watch (`{ kind: 'imap', tag }` or `{ kind: 'smtp' }`) and the host calls `raw.holdReads()` before `raw.write(...)`, so the hold is in place before any reply can arrive.
  - Forwarding: every incoming `data` chunk is posted to the worker unchanged and fed to the watch. The reply is complete at a CRLF-terminated line that starts with `<tag> ` (IMAP) or matches `^\d{3} ` (SMTP; `220-` continuation lines are not final). While incomplete the host calls `raw.readNext()` after each chunk, so a reply split over any number of chunks is read and forwarded in full; once complete the host stays held with no read pending.
  - Trigger: the worker decides. After imapflow or nodemailer has read the `OK`/`220`, `tls-shim` sends `upgrade { id, servername }`. In the held-and-complete state the host calls `raw.startTls({ servername, pinnedCertificatePem: trust.pinFor(host, port) })`, then `raw.releaseReads()` (the native read is queued behind the TLS packet), then posts `secured`. An `upgrade` in any other state posts `error { code: 'EPROTO' }` and destroys the socket.
  - Success signal: iOS react-native-tcp-socket emits no event when an already connected socket finishes `startTLS` (`socketDidSecure` reports `connect` only while `_connecting`), and wrapping it in `new TLSSocket(raw)` adds a second JS listener set on the same native id and still no event. The spike faked `secureConnect` with `setTimeout(0)`. The host therefore posts `secured` right after issuing `startTLS`: GCDAsyncSocket queues every later write behind the TLS packet, so no worker byte leaves in plaintext after the upgrade, and a failed handshake arrives as native `error` then `close`, which the host maps to `error` (certificate texts to `DEPTH_ZERO_SELF_SIGNED_CERT`/`UNABLE_TO_VERIFY_LEAF_SIGNATURE`, a close without error to `ECONNRESET`) followed by `closed`, so nothing stays pending.
  - Refusal: a `write` while held after a complete reply (server answered `NO`/`454` and the client continues or quits in plaintext) disarms the watch and calls `releaseReads()` (unless flow-paused) before writing.
  - Flow control: `pause`/`resume` from the worker map to `holdReads`/`releaseReads` and are tracked separately (`host-socket-state.ts`), so a backpressure `resume` never releases a socket held for the upgrade.
  - Direct TLS: when `tls.connect` wraps a relay socket that has received no bytes and has no armed watch (nodemailer 465 through `getSocket`), the host destroys it and reconnects with `tls: { servername, pinnedCertificatePem: trust.pinFor(host, port) }`; here `connected` is real (tcp-socket emits `connect` from `socketDidSecure` during the initial handshake).
  - `rejectUnauthorized: false` from callers is ignored; certificate checks stay on. Without a pin iOS verifies the system trust against the connect host.
  - iOS errors map to Node codes in `socket-errors.ts` (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, `ECONNRESET`, certificate failures to `DEPTH_ZERO_SELF_SIGNED_CERT` or `UNABLE_TO_VERIFY_LEAF_SIGNATURE`), so Task 9's classifier sees the same texts as on desktop.
- `nodeRawSocketFactory` (over `node:net`/`node:tls`, test only) implements `RawSocketFactory` with the iOS pin semantics (`ca` = the pin plus `checkServerIdentity: () => undefined`, so only the exact pinned certificate passes), so the relay runs against GreenMail and the STARTTLS test server in Vitest. `scriptedRawSocket()` is a `RawSocket`/`RawSocketFactory` that records every call and lets a test push `data`, `error` and `close`; it stands in for react-native-tcp-socket, the third-party native boundary. `startStartTlsServer({ protocol: 'smtp' | 'imap', port?: number })` is a real local `node:net` server that greets, answers `STARTTLS`, upgrades with `new tls.TLSSocket(socket, { isServer: true, ... })` using the STARTTLS test certificate and then answers `EHLO`/`CAPABILITY`, `AUTH PLAIN`/`LOGIN` (accepts any credentials), `NOOP`, `QUIT`/`LOGOUT`. It exists because GreenMail 2.1.15 does not offer STARTTLS (checked: neither 3143 nor 3025 advertises it, and both reject the command).

- [ ] **Step 0: Create the certificate fixtures** (they are needed by Tasks 13, 15, 16 and 17):
  - `pnpm test:infra:up`, then `openssl s_client -connect 127.0.0.1:3993 -showcerts </dev/null | openssl x509 -outform PEM > packages/react-native-node/test/fixtures/greenmail-cert.pem` (GreenMail 2.1.15 ships a fixed self-signed certificate in its jar).
  - `openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -keyout packages/react-native-node/test/fixtures/starttls-key.pem -out packages/react-native-node/test/fixtures/starttls-cert.pem` (test-only key, never used outside tests and the E2E variant).
  - `test-certificates.ts` exports `GREENMAIL_CERT_PEM`, `STARTTLS_CERT_PEM`, `STARTTLS_KEY_PEM` read from those files and `TEST_TRUST_PINS: readonly DevTrustPin[]` (`3993` and `3465` -> GreenMail, `3587` -> STARTTLS server).
- [ ] **Step 1: Write failing tests**
  - `socket-host-starttls.test.ts` (`SocketHost` over `scriptedRawSocket()`, worker messages collected from `post`):
    - `holds reads before writing the STARTTLS command`: worker `write` of `A1 STARTTLS\r\n`; the recorded calls are `holdReads` then `write`.
    - `forwards a fragmented STARTTLS reply completely before the upgrade`: push `A1 O`, then `K Begin TLS\r\n`; the worker received both chunks (concatenated `A1 OK Begin TLS\r\n`), `readNext` was called exactly once (after the first chunk); then `upgrade` records `startTls` followed by `releaseReads`, and `secured` is posted after them.
    - `waits for the last line of a multi-line SMTP reply`: `STARTTLS\r\n`, then `220-first\r\n` and `220 ready\r\n` in separate chunks; `readNext` once, upgrade accepted only after the second chunk.
    - `refuses an upgrade before the reply is complete`: `upgrade` after `A1 O` -> `error` with `code: 'EPROTO'`, `destroy` recorded, no `startTls`.
    - `resumes plain reading when the server refuses STARTTLS`: reply `A1 NO no tls\r\n`, then worker writes `A2 LOGOUT\r\n`; calls end with `releaseReads` then `write`.
    - `reports a rejected certificate during the upgrade`: after `startTls`, push `error` with `The certificate for this server is invalid` and `close`; the worker gets `error` with `code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'` and then `closed`, exactly once each.
    - `ends with ECONNRESET when the server closes mid-handshake`: after `startTls`, push `close` without error; the worker gets `error` `ECONNRESET` and `closed`.
    - `does not release a socket held for the upgrade on backpressure`: worker `pause`, `resume` while held -> no `releaseReads` until after `upgrade`.
    - `passes the pin to the upgrade and to a direct TLS connect`: trust `createDevTrust(TEST_TRUST_PINS)`; STARTTLS on `127.0.0.1:3587` records `startTls({ servername, pinnedCertificatePem: STARTTLS_CERT_PEM })`; a direct TLS reconnect to `localhost:3465` records `connect` with `tls.pinnedCertificatePem === GREENMAIL_CERT_PEM`.
    - `passes no pin with NO_DEV_TRUST or for a non-loopback host`: `NO_DEV_TRUST` on `127.0.0.1:3993` and `createDevTrust(TEST_TRUST_PINS)` on `mail.relay.test:3993` both record `tls` without `pinnedCertificatePem`.
  - `dev-trust.test.ts`: `pins only loopback hosts on the configured ports` (`localhost:3993` -> GreenMail pin, `127.0.0.1:993` -> none, `relay.test:3993` -> none, `isLoopbackHost('relay.test') === false`), `rejects a pin that is not a PEM certificate`.
  - `socket-relay.greenmail.test.ts` (link and host connected in process, `nodeRawSocketFactory`, `createDevTrust(TEST_TRUST_PINS)`):
    - `talks IMAPS through the relay`: `tls-shim` `connect` to GreenMail 3993, then `A1 LOGIN relay@relay.test relay-secret`, `A2 SELECT INBOX`, `A3 LOGOUT` over the `RelaySocket`; `A2` reports the delivered message count (`* 2 EXISTS`).
    - `upgrades a STARTTLS connection through the host`: nodemailer `verify()` against `startStartTlsServer({ protocol: 'smtp', port: 3587 })` with `secure: false`, `requireTLS: true` and `getSocket` returning a relay socket resolves `true`; the server saw `EHLO` again over TLS.
    - `upgrades IMAP STARTTLS through the host`: against `startStartTlsServer({ protocol: 'imap' })` on an ephemeral port, with a host trust pinning `STARTTLS_CERT_PEM` for that port, `net-shim` `connect`, write `A1 STARTTLS`, wait for `A1 OK`, `tls-shim` `connect({ socket })` emits `secureConnect`, then `A2 CAPABILITY` over TLS gets `A2 OK`.
    - `reconnects directly with TLS when wrapping a fresh plain socket`: nodemailer to GreenMail SMTPS 3465 with `getSocket` returning a relay socket; the mail arrives; the factory recorded a `tls` connect and no `startTls`.
    - `refuses the GreenMail certificate without a pin`: with `NO_DEV_TRUST` the IMAPS connection fails with `DEPTH_ZERO_SELF_SIGNED_CERT`.
    - `refuses rejectUnauthorized false`: a caller passing it still gets the certificate error with `NO_DEV_TRUST`.
  - `socket-protocol.test.ts`: `drops a malformed socket message` (no throw, one log record), `maps iOS error strings to Node codes`.
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/react-native-node test -- sockets dev-trust`. Expected: FAIL.
- [ ] **Step 3: Implement** from the spikes' `net.js`, `tls.js`, `net-relay.js` and `tcp-host.ts`, with the STARTTLS state machine above in `socket-host.ts`/`host-socket-state.ts`/`starttls-watch.ts` (each under 150 lines).
- [ ] **Step 4: Run** `pnpm --filter @relay/react-native-node test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(react-native-node): relay Node sockets to the RN runtime with STARTTLS`

## Task 12: mobile-core protocol, channel and bridge

**Files:**

- Create: `packages/mobile-core/package.json`, `tsconfig.json`, `eslint.config.js` (boundary kind `portable`), `vitest.config.ts`
- Create: `src/protocol/to-core.ts`, `src/protocol/from-core.ts`, `src/protocol/platform-call.ts`, `src/channel/channel.ts`, `src/channel/in-process-channel.ts`, `src/rn/transport-relay-bridge.ts`, `src/rn/platform-host.ts`, `src/rn/connect-core.ts`, `src/index.ts`
- Modify: `packages/config/eslint/boundaries.js` (`appsRestriction` regex `'^@relay/(desktop|server|mobile|mobile-native)(/|$)|(^|/)apps/'`), `.github/workflows/ci.yml` (add `--filter='!@relay/mobile-core'` and `--filter='!@relay/react-native-node'` to the `pnpm turbo run test` step of job `test-packages`; add `pnpm --filter @relay/react-native-node test` and `pnpm --filter @relay/mobile-core test` steps to job `test-mail-core`, which is the job that starts GreenMail)
- Test: `packages/mobile-core/test/protocol.test.ts`, `test/transport-relay-bridge.test.ts`, `test/platform-host.test.ts`

**Interfaces:**

- Produces:
  - `ToCoreSchema`: `invoke { id: number, envelope: IpcInvokeEnvelope }`, `stream.start { envelope: IpcStreamStartEnvelope }`, `stream.cancel { envelope: IpcStreamCancelEnvelope }`, `platform.result { id, result: { ok: true, value: unknown } | { ok: false, error: ApiErrorBody } }`, `power { event: 'suspend' | 'resume' }`, `socket { message: unknown }`, `shutdown {}`.
  - `FromCoreSchema`: `ready {}`, `boot.failed { error: ApiErrorBody }`, `invoke.result { id, result: IpcResult<unknown> }`, `stream.message { message: IpcStreamMessage }`, `platform.call { id, call: PlatformCall }`, `log { level: 'debug'|'info'|'warn'|'error', line: string }`, `socket { message: unknown }`, `closed {}`.
  - `PlatformCallSchema`: `secrets.get { key }`, `secrets.set { key, value }`, `secrets.delete { key }`, `secrets.replace { key, expected, next }`, `document.read { name: DocumentName }`, `document.write { name, value: unknown }`, `url.open { url }`; `DocumentNameSchema = z.enum(['device-settings'])`.
  - `interface Channel<Outgoing> { post(message: Outgoing): void; onMessage(listener: (message: unknown) => void): () => void }`.
  - `createInProcessChannelPair<A, B>(options?: { clone?: <T>(value: T) => T }): { core: Channel<A>; app: Channel<B> }` (delivery on a microtask; tests pass `structuredClone` to catch payloads the worklets copy would not carry).
  - `interface PlatformServices { secrets: SecretStore; documents: { read(name: DocumentName): Promise<unknown>; write(name: DocumentName, value: unknown): Promise<void> }; urls: UrlOpener }`.
  - `connectCore(input: { channel: Channel<ToCore>; platform: PlatformServices; sockets: { receive(message: unknown): void; closeAll(): void }; log: (level, line) => void }): CoreConnection` with `interface CoreConnection { readonly bridge: RelayBridge; readonly ready: Promise<void>; postPower(event: 'suspend' | 'resume'): void; postSocket(message: unknown): void; shutdown(): Promise<void> }`. `ready` rejects with `CoreBootError` (`readonly error: ApiErrorBody`) on `boot.failed`.
  - `TransportRelayBridge implements RelayBridge`: `invoke` posts an envelope and resolves with the `IpcResult`; after `boot.failed` or `shutdown` every pending and new call resolves `{ ok: false, error: { code: 'internal', message: 'Jadro aplikácie nebeží.' } }`. `subscribe` posts `stream.start` with a generated stream id and routes `stream.message` to the handlers; the returned unsubscribe posts `stream.cancel`.
  - `PlatformHost` answers each `platform.call` with exactly one `platform.result`; a rejected platform promise becomes `{ ok: false, error: toApiError(...) }`.
- Consumed by: Task 13, Task 15.

- [ ] **Step 1: Write failing tests** (the core side in these tests is a real `IpcInvokeRouter` over `createLocalMailHandlers` from a local-core harness without GreenMail, wired with `createInProcessChannelPair({ clone: structuredClone })`)
  - `protocol.test.ts`: every message kind round-trips through `structuredClone` and its schema; `rejects unknown message types`.
  - `transport-relay-bridge.test.ts`:
    - `invokes a channel and returns the router result`: `bridge.invoke('local.accounts.list')` -> `{ ok: true, data: [] }`.
    - `drops a malformed message and answers with validation_failed`: posting `{ type: 'invoke', id: 1, envelope: 42 }` from the app side yields `invoke.result` with `validation_failed`, and posting `'garbage'` or `{ type: 'nope' }` to either side yields one `log` record and no exception.
    - `settles pending calls after boot.failed`.
    - `streams realtime events and stops on unsubscribe`.
  - `platform-host.test.ts`: `answers secrets.replace with the store result`, `turns a rejected platform call into an error result`, `validates document names`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-core test`. Expected: FAIL.
- [ ] **Step 3: Implement** the schemas, channel, bridge, platform host and `connectCore`.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`, `pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-core): add the core protocol, channel and relay bridge`

## Task 13: CoreHost and the end-to-end core test

**Files:**

- Create: `packages/mobile-core/src/core/start-core-host.ts`, `src/core/core-ports.ts` (`RemoteSecretStore`, `RemoteJsonDocument`, `RemotePowerEvents`, `HostLogSink`), `src/core/platform-calls.ts` (pending call table), `src/core/mobile-core-input.ts`, `src/core/boot-error.ts`
- Test: `packages/mobile-core/test/core-host.greenmail.test.ts`, `test/core-host-boot.test.ts`

**Interfaces:**

- Produces:

  ```ts
  export interface CoreHostInput {
    readonly channel: Channel<FromCore>;
    readonly openDatabase: (onQueueStall: (stall: QueueStall) => void) => SqliteDatabase;
    readonly snippetBuilder: SnippetBuilder;
    readonly sockets: SocketLink;
    readonly logLevel?: LogLevel;
    readonly clock?: Clock;
    readonly timers?: Timers;
  }
  export interface CoreHost {
    readonly ready: Promise<void>;
    receive(message: unknown): void;
    close(): Promise<void>;
  }
  export const startCoreHost = (input: CoreHostInput): CoreHost;
  ```

  - Boot order: `openDatabase`, `migrateBundled(database, { migrations: bundledMigrations, snippetBuilder })`, `createSqliteLocalStore`, `createLocalCore` with `RemoteSecretStore`, `new DeviceSettingsStore(new RemoteJsonDocument('device-settings'), MOBILE_DEVICE_SETTINGS)` (`MOBILE_DEVICE_SETTINGS = { ...DEFAULT_DEVICE_SETTINGS, offlineWindow: '3m' }`), `noUploadAttachments`, `RandomIdGenerator`, `StructuredLogger` over `HostLogSink`, `RemotePowerEvents`, `unconfiguredGoogleClient`, `refusingGoogleAuthorizer`, `unavailableUnsubscribeSender`, `disabledExtensions()`; then `core.start()`, `core.background.start()`, post `ready`. Requests are served by `IpcInvokeRouter(createLocalMailHandlers(...), createIpcErrorReporter(logger))` and `IpcStreamRouter(createLocalStreamHandlers(core.hub))`. Queue stalls log at `warn` with `heldMs`, `waiting`, `waiterKind`, `waiterStack`.
  - Any boot error posts `boot.failed` with `toApiError(error)` and leaves the host answering every request with the `internal` envelope. `receive` and `close` never throw. `shutdown`/`close`: `core.close()`, then `store.close()`, then post `closed`; a second call returns the same promise.

- Consumed by: Task 15.

- [ ] **Step 1: Write failing tests** (`connectCore` on the app side, `startCoreHost` on the core side, `createInProcessChannelPair({ clone: structuredClone })`, `openDatabase` = better-sqlite3 `openDatabase(':memory:', { transactionScope: 'explicit' })` via `@relay/store-sqlite` devDependency, memory secret store and JSON document as `PlatformServices`, `SocketHost` with `nodeRawSocketFactory` and `createDevTrust(TEST_TRUST_PINS)` from `@relay/react-native-node/testing`)
  - `core-host.greenmail.test.ts`:
    - `adds an IMAP account and lists synced threads through the bridge`: `createLocalMailClient(connection.bridge)`; `testConnection` for GreenMail IMAPS 3993/SMTPS 3465 (`secure: true` on both) returns both ok; `createAccount`; deliver 2 mails; `syncNow`; `listThreads` returns 2 threads with the right subjects; an `account.upserted` event arrived through `local.events`.
    - `stores the password through the platform Keychain port`: the memory secret store has one key starting with `credentials/`.
    - `persists across a restart`: with a file database in `mkdtemp`, close, start a new host on the same file, `listAccounts` returns the account.
    - `forwards queue stalls to the log`: the test calls the `onQueueStall` callback that `startCoreHost` passed to `openDatabase` with a sample stall; one `log` message at `warn` containing `waiterKind` reaches the app side.
  - `core-host-boot.test.ts`:
    - `reports boot.failed instead of throwing when migration fails`: `openDatabase` returns a database whose file is not SQLite; `connection.ready` rejects with `CoreBootError`; `bridge.invoke('local.accounts.list')` resolves `{ ok: false, error: { code: 'internal' } }`; no unhandled rejection (`process.on('unhandledRejection')` listener records nothing).
    - `closes the core before the store`: order recorded as `['core', 'store']` through a store wrapper built on the real store.
    - `ignores a second shutdown`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-core test -- core-host`. Expected: FAIL.
- [ ] **Step 3: Implement** `startCoreHost` and the remote ports.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-core): boot the local core behind the channel`

## Task 14: App scaffold

**Files:**

- Create: `apps/mobile-native/package.json` (`@relay/mobile-native`, scripts `start`, `ios` = `expo run:ios`, `prebuild` = `expo prebuild --clean --platform ios`, `lint`, `typecheck`, `test` = `jest`, `e2e` = `node e2e/run-e2e.ts`), `app.config.ts`, `app-variant.ts`, `babel.config.js`, `metro.config.cjs`, `jest.config.cjs`, `jest.setup.ts`, `tsconfig.json`, `eslint.config.js` (kind `app`), `.gitignore` (`ios/`, `android/`, `.expo/`), `index.ts`, `src/app/App.tsx`
- Create: `packages/config/tsconfig/react-native.json`
- Create: `apps/mobile-native/src/theme/palette.ts`, `src/theme/typography.ts`, `src/theme/use-fonts.ts`
- Modify: `.github/workflows/ci.yml` (add `--filter='!@relay/mobile-native'` to job `test-packages`; add a `pnpm --filter @relay/mobile-native test` step to job `test-mail-core`, because Tasks 15 to 17 add GreenMail tests to the app; done here so no commit runs them without GreenMail)
- Test: `apps/mobile-native/src/theme/__tests__/palette-drift.test.ts`, `src/app/__tests__/app-renders.test.tsx`, `src/app/__tests__/app-config.test.ts`

**Interfaces:**

- Produces:
  - `app.config.ts`: name `Relay`, slug `relay`, `ios.bundleIdentifier` `sk.relay.mobile`, `newArchEnabled: true`, variant from `appVariantOf(process.env.RELAY_APP_VARIANT)` (`app-variant.ts`: `type AppVariant = 'production' | 'e2e'`, zod-validated, anything else -> `'production'`). Variant `e2e` is the separate simulator test build configuration: name `Relay E2E`, bundle identifier `sk.relay.mobile.e2e`, and `extra.e2eTrust = { pins: [{ port: 3993, certificatePem }, { port: 3465, certificatePem }, { port: 3587, certificatePem }] }` read at config time from `@relay/react-native-node`'s `test/fixtures/*.pem` (resolved from `require.resolve('@relay/react-native-node/package.json')`; a file read in Node config code, not an app import). Variant `production` has no `extra.e2eTrust` at all, and no app source file imports a certificate, so the production JavaScript bundle cannot contain one. The variant is read when Metro bundles and when `expo prebuild`/`expo run:ios` build, so the env var must be set for both; plugins `expo-secure-store` and `expo-font` (react-native-tcp-socket and op-sqlite autolink without a plugin); `extra.coreRuntime` from `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`'worker' | 'in-process'`, default `'worker'`); `ios.infoPlist.NSAppTransportSecurity` untouched (raw sockets are not ATS); `package.json` `"op-sqlite": { "fts5": true, "performanceMode": true }`.
  - `babel.config.js`: `babel-preset-expo` with `{ worklets: false, reanimated: false }`, plugin `react-native-worklets/plugin` with `{ bundleMode: true, strictGlobal: true, importForwarding: { relativePaths: ['src/core'], moduleNames: ['@relay/mobile-core', '@relay/react-native-node', '@relay/local-runtime', '@relay/store-sqlite', '@relay/mail-core', '@relay/engine', '@relay/shared'] } }` (exact list confirmed on the simulator in Task 15).
  - `metro.config.cjs`: `getDefaultConfig` + `getBundleModeMetroConfig`, `watchFolders` = workspace root, `resolver.extraNodeModules` = `nodeAliases()`, `resolveRequest` that strips `node:` and maps `react`, `react-native`, `@tanstack/react-query` to the app's own copies (single instance under pnpm's isolated linker). If Metro fails with the SHA-1 error from the spike, apply the worklets Metro fix as a `pnpm patch` on react-native-worklets with a documented device check; otherwise no patch.
  - `jest.config.cjs`: preset `jest-expo/ios`, `moduleNameMapper` with the same singletons, `transformIgnorePatterns` allowing `@relay/*`, `@react-navigation/*`, `react-native-*`, `expo-*`.
  - `react-native.json` tsconfig: extends `base.json`, `jsx: react-jsx`, `lib: ['ES2023', 'DOM']` (for `@relay/client/mail-html` types), `types: ['jest']`, `skipLibCheck: true`.
  - `palette.ts`: the dark theme tokens from `packages/ui/src/styles/themes/dark.css` as a typed object whose keys are the camelCased CSS variable names (`bg`, `panel`, `raised`, `line`, `fg`, `fg2`, `fg3`, `muted`, `accent`, `accentInk`, `ok`, `warn`, `bad`), so the drift test maps each key to `--kebab-case`; `typography.ts` with Inter 400/500/600 from `@expo-google-fonts/inter`.

- [ ] **Step 1: Write failing tests**
  - `palette-drift.test.ts`: reads `packages/ui/src/styles/themes/dark.css`, parses `--name: value;` pairs, and expects every palette entry to equal its CSS variable (case-insensitive hex), so the native palette cannot drift from desktop.
  - `app-renders.test.tsx`: `render(<App client={createDemoMailClient()} />)` shows the welcome title `Relay`.
  - `app-config.test.ts` (evaluates the default export of `app.config.ts` with `RELAY_APP_VARIANT` set through `process.env` per case): `production configuration has no test trust` (unset and `'garbage'`: bundle id `sk.relay.mobile`, `extra.e2eTrust` undefined), `e2e configuration pins the test certificates` (`'e2e'`: bundle id `sk.relay.mobile.e2e`, three pins whose PEMs equal the react-native-node fixtures).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test`. Expected: FAIL.
- [ ] **Step 3: Implement** the scaffold; add `pnpm.onlyBuiltDependencies` entries only if `pnpm install` reports blocked build scripts for the new native packages.
- [ ] **Step 4: Run** `pnpm install`, `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`, `pnpm --filter @relay/mobile-native exec expo-doctor`, `pnpm --filter @relay/mobile-native prebuild`. Expected: PASS; `ios/` generated and ignored by git.
- [ ] **Step 5: Commit** `feat(mobile-native): scaffold the Expo dev build app`

## Task 15: Native glue, worker boot, transports and platform services

**Files:**

- Create: `apps/mobile-native/modules/relay-worker-glue/expo-module.config.json`, `ios/RelayWorkerGlue.podspec`, `ios/RelayWorkerGlue.mm`, `ios/WorkerCallInvoker.h`, `index.ts`
- Create: `apps/mobile-native/src/core/worker-entry.ts`, `src/core/core-runtime-setting.ts`, `src/core/start-worker-core.ts`, `src/core/start-in-process-core.ts`, `src/core/worklets-channel.ts`, `src/core/op-sqlite-proxy.ts`, `src/core/open-worker-database.ts`, `src/core/open-in-process-database.ts`
- Create: `apps/mobile-native/src/platform/keychain-secret-store.ts`, `src/platform/file-json-documents.ts`, `src/platform/app-state-power.ts`, `src/platform/linking-url-opener.ts`, `src/platform/tcp-raw-socket-factory.ts`, `src/platform/dev-trust.ts`
- Create: `apps/mobile-native/src/session/compose-mobile-client.ts`, `src/session/BootGate.tsx`
- Test: `apps/mobile-native/src/platform/__tests__/keychain-secret-store.test.ts`, `src/platform/__tests__/tcp-raw-socket-factory.test.ts`, `src/platform/__tests__/dev-trust.test.ts`, `src/core/__tests__/core-runtime-setting.test.ts`, `src/core/__tests__/op-sqlite-proxy.test.ts`, `src/core/__tests__/worker-import-graph.test.ts`, `src/session/__tests__/boot-gate.test.tsx`

**Interfaces:**

- Glue choice: a local Expo module in `modules/relay-worker-glue`. Expo autolinking picks up local modules and their podspec on every `expo prebuild`, so the pod survives CNG with no config plugin and no Podfile edits; a config-plugin pod would need a plugin that rewrites the Podfile on each prebuild for the same result. The module is ObjC++ (`RCTBridgeModule` with `RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(install)`, as in the spike) because it needs JSI access to the worklet runtime; `expo-module.config.json` lists `platforms: ['apple']` and no Swift modules. Podspec: `s.dependency "RNWorklets"`, `s.dependency "op-sqlite"`, `install_modules_dependencies(s)`.
- `install()` defines `__relayInstallOnWorker(runtime)` on the RN runtime, which on the worker runtime installs op-sqlite (`opsqlite::install` with a `WorkerCallInvoker`), `__relayNativeLog(level, line)` (os_log) and `__relayGetRandomValues(buffer, offset, length)` (`SecRandomCopyBytes`, JS error on failure); `install()` also installs `__relayGetRandomValues` on the RN runtime for the in-process mode. op-sqlite handles are pinned for the runtime's lifetime (the spike's GC destructor abort).
- `index.ts`: `installWorkerGlue(runtime: WorkletRuntime): void`.
- `type CoreRuntime = 'worker' | 'in-process'`; `CORE_RUNTIME: CoreRuntime` read once from `Constants.expoConfig.extra.coreRuntime` and validated with zod (invalid -> `'worker'` plus a warning log). It is the only switch.
- `startWorkerCore(platform: PlatformServices): CoreConnection`: `createWorkletRuntime({ name: 'relay-core' })`, `installWorkerGlue`, then `scheduleOnRuntime(runtime, workerMain)`; `worklets-channel.ts` implements `Channel` with `scheduleOnRuntime`/`scheduleOnRN`. `worker-entry.ts` `workerMain` calls `installWorkerGlobals({ getRandomValues: globalThis.__relayGetRandomValues, log: globalThis.__relayNativeLog })`, `installSocketLink`, then `startCoreHost` with `openWorkerDatabase`. Every worklet body is wrapped so a failure becomes `boot.failed` or a `log` message.
- Worker SQLite never touches op-sqlite's public entry: `@op-engineering/op-sqlite`'s `index` reads `NativeModules.OPSQLite` at module load, which throws on the worker (no TurboModules there). `op-sqlite-proxy.ts`: `interface OpSqliteProxy { open(options: { name: string }): OpSqliteDatabaseLike }`, `readOpSqliteProxy(target: object = globalThis): OpSqliteProxy | null` reads the `__OPSQLiteProxy` global that `opsqlite::install` (run by the glue) defines, validates it with a zod `z.custom` guard (object with an `open` function) and validates every opened handle the same way (`executeSync`, `executeRawSync`, `inTransaction`, `close` functions), returning `null` or failing the open with a `TypeError` instead of reading an unknown shape; opened handles are pushed to a module-level pin list. `openWorkerDatabase(onQueueStall)` = `readOpSqliteProxy()` -> `open({ name: 'relay.sqlite' })` -> `openOpSqliteDatabase`; a missing proxy throws inside `openDatabase`, which `startCoreHost` turns into `boot.failed`.
- `startInProcessCore(platform)`: same `startCoreHost` on the RN runtime with `createInProcessChannelPair()` and `openInProcessDatabase`, the only module that imports `open` from `@op-engineering/op-sqlite` (the regular TurboModule on the RN runtime).
- `KeychainSecretStore implements SecretStore` over expo-secure-store with `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; keys are hex-encoded UTF-8 with prefix `relay.` (Keychain keys allow only `[A-Za-z0-9._-]`); `replace` reads, compares and writes inside a per-key promise chain.
- `FileJsonDocuments` stores `device-settings.json` in `Paths.document` via expo-file-system; read returns `null` on a missing or unparsable file.
- `AppStatePower` maps `background` to suspend and `active` to resume and posts them with `connection.postPower`.
- `TcpRawSocketFactory implements RawSocketFactory` over react-native-tcp-socket, using the JS `Socket` only for events and writes and the native module for read control (`NativeModules.TcpSockets` typed through a zod-checked narrow interface `{ pause(id: number): void; resume(id: number): void; startTLS(id: number, options: { ca?: string }): void }`, the socket id read from `raw._id` with a zod number check): `connect` without `tls` = `TcpSocket.createConnection({ host, port })`; with `tls` = `TcpSocket.connectTLS({ host, port, ...(pin ? { ca: pin } : {}) })` (callback on `secureConnect`, which fires from the real handshake); `holdReads` = native `pause(id)`; `readNext` = native `resume(id)` then native `pause(id)` (both run in order on the module queue, so exactly one more native read is issued); `releaseReads` = native `resume(id)`; `startTls({ pinnedCertificatePem })` = native `startTLS(id, pin ? { ca: pin } : {})` on the same id, never `new TLSSocket(raw)` and never the JS `pause()`/`resume()` (which buffer events in `_pausedDataEvents`).
- `devTrust(extra: unknown): DevTrust`: parses `extra.e2eTrust` with zod; present -> `createDevTrust(pins)` (loopback only, per port), absent or invalid -> `NO_DEV_TRUST`. `__DEV__` does not enable trust; only the `e2e` variant from Task 14 does. Called once in the composition with `Constants.expoConfig?.extra`.
- `composeMobileClient(): { client: MailClient; connection: CoreConnection }` picks the transport by `CORE_RUNTIME`, wraps `connection.bridge` in `createLocalMailClient(bridge, refusingAttachmentFile)`.
- `BootGate` waits for `connection.ready`; on `CoreBootError` shows `Aplikáciu sa nepodarilo spustiť` with `Skúsiť znova`, which shuts down and composes a new connection.

- [ ] **Step 1: Write failing tests**
  - `keychain-secret-store.test.ts` (jest-expo's secure-store mock is the native boundary): `encodes credentials/<id> keys into allowed Keychain characters and back`, `replace returns false when the value changed`, `passes AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
  - `core-runtime-setting.test.ts`: `defaults to worker`, `accepts in-process`, `falls back to worker for an unknown value`.
  - `op-sqlite-proxy.test.ts` (the proxy global is the native boundary; the test installs `nodeOpSqlite` from `@relay/store-sqlite` test support behind an object with `open`): `returns null when the proxy is missing`, `rejects a proxy without open`, `rejects a handle with the wrong shape`, `opens the store through the proxy` (`openWorkerDatabase` migrates and `accounts.list` resolves `[]`).
  - `worker-import-graph.test.ts`: the static import graph of `src/core/worker-entry.ts` (same walker as Task 3's import-graph test) contains no `@op-engineering/op-sqlite`, bare `react-native`, `expo-*` or `react-native-tcp-socket` specifier (`react-native-worklets` is allowed), and `open-in-process-database.ts` is not reachable from it.
  - `tcp-raw-socket-factory.test.ts` (jest mock of `react-native-tcp-socket` and of `NativeModules.TcpSockets`, the third-party native boundary): `holds reads through the native module without the JS pause buffer` (`holdReads` calls native `pause(7)`, the JS `pause` is never called, a later native `data` event is still emitted), `reads exactly one more chunk` (`readNext` calls native `resume(7)` then `pause(7)`), `starts TLS on the same socket id with the pin as ca` (`startTls` calls native `startTLS(7, { ca: pem })` and constructs no `TLSSocket`), `connects TLS with the pin` (`connectTLS` receives `ca`).
  - `dev-trust.test.ts`: `production configuration has no test trust` (`devTrust(undefined)`, `devTrust({})` and `devTrust({ e2eTrust: { pins: [{ port: 3993, certificatePem: 'nope' }] } })` give no pin for `127.0.0.1:3993`), `e2e trust pins loopback only` (`localhost:3993` pinned, `relay.test:3993` not).
  - `boot-gate.test.tsx` with a real `connectCore` over an in-process channel whose core side is `startCoreHost` given a failing `openDatabase`: `BootGate shows the boot error and retries`: the error text appears, `Skúsiť znova` composes again with a working better-sqlite3 database and the children render.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- keychain core-runtime op-sqlite-proxy worker-import-graph tcp-raw-socket-factory dev-trust boot-gate`. Expected: FAIL.
- [ ] **Step 3: Implement** the glue from `spikes/rn-offthread-spike/native/RelayWorkerGlue` plus the random source, the transports and platform services.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `typecheck`, `lint`, then `pnpm --filter @relay/mobile-native prebuild` and `pnpm --filter @relay/mobile-native ios` (Debug, simulator). Expected: tests PASS; the app launches, the Metro log shows `relay-core ready` in both `EXPO_PUBLIC_RELAY_CORE_RUNTIME=worker` and `=in-process`, and the boot log line reports `hermes: true` (the Task 5 date gate depends on `HermesInternal` being present on the worker runtime too); pressing `r` (reload) twice does not crash (op-sqlite GC check).
- [ ] **Step 5: Commit** `feat(mobile-native): boot the mail core in a worker runtime with native glue`

## Task 16: Welcome and add account

**Files:**

- Create: `apps/mobile-native/src/navigation/RootNavigator.tsx`, `src/navigation/routes.ts`
- Create: `apps/mobile-native/src/features/welcome/WelcomeScreen.tsx`
- Create: `apps/mobile-native/src/features/accounts/AddAccountScreen.tsx`, `src/features/accounts/AccountFields.tsx`, `src/features/accounts/ServerFields.tsx`, `src/features/accounts/SecurityChoice.tsx`, `src/features/accounts/use-add-account.ts`, `src/features/accounts/ConnectionProblems.tsx`
- Create: `apps/mobile-native/src/ui/Button.tsx`, `src/ui/TextField.tsx`, `src/ui/Screen.tsx`
- Test: `apps/mobile-native/src/features/accounts/__tests__/add-account.test.tsx`, `src/features/accounts/__tests__/add-account.greenmail.test.tsx`

**Interfaces:**

- Routes: `Welcome`, `AddAccount`, `Inbox`. Welcome shows when `useAccounts()` returns none; it offers only `Pridať IMAP účet` (Gmail arrives in PR 4, so no dead button).
- Form state is `AccountFormValues` plus `security: ServerSecurity` (default `DEFAULT_SERVER_SECURITY`, replaced by `securityOfSettings(guess)` whenever `withGuessedServers` fills the servers from a preset and the user has not touched the choice). `ServerFields` shows, per protocol, a `SecurityChoice` segmented control `Zabezpečenie` with `TLS` and `STARTTLS` (accessibility labels `Zabezpečenie IMAP` / `Zabezpečenie SMTP`); changing a port never changes the choice.
- `useAddAccount(client: MailClient)`: `validateAccountForm(values, security)` -> `client.testConnection` -> `classifyConnectionTest`; any problem stops and shows `ConnectionProblems`; otherwise `client.createAccount`, and a rejection goes through `classifyConnectionError`. Success navigates to `Inbox` and invalidates the accounts query. The form keeps every field after a failure. Server fields come prefilled from `withGuessedServers` and are collapsed under `Nastavenia servera` until the user opens them or the guess fails.
- Copy: `E-mail`, `Heslo`, `Meno odosielateľa`, `Pokračovať`, `Overujem pripojenie...`, field errors from `validateAccountForm`. Touch targets at least 44 pt, every field and button has an `accessibilityLabel`.

- [ ] **Step 1: Write failing tests**
  - `add-account.test.tsx` (real `createDemoMailClient()`): `prefills servers from the e-mail domain`, `shows field errors and does not call the server for an invalid e-mail`, `navigates to the inbox after the account is created`, `sends the chosen security` (IMAP 3993 with `TLS`, SMTP 3587 with `STARTTLS`: the account the demo client lists afterwards has `settings.imap.secure === true` and `settings.smtp.secure === false`), `takes the security from the preset` (a `gmail.com` address shows `TLS` for both).
  - `add-account.greenmail.test.tsx` (real core in process: `connectCore` + `startCoreHost` + better-sqlite3 + `SocketHost` with the Node raw socket factory and `createDevTrust(TEST_TRUST_PINS)`, `PlatformServices` from local-runtime's memory ports):
    - `adds a GreenMail account`: IMAPS 3993 / SMTPS 3465 with `TLS` chosen for both (the port rule alone would send `secure: false` for these ports), password `relay-secret`; inbox route reached; one account listed.
    - `shows the login problem for a wrong password and saves nothing`: text `Prihlásenie zlyhalo. Skontrolujte e-mail a heslo.`; `listAccounts()` is empty; the e-mail field still holds the value.
    - `shows the unreachable problem for a closed port`: port 1 on 127.0.0.1 -> `Server 127.0.0.1 je nedostupný. Skontrolujte adresu a port.`.
    - `shows the certificate problem when the GreenMail certificate is not trusted`: `NO_DEV_TRUST` -> `Certifikát servera nie je dôveryhodný.`.
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/mobile-native test -- add-account`. Expected: FAIL.
- [ ] **Step 3: Implement** the navigator, welcome and add-account screens.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): add an IMAP account with Slovak connection errors`

## Task 17: Minimal inbox, simulator E2E and architecture doc

**Files:**

- Create: `apps/mobile-native/src/features/inbox/InboxScreen.tsx`, `src/features/inbox/ThreadRow.tsx`, `src/features/inbox/ListState.tsx`
- Create: `apps/mobile-native/e2e/flows/add-account-and-sync.yaml`, `e2e/flows/add-account-starttls.yaml`, `e2e/flows/restart-persists.yaml`, `e2e/production-flows/certificate-rejected.yaml`, `e2e/run-e2e.ts` (Node 24 script behind `pnpm --filter @relay/mobile-native e2e`: refuses to run unless `RELAY_APP_VARIANT=e2e`; creates a fresh GreenMail user through the REST API on 8086 like `packages/local-runtime/test/support/greenmail.ts`, delivers 3 mails over SMTP 3025, starts `startStartTlsServer({ protocol: 'smtp', port: 3587 })` from `@relay/react-native-node/testing`, then runs `maestro test -e EMAIL=... -e PASSWORD=... <flow>` once per flow in the fixed order `add-account-starttls`, `add-account-and-sync`, `restart-persists`, stops the server and deletes the user), `e2e/README.md` (how to run; prerequisites: `brew install --cask temurin@21` for Maestro's JDK 17+, Maestro CLI 2.12.1, `RELAY_APP_VARIANT=e2e` for prebuild, build and Metro)
- Modify: `docs/ARCHITECTURE.md` (mobile-native app, worker runtime, mobile-core, react-native-node, moved IPC and client parts, the `e2e` app variant and why production carries no test trust)
- Test: `apps/mobile-native/src/features/inbox/__tests__/inbox.test.tsx`

**Interfaces:**

- `InboxScreen`: `useThreadList` with the inbox `ThreadListParams` for all accounts, in a `FlatList`; rows show sender, subject, time and unread weight; `useRealtimeSync` keeps it fresh; pull to refresh calls `syncNow`. States: loading (`Načítavam poštu...`), empty (`Žiadne správy`), error (`Poštu sa nepodarilo načítať` + `Skúsiť znova`). PR 2b replaces the row and adds pickers, paging and the status banner.

- [ ] **Step 1: Write failing tests** `inbox.test.tsx` (real demo client): `shows the demo threads`, `shows the empty state for an account without mail`, `shows the error state and refetches on Skúsiť znova` (in-process core from Task 15 shut down before render, so the bridge answers `Jadro aplikácie nebeží.`; the error text appears and pressing `Skúsiť znova` posts a second `local.threads.list` envelope, counted on the in-process channel).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- inbox`. Expected: FAIL.
- [ ] **Step 3: Implement** the screen and the Maestro flows: `add-account-and-sync.yaml` launches the app with cleared state, adds `${EMAIL}` / `${PASSWORD}` on `localhost` IMAPS 3993 / SMTPS 3465 with `TLS` selected for both, waits for the seeded subject `Vitaj v Relay`, asserts 3 rows; `add-account-starttls.yaml` (cleared state) adds the same user with IMAPS 3993 `TLS` and SMTP `localhost` 3587 `STARTTLS`, which drives the STARTTLS upgrade through the iOS socket host during `testConnection` and `createAccount`, and asserts the inbox appears (no `Pripojenie k serveru zlyhalo.`), then removes the app state for the next flow; `restart-persists.yaml` stops and relaunches the app (no state clear) and asserts the same rows without a new login.
- [ ] **Step 4: Run** and record in the PR description:
  - `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
  - Simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild, `ios` and Metro), once with `EXPO_PUBLIC_RELAY_CORE_RUNTIME=worker` and once with `=in-process`: `pnpm --filter @relay/mobile-native e2e`. Expected: all three flows PASS in both modes.
  - Production variant rejects the test certificate: `pnpm --filter @relay/mobile-native prebuild` and `ios` with `RELAY_APP_VARIANT` unset (bundle id `sk.relay.mobile`), then `maestro test -e EMAIL=relay@relay.test -e PASSWORD=relay-secret e2e/production-flows`, whose flow fills IMAPS 3993 / SMTPS 3465 with `TLS` on `localhost`. Expected: the flow sees `Certifikát servera nie je dôveryhodný.` and stays on the form (no inbox).
  - Release on the simulator (`expo run:ios --configuration Release`, worker mode, `RELAY_APP_VARIANT=e2e`): seed 500 mails, add the account, measure with the spike's frame probe (longest main JS block, gaps over 50 ms, max RSS) and repeat 3 syncs to check that RSS stays flat (the op-sqlite adapter holds no statements). Expected: longest block under 100 ms, RSS growth under 10 percent between the 2nd and 3rd sync.
  - Debug reload twice and app kill during sync: no crash (op-sqlite GC and teardown check).
- [ ] **Step 5: Commit** `feat(mobile-native): show the synced inbox and add simulator E2E flows`

## Task 18: Branch verification and PR

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS; desktop test expectations unchanged.
- [ ] **Step 2: Run** `coderabbit review --agent --base main` (fallback: `codex review -c model="gpt-6.2-sol"` if CodeRabbit is unavailable) and a diff read focused on Review Focus; fix valid findings.
- [ ] **Step 3: Open PR** `feat: start the React Native app with the mail core in a worker` listing the moves (IPC, handlers, LocalMailClient, presets), the two `pnpm patch` files, the Task 17 simulator and Release results, and the Android twin notes from the design doc.
