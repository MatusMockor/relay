# Mobile React Native, PR 3c: Úlohy, Hľadať, Účty and accessibility - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the step 3 scope of the iOS app: a bottom tab bar with Pošta, Úlohy and Hľadať; search in the phone's database and then on the user's mail server; tasks added by hand from a thread and completed from the Úlohy list with Späť; an Účty screen to add a second account and remove one with its mail and Keychain secrets; and an accessibility pass over every screen.

**Architecture:** The root native stack keeps the onboarding screens, the thread, the composer and the sheets, and replaces its `Inbox` route with a `Main` screen that holds a bottom tab navigator. Search, task and completion rules that `apps/mobile` and desktop own move into `@relay/client` (search session merging, the server search request state machine without desktop's UI store, task row ordering, the completion hook with injected toasts and phases), so desktop and both mobile apps share them. Manual tasks get the missing wiring for the engine use case that PR 1 added (`TaskService.createManual`): a `local.tasks.create` channel, a handler and `MailClient.createTask`. Accounts use the existing `createAccount` and `removeAccount`, which delete the account's mail and its Keychain entry; the engine's `AccountService.remove` changes to delete the secret first and to fail visibly when that fails, so the account stays and the removal can be retried (a correctness fix for desktop and server too). The add flow learns to return to the Účty screen, and removal resets the account scope, filters the account's rows out of cached `Všetky účty` lists before they refetch, evicts the account's cached lists and restarts the server search.

**Tech Stack:** Everything from PR 2a, 2b, 3a and 3b, plus @react-navigation/bottom-tabs 7.22.0 (peer `@react-navigation/native` ^7.5.2, published 2026-11-15). Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Ciele": tasks added by hand, server search; "Obrazovky": Účty reachable from the account picker, Úlohy with **Pridať úlohu** (optional title, default the subject, and a priority), Hľadať with local results first and server results with their own loading and error states; "Účty a prihlásenie": removal deletes mail and secrets; "Overenie": Úlohy, Hľadať, odobratie účtu, reštart) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Úlohy", "Hľadať", "Vlákno": a thread opened from Úlohy has Hotovo that also completes its tasks, "Spoločné pravidlá": three tabs, account scope for every tab, list states, 44 pt targets, VoiceOver names and gesture actions, reduced motion). Depends on PR 3b (`docs/superpowers/plans/2026-12-05-mobile-react-native-pr3b-actions-compose.md`) being merged; earlier Rulings apply.

## Global Constraints

- Desktop behavior does not change, except the account removal order fix in `AccountService.remove` (Rulings), which applies to every app. Desktop search keeps its debounce, request ids, offline and unsupported handling, its stable result order and renders nothing on a failed server search, now through the shared state machine; `RemoteMailClient.createTask` rejects with `not_implemented`; desktop tests pass with unchanged expectations.
- `apps/mobile` keeps working with unchanged test assertions; only imports change and it injects its stores.
- iOS only. Slovak copy with diacritics, informal "ty", no em or en dash; exact strings are in the tasks.
- Worker and channel rules from earlier PRs; the new channel is zod validated by the router and by the bridge (PR 3a).
- Tests: the real demo client for pure screen tests (app tests may change its data through `demoClientWith(edit)` and its options such as `serverSearch: { delayMs, status }`, never replace its methods); package tests build the demo client with `createDemoMailClient` or use `createLocalMailClient` over a `RelayBridge` stand-in only to simulate a failing transport; the real core in process with GreenMail and better-sqlite3 for accounts, tasks and server search. Native boundaries only are stubbed (`Alert.alert`, `AccessibilityInfo`, the memory platform). Never `throw` in tests.
- Every control: an `accessibilityLabel`, an `accessibilityRole`, at least 44 x 44 pt (size or `hitSlop`); screen and section titles have `accessibilityRole="header"`; reduce motion is respected.
- Each task is committed after the per-task spec and quality review of subagent-driven development. The CodeRabbit and gpt-6.2-sol gate in Task C7 runs before the last commit and before the PR; valid findings are fixed first, rejected ones are recorded with a reason in a PR comment.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. No production builds.
- Out of scope: editing or deleting tasks, search filters and recent searches, account reordering and editing other than the password fix, Gmail (step 4), splits editing.
- Branch `feat/mobile-native-tasks-search-accounts` from `main` after PR 3b. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

Owner defaults recorded for step 3: the account control is always visible; there is no Späť after adding a task; a failed server search on mobile shows its own message with Skúsiť znova, while desktop is unchanged.

- Tabs: `Pošta`, `Úlohy`, `Hľadať` in a bottom tab bar inside the root stack; the thread, composer and sheets open above the tabs (no tab bar there). Every tab reads the validated account scope (`useAccountScope().scope`, which falls back to `Všetky účty` when the selected account is gone).
- The account control in the headers is always shown, also with one account, because the Účty screen is reached from the account picker (`Spravovať účty` under the account choices). This replaces the PR 2b rule "account control only with 2+ accounts".
- Server search starts after the local results for the same query and scope have settled, with desktop's 300 ms debounce, for queries in Hľadať (which always searches every folder). The request key is the trimmed query, the effective account scope and the set of account ids, so adding or removing an account also starts a new key. A new key, `Vymazať hľadanie` or `Skúsiť znova` drops the previous server results before the next answer arrives. Within one key a thread stays in the section where it first appeared (desktop's rule, so rows do not jump while reading) and is never shown twice.
- On mobile, a rejected request (`failed`) and a `skipped` answer (the core could search no account) show `Hľadanie na serveri zlyhalo.` with `Skúsiť znova`; desktop keeps mapping a rejection to `skipped` and showing nothing.
- A manual task gets a toast `Úloha pridaná` without `Späť` (deleting tasks is out of scope).
- A thread opened from Úlohy always offers `Hotovo` (also for a thread of own messages or in another state), and it completes the thread's tasks like the check button in the list.
- Removing an account asks first: `Odobrať účet {email}?` with the message `Pošta tohto účtu sa z telefónu zmaže. Na serveri zostane.` and the buttons `Zrušiť` and `Odobrať`. After removal the scope resets to `Všetky účty` when it pointed at the removed account, the account's rows are filtered out of the cached `Všetky účty` lists at once (also while a refetch runs or if it fails), its cached lists are evicted, the server search session restarts and its in-flight answers are ignored (the account set is part of the key), and removing the last account returns to Welcome.
- `AccountService.remove` deletes the Keychain secret first (`vault.delete`), then the account row and its data. If deleting the secret fails, `remove` rejects with that error, nothing else is deleted, no `account.removed` event is sent, and the user can retry; today it deletes the row first and only logs a failed secret deletion, which leaves a secret nobody can remove. Desktop already shows a rejected removal as a toast and the server answers it as an error, so the fix applies everywhere. A retry after a later failure deletes the secret again, so deleting a missing secret must succeed: the memory vault, the desktop file store and the server's Postgres credential store already do; for the mobile Keychain, Task C5 adds `deletes a missing key without an error` to `apps/mobile-native/src/platform/__tests__/keychain-secret-store.test.ts` and makes `KeychainSecretStore.delete` treat a missing item as deleted if expo-secure-store's `deleteItemAsync` rejects for it.

## Review Focus

- A search typed quickly, cleared, switched to another account or retried while the server request runs, or a server answer for an older key: only the latest key's results show, placeholder rows of the previous key never show, a thread found both locally and on the server appears once, and a slow answer never replaces newer results (Task C1 `shows no rows of the previous account while searching the same text`, Task C2 `never shows the answer of an older query`, `clears server results on retry, scope change and clear`).
- The selected account is removed while Úlohy or Hľadať show it, or the removed account was primary: every tab falls back to `Všetky účty`, nothing of the removed account stays on screen or comes back from a late server answer, the new primary account is used for new mail, and the removal survives a restart (Task C5 `removes the selected account during a search`, `removes an account during a search in Všetky účty`, `promotes the next account to primary`).
- The Keychain secret cannot be deleted: the removal fails visibly, the account and its mail stay, and a retry removes both (Task C5 `keeps the account when its secret cannot be deleted`, engine `keeps the account when its secret cannot be deleted`).
- Completing a task thread when one task update fails after another succeeded, then pressing Späť after a newer action: `completeThread` compensates the successful update, `revertChange` holds, the row comes back once, and unread state is restored (Task C4 `rolls back the completed task when another update fails`).
- Adding a second account with a wrong password or an address that is already added: the Slovak problem shows, nothing is saved and navigation stays on the form (Task C5 `adds a second account and returns to Účty`, `refuses an account that is already added`).
- A VoiceOver user on any screen: every control is named and has a role, every gesture action has a VoiceOver action, headers are announced as headers, search status changes are announced; real target sizes and focus order are checked on the device (Task C6 tests, Task C7 device checks).

---

## Task C1: Tab bar and local search

**Files:**

- Move (`git mv`): `apps/mobile/src/search/use-search-text.ts` -> `packages/client/src/data/hooks/use-search-text.ts` (test `apps/mobile/test/search-text.test.tsx` stays in `apps/mobile`, imports change)
- Create: `apps/mobile-native/src/navigation/MainTabs.tsx`, `src/navigation/tab-icons.tsx`, `src/features/search/SearchScreen.tsx`, `src/features/search/SearchField.tsx`, `src/features/search/use-local-search.ts`, `src/features/scope/AccountControl.tsx` (the PR 2b inbox account control, shared by the tab headers)
- Modify: `apps/mobile-native/package.json` (@react-navigation/bottom-tabs 7.22.0), `src/navigation/routes.ts` (`Main: NavigatorScreenParams<MainTabParamList>` replaces `Inbox`; `MainTabParamList = { Mail: undefined; Search: undefined }`, Task C4 adds `Tasks`; `RootNavigation` and the tab screen props typed for nested navigation), `src/navigation/RootNavigator.tsx`, `src/features/accounts/use-add-account.ts` (resets to `Main` after create), every `navigate`/`reset` to `Inbox` in `src/features`, `src/features/inbox/InboxHeader.tsx`, `src/features/inbox/InboxList.tsx` (row list reusable without gestures), `packages/client/src/react.ts`, the test harnesses that register `Inbox` (`apps/mobile-native/src/features/accounts/__tests__/add-account-left.test.tsx` and any found by `grep -rn "'Inbox'" apps/mobile-native`)
- Test: `apps/mobile-native/src/features/search/__tests__/search.test.tsx`, `src/navigation/__tests__/root-navigator.test.tsx`

**Interfaces:**

- `MainTabs`: tabs `Pošta` and `Hľadať` (Task C4 inserts `Úlohy` between them), each with an icon and `tabBarAccessibilityLabel` equal to the title; the initial route of `RootNavigator` with accounts is `Main`.
- `useSearchText(): { text: string; query: string | null; setText(text: string): void }` (moved unchanged: 200 ms debounce, trimmed, `null` for blank).
- `useLocalSearch(query: string | null): { page: ThreadPage | undefined; settled: boolean; failed: boolean; paging: ListPaging; key: string | null }`: `params = { view: 'inbox', everywhere: true, ...scopeParams(scope) }` plus `q: query` only when `query` is not `null`; disabled while `query` is `null`; like `useInboxList`, a placeholder page (`isPlaceholderData`) is reported as `undefined` and never feeds `useThreadListPaging`, so no old rows and no old cursor survive a change of text or account; `settled` is true when the query for the current key has finished (data or error); `key` is the query plus the scope.
- `SearchScreen`: header `Hľadať` with `AccountControl`; `SearchField` (`accessibilityLabel="Hľadať v pošte"`, placeholder `Odosielateľ alebo predmet`, clear button `Vymazať hľadanie`); before typing `Hľadaj podľa odosielateľa alebo predmetu.`; loading `Hľadám...`; empty `Nič sme nenašli`; error `Hľadanie zlyhalo` with `Skúsiť znova`; rows as in Pošta without gestures, a tap opens `Thread { threadId, origin: 'search' }`.

- [ ] **Step 1: Write the failing tests**
  - `search.test.tsx` (demo client): `searches every folder in the selected account` (a subject from Archív and one from Doručená pošta both appear; with one account selected, the other account's match does not); `shows no rows of the previous account while searching the same text` (search `faktúra` in account A, switch to account B: no row of A shows while B loads, then only B's rows); `shows no rows of the previous text` (type, then change the text: the old rows disappear before the new ones arrive); `starts empty and explains no results`; `opens a result with actions for its state`; `loads more results at the end of the list`.
  - `root-navigator.test.tsx`: `shows Pošta and Hľadať tabs` (both tab buttons with their labels; switching keeps the inbox scroll position by keeping the screen mounted); `opens the tabs after adding the first account` (the add-account flow ends on `Main` with Pošta focused); existing tests keep passing.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- search root-navigator`. Expected: FAIL.
- [ ] **Step 3: Implement** the tabs, the route change, the move and the screen.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): add the tab bar and search the phone's mail`

## Task C2: Search on the mail server

**Files:**

- Move (`git mv`): `apps/desktop/src/renderer/src/features/search/search-session.ts` -> `packages/client/src/rules/search-session.ts` (its test `apps/desktop/src/renderer/test/search-session.test.ts` moves to `packages/client/test/search-session.test.ts` with unchanged assertions)
- Create: `packages/client/src/data/hooks/use-server-search-request.ts`, `packages/client/src/rules/server-search-notes.ts`
- Modify: `apps/desktop/src/renderer/src/features/search/use-server-search.ts` (wraps the shared hook with desktop's key, `online` and filters, maps `failed` to `skipped`), `ServerSection.tsx` (imports the notes), `use-search-results.ts`, `packages/client/src/index.ts`, `src/react.ts`
- Create: `apps/mobile-native/src/features/search/ServerResults.tsx`, `src/features/search/use-search-results.ts`
- Modify: `apps/mobile-native/src/features/search/SearchScreen.tsx`, `apps/mobile-native/app.config.ts` (e2e variant `extra.e2eHoldHistory: true`), `apps/mobile-native/e2e/support/imap-append.ts` (optional internal date)
- Create: `apps/mobile-native/src/core/e2e-core-options.ts` (React Native side: reads `extra.e2eHoldHistory` and returns `{ historyCadence: { startDelayMs: 3_600_000 } }` or `{}`)
- Modify: `packages/mobile-core/src/core/start-core-host.ts` (`CoreHostInput.historyCadence?: Partial<HistoryCadence>`), `src/core/mobile-core-input.ts` (`mobileCoreInput(deps, options?)` passes it on), `apps/mobile-native/src/core/worker-boot.ts` (captures the options into the worker boot), `src/core/worker-entry.ts`, `src/core/start-in-process-core.ts`, `src/app/__tests__/app-config.test.ts`
- Test: `packages/client/test/use-server-search-request.test.tsx`, `apps/mobile-native/src/features/search/__tests__/server-search.test.tsx`, `src/features/search/__tests__/server-search.greenmail.test.tsx`

**Interfaces:**

- Produces:
  - `@relay/client`: `SearchSession`, `SearchResult`, `EMPTY_SESSION`, `mergeLocal`, `mergeServer`, `localResults`, `serverResults` (moved unchanged); `OFFLINE_NOTE`, `PARTIAL_NOTE` (moved from desktop `ServerSection.tsx`, same text).
  - `@relay/client/react`: `type ServerSearchState = { status: 'idle' } | { status: 'pending'; key: string } | { status: ServerSearchStatus; key: string; threads: readonly ThreadSummary[] } | { status: 'failed'; key: string }`; `useServerSearchRequest(input: { readonly key: string; readonly enabled: boolean; readonly online: boolean; readonly request: (requestId: string) => ServerSearchRequest; readonly debounceMs: number; readonly retry: number }): ServerSearchState` (desktop's effect: request ids, ignores stale answers, remembers `unsupported` per client, `offline` when not online; a rejection gives `failed`; a change of `retry` sends the same request again and reports `pending` until it answers). `SERVER_SEARCH_DEBOUNCE_MS = 300` moves with it.
- Mobile: `useSearchResults(query: string | null): { local: readonly SearchResult[]; server: readonly SearchResult[]; serverState: ServerSearchState; localStatus; retryServer(): void }`: `key = query + '|' + scope + '|' + accountSetKey(accounts)` (the sorted account ids joined, from `listAccounts`); `useServerSearchRequest({ key, enabled: query !== null && local.settled, online: true, request: (id) => ({ requestId: id, q: query, accountId }), debounceMs: SERVER_SEARCH_DEBOUNCE_MS, retry })` (the request builder runs only while enabled, so `q` is never `null`); the session is merged with `mergeLocal`/`mergeServer` under the session query `key + '|' + retry`, so a new key or a retry starts an empty session and old server rows disappear at once; `retryServer` increments `retry`.
- `ServerResults`: title `Staršia pošta na serveri` (`accessibilityRole="header"`); `pending` shows `Hľadám na serveri...` (`accessibilityLiveRegion="polite"`); `partial` and `offline` show `PARTIAL_NOTE` / `OFFLINE_NOTE` under the rows; `failed` and `skipped` show `Hľadanie na serveri zlyhalo.` with `Skúsiť znova`; `idle` and `unsupported` render nothing; rows open `Thread { origin: 'search' }`.

- [ ] **Step 1: Write the failing tests**
  - `use-server-search-request.test.tsx` (client; `createDemoMailClient` with `serverSearch: { delayMs }` for answers, `createLocalMailClient` over a `RelayBridge` stand-in whose `local.search.server` invoke rejects for the transport failure): `sends one request after the debounce`, `never shows the answer of an older query` (key A, then key B before A answers: only B's threads are reported), `remembers an unsupported client` (`status: () => 'unsupported'`), `reports failed on a rejected request and retries on demand` (the retry reports `pending`, then the new answer), `reports offline without a request when not online`, `sends nothing while not enabled`.
  - Desktop: the existing search tests in `apps/desktop/src/renderer/test` (`search-palette-server.test.tsx`, `search-palette-local.test.tsx`, `search-palette.test.tsx` and the others) pass unchanged (`pnpm --filter @relay/desktop test -- search`).
  - `server-search.test.tsx` (mobile, demo client with `serverSearch: { delayMs: 50 }`, archived demo threads that only the server search returns): `shows server results after the local ones` (no server request before the local list settles); `shows a thread found locally and on the server once`; `shows the pending state and announces it`; `shows the partial note` (`status: () => 'partial'`); `shows the error with a retry for a skipped answer` (`status: () => 'skipped'`, then `Skúsiť znova` sends again and shows the results once the status is `ok`); `clears server results on retry, scope change and clear` (with a 500 ms delay: after each of the three actions the old server rows are gone before the next answer); `shows nothing for an unsupported client`.
  - `server-search.greenmail.test.tsx` (real core in process, `historyCadence: { startDelayMs: 3_600_000 }` so history backfill does not run): before the account is added (so before its first sync), append to INBOX a mail with internal date and `Date` 400 days ago and the unique word `kalamár` in its subject, so it is older than the initial window and no incremental sync sees it as new; after the first sync, `local.threads.list` with `q: 'kalamár'` is empty; searching `kalamár` in Hľadať shows the thread once, in the `Staršia pošta na serveri` section, and tapping it opens the thread with its text; `shows the error when the account cannot be searched` (the account's IMAP port changed to a closed port through `updateAccount`: the core answers `skipped` and the error with `Skúsiť znova` shows).
  - `app-config.test.ts`: the e2e variant sets `e2eHoldHistory`, production does not.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- use-server-search-request`, `pnpm --filter @relay/mobile-native test -- server-search app-config`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the shared hook, the desktop wrapper and the mobile section.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS, desktop expectations unchanged.
- [ ] **Step 5: Commit** `feat(mobile-native): search older mail on the mail server`

## Task C3: Add a task from a thread

**Files:**

- Modify: `packages/shared/src/ipc/local-channels.ts` (`'local.tasks.create': invokeChannel(ManualTaskInputSchema, TaskSchema)`), `packages/local-runtime/src/handlers/task-handlers.ts` (`services.tasks.createManual(userId, input)`), `packages/client/src/data/MailClient.ts` (`Organizer.createTask(input: ManualTaskInput): Promise<Task>`), `packages/client/src/local/local-mail-client.ts`, `packages/client/src/data/demo/demo-tasks.ts` (creates an open manual task in the demo data with the engine's title rule: given title, else the subject, else `Úloha`; an unknown thread rejects like the engine's `NotFoundError`), `apps/desktop/src/renderer/src/data/remote/RemoteMailClient.ts` (`not_implemented`), client test fakes
- Create: `apps/mobile-native/src/features/tasks/AddTaskScreen.tsx`, `src/features/tasks/PriorityChoice.tsx`, `src/features/tasks/use-add-task.ts`
- Modify: `apps/mobile-native/src/features/thread/ThreadHeader.tsx` (`Pridať úlohu` button), `src/navigation/routes.ts` (`AddTask: { threadId: ThreadId }` form sheet), `src/navigation/RootNavigator.tsx`
- Test: `packages/local-runtime/test/ipc/task-create.test.ts`, `apps/mobile-native/src/features/tasks/__tests__/add-task.test.tsx`

**Interfaces:**

- `useAddTask(threadId)`: `{ title, setTitle, priority, setPriority, submit(): Promise<void>, error: string | null, busy: boolean }`; `submit` calls `createTask({ threadId, title: title.trim() === '' ? undefined : title.trim(), priority })`, invalidates `queryKeys.taskLists()` and the thread lists, closes the sheet and shows `Úloha pridaná`; an error shows `describeError(error)` in the sheet and keeps the input.
- `AddTaskScreen`: title `Pridať úlohu` (header role); `Názov` field with the thread subject as placeholder (`subjectWithKeyOf`); `Priorita` choices from `TASK_PRIORITIES` labelled with `PRIORITY_NAME` (default `Bez priority`, selected state for VoiceOver); `Pridať` button (busy while saving).

- [ ] **Step 1: Write the failing tests**
  - `task-create.test.ts` (local-core harness over real SQLite): `creates a manual task over local.tasks.create` (`{ ok: true }` with `source: 'manual'`, `state: 'open'`, the thread's subject as title, priority `none`; `local.tasks.list` then returns it and `local.threads.list` with `view: 'tasks'` lists the thread); `uses the given title and priority`; `answers not_found for a thread that does not exist` (a well-formed thread id); `answers validation_failed for malformed input` (an empty `threadId` and an unknown priority).
  - `add-task.test.tsx` (demo client): `adds a task titled by the subject by default` (the client's `listTasks` then holds an open manual task for the thread with the subject as title; the toast `Úloha pridaná` has no `Späť`); `uses the typed title and the chosen priority`; `keeps the input and shows the error when saving fails` (the thread removed from the demo data through `demoClientWith` before `Pridať`).
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test -- task-create`, `pnpm --filter @relay/mobile-native test -- add-task`. Expected: FAIL.
- [ ] **Step 3: Implement** the channel, handler, client method and sheet.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add a task to a thread by hand on mobile`

## Task C4: Úlohy tab with completion and Späť

**Files:**

- Move (`git mv`): `apps/mobile/src/tasks/task-threads.ts` -> `packages/client/src/mobile/task-threads.ts`; `apps/mobile/src/tasks/use-complete-thread.ts` -> `packages/client/src/data/hooks/use-complete-thread.ts` (toasts, phases and `now` injected); `apps/mobile/src/state/completion-store.ts` -> `packages/client/src/mobile/completion-store.ts` as `createCompletionStore()`
- Modify: `packages/client/src/mobile/thread-actions.ts` (`threadActions(detail, ownEmails, origin: 'mail' | 'tasks' | 'search' = 'mail')`: for `tasks`, `done` is always offered first)
- Create: `apps/mobile-native/src/features/tasks/TasksScreen.tsx`, `src/features/tasks/PriorityLists.tsx`, `src/features/tasks/TaskRow.tsx`, `src/features/tasks/completions.ts` (`appCompletions = createCompletionStore()`), `src/features/tasks/use-app-complete-thread.ts`, `src/features/tasks/use-task-threads.ts`
- Modify: `apps/mobile-native/src/navigation/MainTabs.tsx` (`Úlohy` between `Pošta` and `Hľadať`), `src/navigation/routes.ts` (`MainTabParamList.Tasks`), `src/features/actions/use-app-mail-actions.ts` (`busy` = `appCompletions.isBusy`), `src/features/thread/use-thread-commands.ts` and `src/features/thread/ThreadActionBar.tsx` (origin passed to `threadActions`; `origin === 'tasks'`: `done` completes the thread's tasks), the `apps/mobile` call sites
- Test: `apps/mobile-native/src/features/tasks/__tests__/tasks.test.tsx`, `src/features/tasks/__tests__/task-completion.test.tsx`, `packages/client/test/mobile/thread-actions.test.ts` (new cases)

**Interfaces:**

- Produces: `shownTaskThreads(threads, phases: CompletionPhases): ThreadSummary[]` (moved); `createCompletionStore(): CompletionStore` with `{ usePhases, setPhase(threadId, phase | null), isBusy(threadId), reset() }`; `useCompleteThread(deps: { toasts: ToastSink; completions: CompletionStore; now: () => Date }): (thread: ThreadSummary) => void` (the moved hook: `completeThread`, card `Hotovo` with `Späť`, `revertChange`, then `restoreUnread`).
- `useTaskThreads(scope)`: `useThreadList({ view: 'tasks', ...scopeParams(scope) })` with the placeholder guard and `useThreadListPaging`, so all pages load at the end of the list.
- `TasksScreen`: header `Moje úlohy` with `AccountControl`; the loaded pages arranged by `shownTaskThreads` into `PriorityLists` (one section per non-empty `groupByPriorityOf(..., activeTaskPriority)` group, header `{PRIORITY_GROUP_LABEL}` read as `{label}, {n} {plural(n, 'konverzácia', 'konverzácie', 'konverzácií')}`); states `Načítavam úlohy...`, `Žiadne úlohy.`, `Úlohy sa nepodarilo načítať` with `Skúsiť znova`.
- `TaskRow({ thread, busy, onOpen, onComplete })`: two native buttons: a 44 pt check button labelled `Dokončiť úlohy: {row label}` and the row (subject with Jira key, sender, time, account in Všetky účty) opening `Thread { threadId, origin: 'tasks' }`; the row also has the VoiceOver action `Dokončiť úlohy`.

- [ ] **Step 1: Write the failing tests**
  - `thread-actions.test.ts` (client): `offers done first for a thread opened from Úlohy` (inbox, reminder and done states and a thread of own messages all start with `done` for origin `tasks`; origin `mail` keeps today's lists).
  - `tasks.test.tsx` (demo client): `shows one row per thread in desktop order`, `shows no heading for a priority without threads`, `reads the section heading with its count`, `follows the selected account`, `loads the next page at the end of the list` (more task threads than one page), `shows the loading state, then an error with a retry`.
  - `task-completion.test.tsx` (demo client): `completes every open task and undoes everything` (the row leaves, `Hotovo` card, `Späť` brings it back with its tasks open); `rolls back the completed task when another update fails` (a thread with two open tasks; after the list loads, the second task is removed from the demo data through `demoClientWith`, so its update fails: the first task is open again, the row is back once and the failure card shows); `starts once on a double tap`; `completes the tasks with Hotovo from a thread opened in Úlohy` (also for a thread of own messages).
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- thread-actions`, `pnpm --filter @relay/mobile-native test -- tasks task-completion`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the tab and the screen.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`. Expected: PASS, `apps/mobile` assertions unchanged.
- [ ] **Step 5: Commit** `feat(mobile-native): list task threads and complete them with Späť`

## Task C5: Účty screen with a second account and removal

**Files:**

- Modify: `packages/engine/src/services/accounts/account-service.ts` (`remove` deletes the secret first and propagates its failure), `packages/engine/test/support/fakes/infrastructure.ts` (`MemoryCredentialVault.failDelete: string | null`, like `failSet`)
- Create: `apps/mobile-native/src/features/accounts/AccountsScreen.tsx`, `src/features/accounts/AccountRow.tsx`, `src/features/accounts/use-remove-account.ts`, `src/features/accounts/evict-account.ts`
- Modify: `apps/mobile-native/src/features/accounts/use-add-account.ts` (after `createAccount`: `origin === 'accounts'` goes back to `Accounts`, otherwise resets to `Main` as Task C1 set), `src/features/accounts/AddAccountScreen.tsx`, `src/features/inbox/AccountPickerScreen.tsx` (`Spravovať účty` row), `src/features/scope/AccountControl.tsx` (always shown), `src/features/inbox/use-inbox-scope.ts` (`resetScopeIfRemoved(accountId)`), `src/features/search/use-search-results.ts` (drops sessions of a removed account), `src/navigation/routes.ts` (`AddAccount: { origin: 'welcome' | 'accounts' } | undefined`, `Accounts: undefined`), `src/navigation/RootNavigator.tsx`, `src/features/welcome/WelcomeScreen.tsx`, `apps/mobile-native/src/features/inbox/__tests__/inbox-pickers.test.tsx` (`hides the account control with one account` becomes `shows the account control with one account`)
- Test: `packages/engine/test/services/accounts.test.ts`, `apps/mobile-native/src/platform/__tests__/keychain-secret-store.test.ts` (`deletes a missing key without an error`), `apps/mobile-native/src/features/accounts/__tests__/accounts.greenmail.test.tsx`, `src/features/accounts/__tests__/accounts.test.tsx`

**Interfaces:**

- `AccountsScreen`: title `Účty`; one `AccountRow` per account in `listAccounts` order: name and e-mail, `Hlavný` for `isPrimary`, `Účet sa nevie prihlásiť` or `Účet sa nepodarilo synchronizovať` for an error status (tap opens `FixPassword` for a login error), and `Odobrať {email}` (44 pt); `Pridať účet` opens `AddAccount { origin: 'accounts' }`.
- `evictAccount(queryClient, accountId)`: first rewrites every cached thread page without an account filter (`Všetky účty` in Pošta, Úlohy through `view: 'tasks'` and the local search with `q`) to drop the threads whose `accountId` is the removed one (`queryClient.setQueriesData` over `queryKeys.threadLists()`, keeping the cursors), so the rows disappear at once and stay gone if the refetch fails; then removes the cached thread lists, thread details and task lists whose params name that account (`queryClient.removeQueries` with a predicate over `queryKeys`); then invalidates the `Všetky účty` lists, the task lists and the accounts, which refetches them.
- `useRemoveAccount()`: `remove(account)` asks with `Alert.alert('Odobrať účet {email}?', 'Pošta tohto účtu sa z telefónu zmaže. Na serveri zostane.', [{ text: 'Zrušiť', style: 'cancel' }, { text: 'Odobrať', style: 'destructive' }])`, then `removeAccount(account.id)`, `resetScopeIfRemoved(account.id)`, `evictAccount`, and when no account is left `navigation.reset` to `Welcome`; a failure shows `Účet sa nepodarilo odobrať: {describeError(error)}`. A server search answer that arrives for a key of the removed account, or for a `Všetky účty` key of the old account set, is ignored, because its key no longer matches; the session for the new key starts empty.

- [ ] **Step 1: Write the failing tests**
  - `accounts.test.tsx` (demo client): `lists accounts with the primary mark`, `opens Účty from the account picker`, `shows the account control with one account`.
  - `accounts.greenmail.test.tsx` (real core in process, memory platform, better-sqlite3 database in a temp file, two GreenMail users each with one delivered mail; `Alert.alert` spied and its buttons pressed by the test):
    - `adds a second account and returns to Účty`: from Účty, `Pridať účet`, the second user's settings; back on Účty (the tabs stay mounted underneath) both accounts are listed, the inbox in `Všetky účty` shows both mails and the account picker lists both.
    - `refuses an account that is already added` (`Tento účet už máš pridaný.`, still on the form).
    - `refuses a wrong password for the second account` (the shared login problem, nothing saved).
    - `removes an account with its mail and Keychain secret`: after `Odobrať` the second account is gone from Účty, its mail from the inbox, and the memory platform's secret store has no entry for its id; `Zrušiť` changes nothing.
    - `removes the selected account during a search`: account B selected, Úlohy holding a task of B, Hľadať showing B's mail and a server search for an old mail appended to B started; B removed before its answer is shown: every tab shows `Všetky účty`, no row of B is on any tab, and the server answer that arrives afterwards adds nothing.
    - `removes an account during a search in Všetky účty` (`Všetky účty` selected, Hľadať showing local results of both accounts and a server search for an old mail appended to B pending with a slow answer; B removed: B's rows leave the local results at once, the server section starts over with a new request for the remaining account, and B's late answer adds nothing).
    - `keeps the account when its secret cannot be deleted` (the memory platform's secret store rejects `delete` for B's key, a stub at the Keychain boundary: `Účet sa nepodarilo odobrať: ...` shows, B and its mail stay in Účty and the inbox, the secret is still stored; with deletion working again, `Odobrať` removes B and its secret).
    - `promotes the next account to primary` (removing the primary one marks the other `Hlavný`; `Nový mail` in `Všetky účty` uses it).
    - `keeps the removal after a restart` (the core is stopped and booted again on the same database file: one account, its mail, no row of the removed one).
    - `returns to Welcome after the last account is removed`.
  - `accounts.test.ts` (engine, `createTestEngine`): `keeps the account when its secret cannot be deleted` (`vault.failDelete` set: `remove` rejects with that error, the account is still listed, its threads stay, no `account.removed` event; after clearing `failDelete`, `remove` succeeds and `vault.get` returns `null`); the existing `deletes an account with its data and promotes the next primary` passes unchanged.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/engine test -- accounts` and `pnpm --filter @relay/mobile-native test -- accounts inbox-pickers`. Expected: FAIL.
- [ ] **Step 3: Implement** the removal order in the engine, the screen, the removal flow, the eviction and the add-flow origin.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/server test`, `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): manage accounts on the Účty screen`

## Task C6: Accessibility pass

**Files:**

- Create: `apps/mobile-native/test/support/accessibility-audit.ts`
- Modify: the screens and components the audit flags (expected: `ListState`, `ThreadHeader`, `MessageHeader`, `PickerSheet`, `ServerResults`, `PriorityLists`, `ToastCard`, `UncertainSends`, `UnsentMails`, the tab bar options), the users of `src/ui/use-reduced-motion.ts`
- Test: `apps/mobile-native/src/app/__tests__/accessibility.test.tsx`

**Interfaces:**

- `auditAccessibility(root: ReactTestInstance): readonly AccessibilityProblem[]`: walks host components; every element with `onPress`, `onAccessibilityAction`, `accessible` or `editable` (text inputs) must have a non-blank `accessibilityLabel` and an `accessibilityRole` (text inputs: a label); an element with a fixed `width`/`height` below 44 counting `hitSlop` is reported as `small`; elements sized by flex layout are not judged here (the device check in Task C7 measures them); `AccessibilityProblem = { label: string | null; testID: string | null; problem: 'unnamed' | 'no-role' | 'small' }`.

- [ ] **Step 1: Write the failing tests** `accessibility.test.tsx` (demo client): `names every control` on Welcome, Pridať účet, Opraviť heslo, Pošta, the folder and account pickers, the thread (with the action bar and attachments), the composer and the sender picker, the reminder sheet, the unsent, uncertain and `Stav mailu sa nedá overiť` rows with their retry, Úlohy, Hľadať with server results and with the server error, Pridať úlohu and Účty: `auditAccessibility` returns no problem; `marks screen and section titles as headers` (`Doručená pošta`, `Moje úlohy`, `Hľadať`, `Staršia pošta na serveri`, priority sections, `Účty`); `offers every gesture as a VoiceOver action` (inbox rows `Hotovo` and `Pripomenúť`, task rows `Dokončiť úlohy`); `turns animations off with reduce motion` (reduced motion set where Reanimated 4.7 reads it in tests, checked against Reanimated's own jest setup at implementation start, not through an `AccessibilityInfo` mock: a committed swipe and a toast reach their final position at once).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- accessibility`. Expected: FAIL on the problems the audit finds.
- [ ] **Step 3: Fix** every reported problem without changing visible copy except missing labels.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(mobile-native): name every control and respect reduced motion`

## Task C7: Simulator verification, E2E, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/tasks.yaml`, `e2e/flows/search.yaml`, `e2e/flows/accounts.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (append an old mail with `kalamár` and an old internal date in `BEFORE_FLOW` of `search`, whose flow starts with `clearState: true` and adds the account afterwards, so the append happens before that account's first sync, a second GreenMail user with one mail for `accounts`, the new flows at the end of `FLOWS`, `EMAIL2`/`PASSWORD2` in `flowEnv`), `e2e/subflows/add-imap-account.yaml` (works from Welcome and from Účty), `apps/mobile-native/e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": tabs, Úlohy and manual tasks, search with server results, Účty, the accessibility audit, the e2e history hold; `local.tasks.create`; the shared search and completion code in `@relay/client`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for bottom tabs and the config change), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all flows of PR 2a to 3c PASS in both modes:
  - `tasks`: open a thread, `Pridať úlohu`, pick `Vysoká`, `Pridať`; the `Úlohy` tab lists the thread under `Vysoká`; tap its check button, `Hotovo` appears, `Späť` brings it back.
  - `search`: `Hľadať`, type the seeded subject, the local result appears; type `kalamár`: nothing in the local list, then the old mail appears once under `Staršia pošta na serveri` (history is held in the e2e variant) and opens with its text.
  - `accounts`: account picker, `Spravovať účty`, `Pridať účet` with `EMAIL2`, both accounts listed and both mails in `Všetky účty`; `Odobrať` the second one, confirm, its mail is gone from every tab; relaunch the app, still one account and its mail (restart persists).
- [ ] **Step 3: Device checks** (record in the PR with screenshots): iPhone SE (3rd generation) and a large iPhone: tab bar, Úlohy sections, search with the server section and its error, Účty and the sheets (`fitToContents` with a `ScrollView` root, carried over from PR 2b) fit and scroll; Accessibility Inspector reports every control at least 44 x 44 pt, including flex-sized rows, the tab bar and navigation buttons; VoiceOver walks every tab and screen of Task C6 in a sensible order, reads section headers as headers, offers `Dokončiť úlohy`, `Hotovo` and `Pripomenúť` as actions and announces `Hľadám na serveri...` and new toasts; Reduce Motion on: no swipe, toast or sheet animation the app controls.
- [ ] **Step 4: Review gate before the last commit:** run `coderabbit review --agent --base main` and `codex exec -m gpt-6.2-sol -s read-only` with a self-contained prompt that has the reviewer read `~/.claude/CLAUDE.md`, `CLAUDE.md` and `docs/ARCHITECTURE.md` first and check the diff against them and against this plan's Review Focus (if CodeRabbit fails, run only the gpt-6.2-sol review and say so in the PR). Do a diff read against the same rules. Fix every valid finding and rerun the affected checks from Step 1; keep a list of rejected findings with the reason for each.
- [ ] **Step 5: Commit** `test(mobile-native): cover tasks, search and accounts on the simulator`, **open PR** `feat: tasks, search and accounts in the React Native app` with the E2E table, device checks and screenshots, then post one PR comment listing every rejected review finding with its reason.
