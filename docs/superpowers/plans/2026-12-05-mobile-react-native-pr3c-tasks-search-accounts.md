# Mobile React Native, PR 3c: Úlohy, Hľadať, Účty and accessibility - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the step 3 scope of the iOS app: a bottom tab bar with Pošta, Úlohy and Hľadať; search in the phone's database and then on the user's mail server; tasks added by hand from a thread and completed from the Úlohy list with Späť; an Účty screen to add a second account and remove one with its mail and Keychain secrets; and an accessibility pass over every screen.

**Architecture:** The root native stack keeps the onboarding screens, the thread, the composer and the sheets, and gains a `Main` screen that holds a bottom tab navigator. Search, task and completion rules that `apps/mobile` and desktop own move into `@relay/client` (search session merging, the server search state machine without desktop's UI store, task row ordering, the completion hook with injected toasts and phases), so desktop and both mobile apps share them. Manual tasks get the missing wiring for the engine use case that PR 1 added (`TaskService.createManual`): a `local.tasks.create` channel, a handler and `MailClient.createTask`. Accounts use the existing `createAccount` and `removeAccount`, which already delete the account's mail and its Keychain entry; the add flow learns to return to the Účty screen instead of resetting navigation.

**Tech Stack:** Everything from PR 2a, 2b, 3a and 3b, plus @react-navigation/bottom-tabs 7.22.0 (peer `@react-navigation/native` ^7.5.2, published 2026-11-15). Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Ciele": tasks added by hand, server search; "Obrazovky": Účty reachable from the account picker, Úlohy with **Pridať úlohu** (optional title, default the subject, and a priority), Hľadať with local results first and server results with their own loading and error states; "Účty a prihlásenie": removal deletes mail and secrets; "Overenie": Úlohy, Hľadať, odobratie účtu, reštart) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Úlohy", "Hľadať", "Spoločné pravidlá": three tabs, account scope for every tab, list states, 44 pt targets, VoiceOver names and gesture actions, reduced motion). Depends on PR 3b (`docs/superpowers/plans/2026-12-05-mobile-react-native-pr3b-actions-compose.md`) being merged; earlier Rulings apply.

## Global Constraints

- Desktop behavior does not change. Desktop search keeps its debounce, request ids, offline and unsupported handling and renders nothing on a failed server search, now through the shared state machine; `RemoteMailClient.createTask` rejects with `not_implemented`; desktop tests pass with unchanged expectations.
- `apps/mobile` keeps working with unchanged test assertions; only imports change and it injects its stores.
- iOS only. Slovak copy with diacritics, informal "ty", no em or en dash; exact strings are in the tasks.
- Worker and channel rules from earlier PRs; the new channel is zod validated by the router and by the bridge (PR 3a).
- Tests: the real demo client for pure screen tests (`demoClientWith(edit)` may change its data, not replace our services' behavior except where a task names the state it needs), the real core in process with GreenMail and better-sqlite3 for accounts, tasks and server search. Native boundaries only are stubbed (`Alert.alert`, `AccessibilityInfo`, the memory platform). Never `throw` in tests.
- Every control: an `accessibilityLabel`, an `accessibilityRole`, at least 44 x 44 pt (size or `hitSlop`); screen and section titles have `accessibilityRole="header"`; reduce motion is respected.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. No production builds.
- Out of scope: editing or deleting tasks, search filters and recent searches, account reordering and editing other than the password fix, Gmail (step 4), splits editing.
- Branch `feat/mobile-native-tasks-search-accounts` from `main` after PR 3b. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

- Tabs: `Pošta`, `Úlohy`, `Hľadať` in a bottom tab bar inside the root stack; the thread, composer and sheets open above the tabs (no tab bar there). The account scope (`useInboxScope().scope`) is shared by all three tabs.
- The account control in the headers is always shown, also with one account, because the Účty screen is reached from the account picker (`Spravovať účty` under the account choices). This replaces the PR 2b rule "account control only with 2+ accounts".
- Server search runs on its own after the local results, for queries in Hľadať (which always searches every folder), with desktop's 300 ms debounce. A failed request shows `Hľadanie na serveri zlyhalo.` with `Skúsiť znova` on mobile; desktop keeps showing nothing.
- A manual task gets a toast `Úloha pridaná` without `Späť` (deleting tasks is out of scope).
- Removing an account asks first: `Odobrať účet {email}?` with the message `Pošta tohto účtu sa z telefónu zmaže. Na serveri zostane.` and the buttons `Zrušiť` and `Odobrať`. Removing the last account returns to Welcome.

## Review Focus

- A search typed quickly or cleared while the server request runs, or a server answer for an older query: only the latest query's results show, a thread found both locally and on the server appears once, and a slow answer never replaces newer results (Task C2 `shows a thread found locally and on the server once`, `never shows the answer of an older query`).
- The selected account is removed while Úlohy or Hľadať show it, or the removed account was primary: every tab falls back to `Všetky účty`, the new primary account is used for new mail, and nothing of the removed account stays on screen (Task C5 `removes an account with its mail and Keychain secret`, `promotes the next account to primary`).
- Completing a task thread, then pressing Späť after a partial failure or after a newer action: the rules of `completeThread` and `revertChange` hold, the row comes back once, and unread state is restored (Task C4 `completes every open task and undoes everything`, `rolls back when one task update fails`).
- Adding a second account with a wrong password or an address that is already added: the Slovak problem shows, nothing is saved and navigation stays on the form (Task C5 `adds a second account and returns to Účty`, `refuses an account that is already added`).
- A VoiceOver user on any screen: every control is named, every gesture action has a VoiceOver action, headers are announced as headers and search status changes are announced (Task C6 `names every control and keeps 44 pt targets`).

---

## Task C1: Tab bar and local search

**Files:**

- Move (`git mv`): `apps/mobile/src/search/use-search-text.ts` -> `packages/client/src/data/hooks/use-search-text.ts` (test `apps/mobile/test/search-text.test.tsx` stays in `apps/mobile`, imports change)
- Create: `apps/mobile-native/src/navigation/MainTabs.tsx`, `src/navigation/tab-icons.tsx`, `src/features/search/SearchScreen.tsx`, `src/features/search/SearchField.tsx`, `src/features/search/use-local-search.ts`, `src/features/scope/AccountControl.tsx` (the PR 2b inbox account control, shared by the three tab headers)
- Modify: `apps/mobile-native/package.json` (@react-navigation/bottom-tabs 7.22.0), `src/navigation/routes.ts` (`Main` with `MainTabParamList = { Mail: undefined; Search: undefined }`; Task C4 adds `Tasks`), `src/navigation/RootNavigator.tsx`, `src/features/inbox/InboxHeader.tsx`, `src/features/inbox/InboxList.tsx` (row list reusable without gestures), `packages/client/src/react.ts`
- Test: `apps/mobile-native/src/features/search/__tests__/search.test.tsx`, `src/navigation/__tests__/root-navigator.test.tsx`

**Interfaces:**

- `MainTabs`: tabs `Pošta` and `Hľadať` (Task C4 inserts `Úlohy` between them), each with an icon and `tabBarAccessibilityLabel` equal to the title; the initial route of `RootNavigator` with accounts is `Main`.
- `useSearchText(): { text: string; query: string | null; setText(text: string): void }` (moved unchanged: 200 ms debounce, trimmed, `null` for blank).
- `useLocalSearch(query: string | null)`: `params = { view: 'inbox', everywhere: true, q: query, ...scopeParams(scope) }`, `useThreadList` and `useThreadListPaging` as the inbox does; disabled while `query` is `null`.
- `SearchScreen`: header `Hľadať` with `AccountControl`; `SearchField` (`accessibilityLabel="Hľadať v pošte"`, placeholder `Odosielateľ alebo predmet`, clear button `Vymazať hľadanie`); before typing `Hľadaj podľa odosielateľa alebo predmetu.`; loading `Hľadám...`; empty `Nič sme nenašli`; error `Hľadanie zlyhalo` with `Skúsiť znova`; rows as in Pošta without gestures, a tap opens `Thread { threadId, origin: 'search' }`.

- [ ] **Step 1: Write the failing tests**
  - `search.test.tsx` (demo client): `searches every folder in the selected account` (a subject from Archív and one from Doručená pošta both appear; with one account selected, the other account's match does not), `starts empty and explains no results`, `opens a result with actions for its state`, `loads more results at the end of the list`.
  - `root-navigator.test.tsx`: `shows Pošta and Hľadať tabs` (both tab buttons with their labels; switching keeps the inbox scroll position by keeping the screen mounted), existing tests keep passing.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- search root-navigator`. Expected: FAIL.
- [ ] **Step 3: Implement** the tabs, the move and the screen.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): add the tab bar and search the phone's mail`

## Task C2: Search on the mail server

**Files:**

- Move (`git mv`): `apps/desktop/src/renderer/src/features/search/search-session.ts` -> `packages/client/src/rules/search-session.ts` (its test `apps/desktop/src/renderer/test/search-session.test.ts` moves to `packages/client/test/search-session.test.ts` with unchanged assertions)
- Create: `packages/client/src/data/hooks/use-server-search-request.ts`, `packages/client/src/rules/server-search-notes.ts`
- Modify: `apps/desktop/src/renderer/src/features/search/use-server-search.ts` (wraps the shared hook, maps `failed` to `skipped`), `ServerSection.tsx` (imports the notes), `use-search-results.ts`, `packages/client/src/index.ts`, `src/react.ts`
- Create: `apps/mobile-native/src/features/search/ServerResults.tsx`, `src/features/search/use-search-results.ts`
- Modify: `apps/mobile-native/src/features/search/SearchScreen.tsx`
- Test: `packages/client/test/use-server-search-request.test.tsx`, `apps/mobile-native/src/features/search/__tests__/server-search.test.tsx`, `src/features/search/__tests__/server-search.greenmail.test.tsx`

**Interfaces:**

- Produces:
  - `@relay/client`: `SearchSession`, `SearchResult`, `EMPTY_SESSION`, `mergeLocal`, `mergeServer`, `localResults`, `serverResults` (moved unchanged); `OFFLINE_NOTE`, `PARTIAL_NOTE` (moved from desktop `ServerSection.tsx`, same text).
  - `@relay/client/react`: `type ServerSearchState = { status: 'idle' } | { status: 'pending'; key: string } | { status: ServerSearchStatus; key: string; threads: readonly ThreadSummary[] } | { status: 'failed'; key: string }`; `useServerSearchRequest(input: { key: string; enabled: boolean; online: boolean; request: (requestId: string) => ServerSearchRequest; debounceMs: number }, retry: number): ServerSearchState` (desktop's effect: request ids, ignores stale answers, remembers `unsupported` per client, `offline` when not online; a rejection gives `failed`; a change of `retry` sends the same request again). `SERVER_SEARCH_DEBOUNCE_MS = 300` moves with it.
- Mobile: `useSearchResults(query)` combines `useLocalSearch` and `useServerSearchRequest({ key: query + scope, enabled: query !== null, online: true, request: (id) => ({ requestId: id, q: query, ...(scope account) }) })` through `mergeLocal`/`mergeServer`. `ServerResults`: title `Staršia pošta na serveri` (`accessibilityRole="header"`); `pending` shows `Hľadám na serveri...` (`accessibilityLiveRegion="polite"`); `partial` and `offline` show `PARTIAL_NOTE` / `OFFLINE_NOTE` under the rows; `failed` shows `Hľadanie na serveri zlyhalo.` with `Skúsiť znova`; `idle`, `unsupported` and `skipped` render nothing; rows open `Thread { origin: 'search' }`.

- [ ] **Step 1: Write the failing tests**
  - `use-server-search-request.test.tsx` (client, a demo client whose `searchServer` answers are queued by the test through `demoClientWith`): `sends one request after the debounce`, `never shows the answer of an older query`, `remembers an unsupported client`, `reports failed on a rejected request and retries on demand`, `reports offline without a request when not online`.
  - Desktop: the existing search tests in `apps/desktop/src/renderer/test` (`search-palette-server.test.tsx`, `search-palette-local.test.tsx`, `search-palette.test.tsx` and the others) pass unchanged (`pnpm --filter @relay/desktop test -- search`).
  - `server-search.test.tsx` (mobile, demo client with queued server answers): `shows server results after the local ones`, `shows a thread found locally and on the server once`, `shows the pending state and announces it`, `shows the partial note`, `shows the error with a retry that sends the request again`, `shows nothing for an unsupported client`.
  - `server-search.greenmail.test.tsx` (real core in process): append to INBOX a mail dated 400 days ago with the unique word `kalamár` in its subject (the IMAP append helper from `apps/mobile-native/e2e/support/imap-append.ts` gains an optional internal date); after the first sync, searching `kalamár` shows that thread exactly once, in the server section or, if history backfill already stored it, in the local list.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- use-server-search-request`, `pnpm --filter @relay/mobile-native test -- server-search`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the shared hook, the desktop wrapper and the mobile section.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS, desktop expectations unchanged.
- [ ] **Step 5: Commit** `feat(mobile-native): search older mail on the mail server`

## Task C3: Add a task from a thread

**Files:**

- Modify: `packages/shared/src/ipc/local-channels.ts` (`'local.tasks.create': invokeChannel(ManualTaskInputSchema, TaskSchema)`), `packages/local-runtime/src/handlers/task-handlers.ts` (`services.tasks.createManual(userId, input)`), `packages/client/src/data/MailClient.ts` (`Organizer.createTask(input: ManualTaskInput): Promise<Task>`), `packages/client/src/local/local-mail-client.ts`, `packages/client/src/data/demo/demo-tasks.ts` (creates an open manual task in the demo data with the engine's title rule: given title, else the subject, else `Úloha`), `apps/desktop/src/renderer/src/data/remote/RemoteMailClient.ts` (`not_implemented`), client test fakes
- Create: `apps/mobile-native/src/features/tasks/AddTaskScreen.tsx`, `src/features/tasks/PriorityChoice.tsx`, `src/features/tasks/use-add-task.ts`
- Modify: `apps/mobile-native/src/features/thread/ThreadHeader.tsx` (`Pridať úlohu` button), `src/navigation/routes.ts` (`AddTask: { threadId: ThreadId }` form sheet), `src/navigation/RootNavigator.tsx`
- Test: `packages/local-runtime/test/ipc/task-create.test.ts`, `apps/mobile-native/src/features/tasks/__tests__/add-task.test.tsx`

**Interfaces:**

- `useAddTask(threadId)`: `{ title, setTitle, priority, setPriority, submit(): Promise<void>, error: string | null, busy: boolean }`; `submit` calls `createTask({ threadId, title: title.trim() === '' ? undefined : title.trim(), priority })`, invalidates `queryKeys.taskLists()` and the thread lists, closes the sheet and shows `Úloha pridaná`; an error shows `describeError(error)` in the sheet and keeps the input.
- `AddTaskScreen`: title `Pridať úlohu` (header role); `Názov` field with the thread subject as placeholder (`subjectWithKeyOf`); `Priorita` choices from `TASK_PRIORITIES` labelled with `PRIORITY_NAME` (default `Bez priority`, selected state for VoiceOver); `Pridať` button (busy while saving).

- [ ] **Step 1: Write the failing tests**
  - `task-create.test.ts` (local-core harness, in-memory ports): `creates a manual task over local.tasks.create` (`{ ok: true }` with `source: 'manual'`, `state: 'open'`, the thread's subject as title, priority `none`); `uses the given title and priority`; `answers validation_failed for a missing thread`.
  - `add-task.test.tsx` (demo client): `adds a task titled by the subject by default` (the Úlohy query then lists the thread; the toast `Úloha pridaná`); `uses the typed title and the chosen priority`; `keeps the input and shows the error when saving fails` (a thread id unknown to the demo data).
- [ ] **Step 2: Run** `pnpm --filter @relay/local-runtime test -- task-create`, `pnpm --filter @relay/mobile-native test -- add-task`. Expected: FAIL.
- [ ] **Step 3: Implement** the channel, handler, client method and sheet.
- [ ] **Step 4: Run** `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add a task to a thread by hand on mobile`

## Task C4: Úlohy tab with completion and Späť

**Files:**

- Move (`git mv`): `apps/mobile/src/tasks/task-threads.ts` -> `packages/client/src/mobile/task-threads.ts`; `apps/mobile/src/tasks/use-complete-thread.ts` -> `packages/client/src/data/hooks/use-complete-thread.ts` (toasts, phases and `now` injected); `apps/mobile/src/state/completion-store.ts` -> `packages/client/src/mobile/completion-store.ts` as `createCompletionStore()`
- Create: `apps/mobile-native/src/features/tasks/TasksScreen.tsx`, `src/features/tasks/PriorityLists.tsx`, `src/features/tasks/TaskRow.tsx`, `src/features/tasks/completions.ts` (`appCompletions = createCompletionStore()`), `src/features/tasks/use-app-complete-thread.ts`
- Modify: `apps/mobile-native/src/navigation/MainTabs.tsx` (`Úlohy` between `Pošta` and `Hľadať`), `src/navigation/routes.ts` (`MainTabParamList.Tasks`), `src/features/actions/use-app-mail-actions.ts` (`busy` = `appCompletions.isBusy`), `src/features/thread/use-thread-commands.ts` (`origin === 'tasks'`: `done` completes the thread's tasks), the `apps/mobile` call sites
- Test: `apps/mobile-native/src/features/tasks/__tests__/tasks.test.tsx`, `src/features/tasks/__tests__/task-completion.test.tsx`

**Interfaces:**

- Produces: `shownTaskThreads(threads, phases: CompletionPhases): ThreadSummary[]` (moved); `createCompletionStore(): CompletionStore` with `{ usePhases, setPhase(threadId, phase | null), isBusy(threadId), reset() }`; `useCompleteThread(deps: { toasts: ToastSink; completions: CompletionStore; now: () => Date }): (thread: ThreadSummary) => void` (the moved hook: `completeThread`, card `Hotovo` with `Späť`, `revertChange`, then `restoreUnread`).
- `TasksScreen`: header `Moje úlohy` with `AccountControl`; list `useThreadList({ view: 'tasks', ...scopeParams(scope) })` arranged by `shownTaskThreads` into `PriorityLists` (one section per non-empty `groupByPriorityOf(..., activeTaskPriority)` group, header `{PRIORITY_GROUP_LABEL}` read as `{label}, {n} {plural(n, 'konverzácia', 'konverzácie', 'konverzácií')}`); states `Načítavam úlohy...`, `Žiadne úlohy.`, `Úlohy sa nepodarilo načítať` with `Skúsiť znova`.
- `TaskRow({ thread, busy, onOpen, onComplete })`: two native buttons: a 44 pt check button labelled `Dokončiť úlohy: {row label}` and the row (subject with Jira key, sender, time, account in Všetky účty) opening `Thread { threadId, origin: 'tasks' }`; the row also has the VoiceOver action `Dokončiť úlohy`.

- [ ] **Step 1: Write the failing tests** (demo client)
  - `tasks.test.tsx`: `shows one row per thread in desktop order`, `shows no heading for a priority without threads`, `reads the section heading with its count`, `follows the selected account`, `shows the loading state, then an error with a retry`.
  - `task-completion.test.tsx`: `completes every open task and undoes everything` (the row leaves, `Hotovo` card, `Späť` brings it back with its tasks open), `rolls back when one task update fails` (a task id the demo data cannot update), `starts once on a double tap`, `completes the tasks with Hotovo from a thread opened in Úlohy`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- tasks task-completion`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the tab and the screen.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`. Expected: PASS, `apps/mobile` assertions unchanged.
- [ ] **Step 5: Commit** `feat(mobile-native): list task threads and complete them with Späť`

## Task C5: Účty screen with a second account and removal

**Files:**

- Create: `apps/mobile-native/src/features/accounts/AccountsScreen.tsx`, `src/features/accounts/AccountRow.tsx`, `src/features/accounts/use-remove-account.ts`
- Modify: `apps/mobile-native/src/features/accounts/use-add-account.ts` (after `createAccount`: `origin === 'accounts'` goes back to `Accounts`, otherwise resets to `Main` as today), `src/features/accounts/AddAccountScreen.tsx`, `src/features/inbox/AccountPickerScreen.tsx` (`Spravovať účty` row), `src/features/scope/AccountControl.tsx` (always shown), `src/navigation/routes.ts` (`AddAccount: { origin: 'welcome' | 'accounts' } | undefined`, `Accounts: undefined`), `src/navigation/RootNavigator.tsx`, `src/features/welcome/WelcomeScreen.tsx`, `apps/mobile-native/src/features/inbox/__tests__/inbox-pickers.test.tsx` (`hides the account control with one account` becomes `shows the account control with one account`)
- Test: `apps/mobile-native/src/features/accounts/__tests__/accounts.greenmail.test.tsx`, `src/features/accounts/__tests__/accounts.test.tsx`

**Interfaces:**

- `AccountsScreen`: title `Účty`; one `AccountRow` per account in `listAccounts` order: name and e-mail, `Hlavný` for `isPrimary`, `Účet sa nevie prihlásiť` or `Účet sa nepodarilo synchronizovať` for an error status (tap opens `FixPassword` for a login error), and `Odobrať {email}` (44 pt); `Pridať účet` opens `AddAccount { origin: 'accounts' }`.
- `useRemoveAccount()`: `remove(account)` asks with `Alert.alert('Odobrať účet {email}?', 'Pošta tohto účtu sa z telefónu zmaže. Na serveri zostane.', [{ text: 'Zrušiť', style: 'cancel' }, { text: 'Odobrať', style: 'destructive' }])`, then `removeAccount(account.id)`, `queryClient.invalidateQueries({ queryKey: queryKeys.all })`, and when no account is left `navigation.reset` to `Welcome`; a failure shows `Účet sa nepodarilo odobrať: {describeError(error)}`.

- [ ] **Step 1: Write the failing tests**
  - `accounts.test.tsx` (demo client): `lists accounts with the primary mark`, `opens Účty from the account picker`, `shows the account control with one account`.
  - `accounts.greenmail.test.tsx` (real core in process, memory platform, two GreenMail users each with one delivered mail; `Alert.alert` spied and its buttons pressed by the test):
    - `adds a second account and returns to Účty`: from Účty, `Pridať účet`, the second user's settings; back on Účty both accounts are listed, the inbox in `Všetky účty` shows both mails and the account picker lists both.
    - `refuses an account that is already added` (`Tento účet už máš pridaný.`, still on the form).
    - `refuses a wrong password for the second account` (the shared login problem, nothing saved).
    - `removes an account with its mail and Keychain secret`: after `Odobrať` the second account is gone from Účty, its mail from the inbox, and the memory platform's secret store has no entry for its id; `Zrušiť` changes nothing.
    - `promotes the next account to primary` (removing the primary one marks the other `Hlavný`; `Nový mail` in `Všetky účty` uses it).
    - `returns to Welcome after the last account is removed`.
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/mobile-native test -- accounts inbox-pickers`. Expected: FAIL.
- [ ] **Step 3: Implement** the screen, the removal flow and the add-flow origin.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): manage accounts on the Účty screen`

## Task C6: Accessibility pass

**Files:**

- Create: `apps/mobile-native/test/support/accessibility-audit.ts`
- Modify: the screens and components the audit flags (expected: `ListState`, `ThreadHeader`, `MessageHeader`, `PickerSheet`, `ServerResults`, `PriorityLists`, `ToastCard`, the tab bar options), `src/ui/use-reduced-motion.ts` users
- Test: `apps/mobile-native/src/app/__tests__/accessibility.test.tsx`

**Interfaces:**

- `auditAccessibility(root: ReactTestInstance): readonly AccessibilityProblem[]`: walks host components; every element with `onPress`, `onAccessibilityAction` or `accessible` must have a non-blank `accessibilityLabel` and an `accessibilityRole`, and a pressable must be at least 44 pt in width and height counting `hitSlop` (from its flattened style `width`/`height`/`minHeight`/`minWidth`, or from `hitSlop` around a measured icon size); `AccessibilityProblem = { label: string | null; testID: string | null; problem: 'unnamed' | 'no-role' | 'small' }`.

- [ ] **Step 1: Write the failing tests** `accessibility.test.tsx` (demo client): `names every control and keeps 44 pt targets` on Welcome, Pošta, the folder and account pickers, the thread (with the action bar and attachments), the composer, the reminder sheet, Úlohy, Hľadať with server results, Pridať úlohu and Účty: `auditAccessibility` returns no problem; `marks screen and section titles as headers` (`Doručená pošta`, `Moje úlohy`, `Hľadať`, `Staršia pošta na serveri`, priority sections, `Účty`); `offers every gesture as a VoiceOver action` (inbox rows `Hotovo` and `Pripomenúť`, task rows `Dokončiť úlohy`); `turns animations off with reduce motion` (with `AccessibilityInfo.isReduceMotionEnabled` resolving `true`, a committed swipe and a toast change without a running animation: the Reanimated test helpers report the final value at once).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- accessibility`. Expected: FAIL on the problems the audit finds.
- [ ] **Step 3: Fix** every reported problem without changing visible copy except missing labels.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(mobile-native): name every control and respect reduced motion`

## Task C7: Simulator verification, E2E and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/tasks.yaml`, `e2e/flows/search.yaml`, `e2e/flows/accounts.yaml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (append an old mail with `kalamár` before `search`, a second GreenMail user with one mail for `accounts`, the new flows at the end of `FLOWS`, `EMAIL2`/`PASSWORD2` in `flowEnv`), `e2e/support/imap-append.ts` (optional internal date), `e2e/subflows/add-imap-account.yaml` (works from Welcome and from Účty), `apps/mobile-native/e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": tabs, Úlohy and manual tasks, search with server results, Účty, the accessibility audit; `local.tasks.create`; the shared search and completion code in `@relay/client`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` for bottom tabs), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all flows of PR 2a to 3c PASS in both modes:
  - `tasks`: open a thread, `Pridať úlohu`, pick `Vysoká`, `Pridať`; the `Úlohy` tab lists the thread under `Vysoká`; tap its check button, `Hotovo` appears, `Späť` brings it back.
  - `search`: `Hľadať`, type the seeded subject, the local result appears; type `kalamár`, the old mail appears once (server section or local list) and opens.
  - `accounts`: account picker, `Spravovať účty`, `Pridať účet` with `EMAIL2`, both accounts listed and both mails in `Všetky účty`; `Odobrať` the second one, confirm, its mail is gone; relaunch the app, still one account and its mail (restart persists).
- [ ] **Step 3: Device checks** (record in the PR with screenshots): iPhone SE (3rd generation) and a large iPhone: tab bar, Úlohy sections, search with the server section, Účty and the sheets (`fitToContents` with a `ScrollView` root, carried over from PR 2b) fit and scroll; VoiceOver walks every tab, reads section headers as headers, offers `Dokončiť úlohy`, `Hotovo` and `Pripomenúť` as actions and announces `Hľadám na serveri...`; Reduce Motion on: no swipe, toast or sheet animation the app controls.
- [ ] **Step 4: Run** `coderabbit review --agent --base main` (fallback `codex review -c model="gpt-6.2-sol"`) and a diff read against Review Focus and the rule files; fix valid findings.
- [ ] **Step 5: Commit** `test(mobile-native): cover tasks, search and accounts on the simulator` and **open PR** `feat: tasks, search and accounts in the React Native app` with the E2E table, device checks and screenshots.
