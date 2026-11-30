# Mobile app, first version with demo data - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An iPhone app with mail, tasks and search that runs entirely on the existing demo data, built so the demo client can later be replaced by the server client without rewriting screens.

**Architecture:** PR 1 moves the client contracts, demo client, query cache and shared rules from the desktop renderer into `@relay/client`, with no desktop behavior change. PR 2 and PR 3 build `apps/mobile` (React + Vite + Capacitor) on top of `@relay/client` and `@relay/ui`. Only the mobile composition root creates `createDemoMailClient`.

**Tech Stack:** React 19.2.9, TanStack Query 5.90.21, Zustand 5.0.16, Vite 7.3.8, Vitest 3.2.7 + Testing Library (jsdom), Capacitor 8.6.2 for iOS (Swift Package Manager).

**Spec:** `docs/superpowers/specs/2026-11-30-mobile-app-design.md`. Visual direction: `design/prototype/mobile.html`. Where they differ, the spec wins.

## Global Constraints

- No change to `@relay/engine`, server, API, database, stored settings or desktop behavior.
- `apps/mobile` and `apps/desktop` never import each other. Packages never import from apps.
- TypeScript strict. One responsibility per file, aim for < 150 lines (hard limit 300). No `else`/`else if`, `any` or code comments. No `throw` in tests. Do not mock our own services: tests use the real demo client and a real `QueryClient`.
- All UI copy is Slovak with diacritics and uses only the normal hyphen.
- No AI in mobile: never render `aiSummary`, `aiOneLiner`, `replySuggestions`, `checklist`, `aiWhat` or `task.title`, and never call AI methods.
- Out of scope: calendar, notifications, settings, account management, automations, split editing, labels, attachments, drafts, Cc/Bcc, forwarding, scheduled send, task editing, light themes, Android, iPad and landscape.
- The app makes no network request on its own. Remote mail images load only after consent. Fonts and icons are bundled.
- Touch targets are at least 44 x 44 pt. Respect safe areas and `prefers-reduced-motion`. Every control has a VoiceOver name.
- Pin exact versions: `@capacitor/core`, `@capacitor/cli` and `@capacitor/ios` 8.6.2, `@capacitor/app` 8.1.2, `@capacitor/keyboard` 8.0.6. Do not use Capacitor 9, which was released on 2026-11-30.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and `pnpm test`; run `pnpm test:infra:up` before full tests. Do not build the desktop app. The mobile build in the simulator steps is allowed because the iOS app is the deliverable.
- Each PR starts from current `main` after the previous PR is merged. Before its commit, every task needs a CodeRabbit CLI review and a diff review. If CodeRabbit is unavailable, use only the `gpt-6.2-sol` review. Commits and PRs have no AI attribution.

## Review Focus

- Tapping Odoslať twice quickly: exactly one mail is sent (Task 8).
- Sending fails after the editor has closed: the text is not lost and can be reopened (Task 8).
- Späť is tapped twice, or while the original action is still running: the undo runs once and only after that action (Task 6).
- The account changes while an account-specific split tab is selected: the inbox falls back to Dôležité, not an empty hidden tab (Task 5).
- The opened thread cannot be loaded: the screen offers Skúsiť znova and the back button still works (Task 7).

---

## PR 1: `refactor/shared-client-package`

Paths below are relative to `apps/desktop/src/renderer/src` (`R/`) and `packages/client/src` (`C/`). Use `git mv` to keep history. Update imports in desktop source, `apps/desktop/src/renderer/test`, `apps/desktop/test` and `apps/desktop/qa`. Leave no re-export shims behind.

### Task 1: `@relay/client` with contracts and the demo client

**Files:**

- Create: `packages/client/{package.json,tsconfig.json,eslint.config.js,vitest.config.ts}`, following `packages/ui` (`react: true`, boundary `package`, jsdom)
- Create: `C/index.ts`, `C/demo.ts`
- Move `R/data/` to `C/data/`: `MailClient.ts`, `CalendarClient.ts`, `GoogleCalendarClient.ts`, `TaskSystemClient.ts`, `errors.ts`, `event-bus.ts`, `list-membership.ts`, `thread-order.ts`, `thread-projection.ts` and all of `demo/`
- Move: `R/lib/text.ts`, `R/lib/dates.ts` to `C/lib/`
- Modify: `packages/config/eslint/boundaries.js`, `apps/desktop/package.json`, `pnpm-lock.yaml`
- Test: `packages/config/test/boundaries.test.ts`, `packages/client/test/demo-client.test.ts`

**Interfaces:**

- Produces `@relay/client`: every export of the moved contract, error, event bus, projection, order, membership, text and date files.
- Produces `@relay/client/demo`: `createDemoMailClient(options?: DemoMailClientOptions): MailClient`, plus the demo exports already used by desktop tests (from `demo-state`, `seed/ids`, `seed/build-state`, `seed/types`, `seed/automations`, `demo-history`, `demo-task-system-data`, `demo-task-systems`, `demo-server-search`, `demo-rule-parser`, `demo-message-location`, `demo-message-bodies` and `demo-drafts`).
- The main entry never imports the demo entry. Production desktop code imports `@relay/client/demo` only in `R/session/services.ts`.

- [ ] **Step 1: Record the baseline.** Run `pnpm test:infra:up && pnpm --filter @relay/desktop test`. Expected: PASS. Put the number of test files and tests in the PR description.
- [ ] **Step 2: Write the failing boundary test** in the existing packages test:

```ts
expect(await lint(config, "import { x } from '@relay/mobile';\n", 'src/x.ts')).toHaveLength(1);
```

- [ ] **Step 3: Run** `pnpm --filter @relay/config test`. Expected: FAIL, received length 0.
- [ ] **Step 4: Extend** the `appsRestriction` regex to `desktop|server|mobile`, then rerun. Expected: PASS.
- [ ] **Step 5: Write the failing package test** `lists the demo inbox through the public entry`: `createDemoMailClient().listThreads({ view: 'inbox' })` resolves with `items.length > 0`, and every item has `state === 'inbox'`. Run `pnpm install && pnpm --filter @relay/client test`. Expected: FAIL because `@relay/client/demo` does not exist yet.
- [ ] **Step 6: Move the files,** define both entries, add `"@relay/client": "workspace:*"` to the desktop dev dependencies next to `@relay/ui`, and rewrite imports.
- [ ] **Step 7: Verify.** Run lint, typecheck and test for `@relay/client` and `@relay/desktop`. Expected: PASS, with the desktop test counts unchanged.
- [ ] **Step 8: Commit** `refactor(client): extract client contracts and demo data`.

### Task 2: Shared query cache and hooks

**Files:**

- Create: `C/data/hooks/client-context.tsx`, `C/react.ts`
- Move `R/data/hooks/` to `C/data/hooks/`: `account-list-refresh.ts`, `ai-job-cache.ts`, `calendar-keys.ts`, `invalidation-batch.ts`, `keep-active-task.ts`, `keyed-throttle.ts`, `query-keys.ts`, `realtime-cache.ts`, `sync-status-cache.ts`, `task-system-keys.ts`, `thread-action-queue.ts`, `thread-cache.ts`, `thread-changes.ts`, `thread-pages.ts`, `thread-range.ts`, `use-history-progress.ts`, `use-mail-queries.ts`, `use-message-body.ts`, `use-realtime-sync.ts`, `use-sync-progress.ts`, `use-thread-action.ts`, `use-thread-list-paging.ts`
- Modify: `R/data/hooks/services-context.tsx`
- Test: `packages/client/test/client-context.test.tsx`

**Interfaces:**

- Produces `@relay/client/react`: every export of the moved hook and cache files, plus `ClientProvider({ client, children }: { readonly client: MailClient; readonly children: ReactNode })` and `useClient(): MailClient`.
- Desktop `ServicesProvider` wraps its children in `<ClientProvider client={services.client}>`. `AppContextProvider`, `useAppContext` and `useServices` stay in desktop. All desktop hooks import `useClient` from `@relay/client/react`.
- `react` and `@tanstack/react-query` are peer dependencies of `@relay/client` and also dev dependencies for its tests.

- [ ] **Step 1: Write the failing test** `updates a cached list when the client emits a change`. Render a probe inside `QueryClientProvider` and `ClientProvider` that calls `useRealtimeSync()` and shows `useThreadList({ view: 'inbox' }).data?.items.length`. Wait for the first count, call `client.applyThreadAction(firstId, { type: 'done' })` directly and expect the count to drop by 1.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test`. Expected: FAIL because `@relay/client/react` does not exist yet.
- [ ] **Step 3: Move the files,** add the context and entry, and rewrite imports. No moved file may import `Platform`, `SessionController`, desktop UI state or toasts.
- [ ] **Step 4: Verify.** Run lint, typecheck and test for both packages. Expected: PASS, with the desktop test counts unchanged.
- [ ] **Step 5: Commit** `refactor(client): share the query cache and thread hooks`.

### Task 3: Shared mail rules and safe HTML mail

**Files:**

- Move to `C/rules/`: `R/features/mail/{task-completion,thread-open-tasks,reply-draft,send-queue,jira-display}.ts`, `R/features/reminders/presets.ts`, `R/features/tasks/{priority-labels,priority-groups}.ts`, `R/features/compose/recipients/address-parsing.ts`, `R/features/colors/name-colors.ts`
- Move to `C/mail-html/`: `R/features/thread/{html-mail,blocked-images,selectable-candidates,srcset,fit-mail-width,measure-mail-frame,frame-height-settler,use-frame-height}.ts`
- Create in `C/rules/`: `recipients.ts`, `message-problem.ts`, `task-order.ts`, `inbox-tabs.ts`, `accounts.ts`
- Create: `C/mail-html.ts`
- Modify in `R/features/`: `compose/compose-validation.ts`, `compose/use-known-contacts.ts`, `compose/recipients/compose-recipients.ts`, `tasks/thread-priorities.ts`, `shell/SplitTabs.tsx`, `mail/use-accounts-model.ts`, `mail/use-compose-commands.ts`. Also modify `R/state/folders.ts` and `docs/ARCHITECTURE.md`
- Test: `packages/client/test/{message-problem,task-order,inbox-tabs}.test.ts`

**Interfaces:**

- Produces `@relay/client`: every export of the moved rule files, plus:
  - `EMAIL_PATTERN`, now defined in `address-parsing.ts`. `recipients.ts` takes over `RecipientKind`, `ComposeRecipients`, `invalidEntry` and `hasRecipient`. `RECIPIENT_INPUT_IDS` stays in desktop
  - `messageProblem(input: { readonly recipients: ComposeRecipients; readonly body: string }): string | null`: the first three checks of `composeProblem`, with the same order and copy. `composeProblem` calls it before its attachment checks
  - `interface TaskRow { readonly priority: TaskPriority; readonly lastMessageTime: number; readonly key: string }` and `compareTaskRows(left: TaskRow, right: TaskRow): number`. `orderTaskItems` uses it
  - `type AccountScope = AccountId | 'all'`, `MAIN_TAB_LABEL = 'Dôležité'` and `splitsInScope(splits: readonly SplitEntry[], scope: AccountScope): SplitEntry[]`
  - `primaryAccountOf(accounts: readonly MailAccount[]): MailAccount | null`
  - `DEFAULT_UNDO_SEND_MS = 5_000`, now defined in `send-queue.ts`
- Produces `@relay/client/mail-html`: every export of the moved HTML files, plus `MAIL_FRAME_SANDBOX = 'allow-same-origin allow-popups allow-popups-to-escape-sandbox'`. Desktop `HtmlMailFrame` uses that constant.

- [ ] **Step 1: Write the failing tests:**
  - `messageProblem` returns `Oprav neplatnú adresu zle` for a recipient parsed from `zle`, `Doplň, komu správu posielaš` for no recipient, `Správa je prázdna` for a body of spaces, and `null` for `a@b.sk` with a body. There is no subject input
  - `compareTaskRows` sorts by priority (`urgent` first), then newer mail, then `key` descending
  - `splitsInScope` for account A keeps the splits of A and those with `accountId: null`, sorted by `order`. With `all` it keeps every split
- [ ] **Step 2: Run** `pnpm --filter @relay/client test`. Expected: FAIL because the exports are missing.
- [ ] **Step 3: Move and extract the rules,** then rewrite imports.
- [ ] **Step 4: Update `docs/ARCHITECTURE.md`:** monorepo layout, dependency diagram, the four `@relay/client` entries and what stays in desktop (`LocalMailClient`, `RemoteMailClient`, `Platform`, `SessionController`).
- [ ] **Step 5: Verify the full repository** with the four commands from Global Constraints. Expected: PASS, with the desktop test counts unchanged. `grep -rnE "session/|platform/|state/|apps/desktop" packages/client/src --include='*.ts' --include='*.tsx'` prints no imports.
- [ ] **Step 6: Commit** `refactor(client): share mail rules and safe HTML rendering`, then open PR 1.

---

## PR 2: `feat/mobile-inbox`

Paths below are relative to `apps/mobile/src` (`M/`) and `apps/mobile/test` (`T/`).

### Task 4: iPhone app shell

**Files:**

- Create: `apps/mobile/{package.json,tsconfig.json,eslint.config.js,vitest.config.ts,vite.config.ts,mobile-csp.ts,capacitor.config.ts,index.html}`
- Create: `M/main.tsx`, `M/App.tsx`, `M/composition/{create-app-dependencies.ts,dependencies-context.tsx}`, `M/platform/{MobilePlatform,CapacitorMobilePlatform}.ts`, `M/state/{mobile-ui-store,toast-store}.ts`, `M/shell/{MobileShell,TabBar,DemoBadge,ToastHost,Sheet}.tsx`, `M/styles/index.css`
- Create with Capacitor: `apps/mobile/ios/`
- Modify: `.prettierignore` (add `apps/mobile/ios`), `docs/ARCHITECTURE.md`, `pnpm-lock.yaml`
- Test: `T/support/{render-mobile.tsx,testing-library-setup.ts}`, `T/shell.test.tsx`, `T/csp.test.ts`

**Interfaces:**

- Consumes: `ClientProvider` and `useRealtimeSync` from `@relay/client/react`, `createDemoMailClient` from `@relay/client/demo`.
- Produces:
  - `interface MobilePlatform { openExternal(url: string): void; onBackground(listener: () => void): () => void }`. `openExternal` accepts only `http:`, `https:` and `mailto:` and calls `window.open(url, '_blank', 'noopener')`. `onBackground` uses the `pause` event of `@capacitor/app`
  - `interface AppDependencies { readonly client: MailClient; readonly platform: MobilePlatform; readonly now: () => Date; readonly undoSendMs: number }`, `createAppDependencies(): AppDependencies` and `App({ dependencies }: { readonly dependencies: AppDependencies })`. `useDependencies()` is exported from `M/composition/dependencies-context.tsx`
  - `type MobileTab = 'mail' | 'tasks' | 'search'`, `type MailView = 'inbox' | 'reminders' | 'done' | 'archive' | 'sent'`
  - `useMobileUi` (Zustand) with `{ tab: MobileTab; scope: AccountScope; view: MailView; splitId: SplitId | null; opened: { threadId: ThreadId; origin: MobileTab } | null }`, the actions `selectTab`, `selectScope`, `selectView`, `selectSplit`, `openThread(threadId, origin)` and `closeThread()`, and `resetMobileUi()` for tests. `selectScope` and `selectView` reset `splitId` to `null`
  - `showToast(message: string, options?: { readonly action?: { readonly label: string; readonly run: () => void }; readonly durationMs?: number }): void`. Default 5000 ms. A new toast replaces the old one, and each action runs at most once
  - `Sheet({ title, onClose, children })`: a modal dialog with focus kept inside it, closed by the backdrop or a Zavrieť button
  - `renderMobile(overrides?: Partial<AppDependencies>)`: returns the Testing Library result plus `client`, `platform` and `queryClient`. The platform is an in-memory implementation with `opened: string[]` and `goToBackground()`

- [ ] **Step 1: Write the failing tests:**
  - `shows three tabs and the demo label`: tabs are named exactly `Pošta`, `Úlohy`, `Hľadať`; `Ukážkové dáta` is visible on each tab; `Kalendár` is absent
  - `runs a toast action once`: clicking its button twice calls `run` once
  - `allows only bundled code and no connections`: `MOBILE_CSP` contains `script-src 'self'`, `connect-src 'none'`, `img-src 'self' data: https: http:` and `frame-src 'self' blob:`
- [ ] **Step 2: Run** `pnpm install && pnpm --filter @relay/mobile test`. Expected: FAIL because the app modules are missing.
- [ ] **Step 3: Implement the shell.** Use `@relay/ui/styles.css` with `data-theme="dark"` and `viewport-fit=cover`. Set the query defaults from desktop `App.tsx` (`staleTime: 15_000`, `retry: 1`, `refetchOnWindowFocus: false`) and add `networkMode: 'always'` for queries and mutations so the demo works offline. All three tabs stay mounted. Inactive tabs are hidden and `inert`, so their scroll position is kept.
- [ ] **Step 4: Add iOS.** In `capacitor.config.ts` set `appId: 'app.relay.mobile.dev'`, `appName: 'Relay'`, `webDir: 'dist'`, `ios.contentInset: 'never'`, `ios.backgroundColor: '#0b0d12'` and `plugins.Keyboard.resize: 'native'`. Run `vite build`, then `cap add ios --packagemanager SPM`. Set the target to iPhone only and portrait only, and use `apps/desktop/resources/icon.png` as the source for the app icon, on an opaque background. Commit no signing team, `DerivedData`, `xcuserdata`, copied web files or absolute paths. ESLint ignores `ios/**`.
- [ ] **Step 5: Verify in the simulator:**

```bash
pnpm --filter @relay/mobile exec vite build
pnpm --filter @relay/mobile exec cap sync ios
xcodebuild -project apps/mobile/ios/App/App.xcodeproj -scheme App \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  -derivedDataPath apps/mobile/ios/DerivedData CODE_SIGNING_ALLOWED=NO build
```

Expected: `BUILD SUCCEEDED`. Install and launch the app with `xcrun simctl`, then take a screenshot. The three tabs respect the safe areas, the Inter font is used, and the console shows no CSP error. If Capacitor 8.6.2 does not build with Xcode 27.2, stop and report the error. Do not switch to Capacitor 9 without the owner's approval.

- [ ] **Step 6: Document** the mobile app, its composition root and the simulator commands in `docs/ARCHITECTURE.md`. Run lint, typecheck and test for `@relay/mobile`. Expected: PASS. The CI lint, typecheck and `test-packages` jobs already include every new workspace, so CI needs no change. Confirm this with `pnpm turbo run test --dry-run --filter='!@relay/desktop' --filter='!@relay/server' --filter='!@relay/mail-core'`.
- [ ] **Step 7: Commit** `feat(mobile): add the iPhone app shell`.

### Task 5: Mail lists

**Files:**

- Create: `M/mail/{MailScreen,MailHeader,InboxTabs,ThreadRows,ThreadRow,ListStatus}.tsx`, `M/mail/{AccountSheet,FolderSheet}.tsx`, `M/mail/{mail-list-params,use-account-scope}.ts`, `M/styles/mail.css`
- Test: `T/mail-list.test.tsx`

**Interfaces:**

- Consumes: `useThreadList`, `useThreadListPaging`, `useSplits`, `useAccounts` from `@relay/client/react`; `splitsInScope`, `MAIN_TAB_LABEL`, `listTimeLabel`, `jiraActorOf`, `accountHue`, `primaryAccountOf` from `@relay/client`; `AccountSquare` from `@relay/ui`.
- Produces:
  - `mailListParams(input: { readonly view: MailView; readonly scope: AccountScope; readonly splitId: SplitId | null }): ThreadListParams`. It sends `splitId` only for `inbox`, and no `accountId` for `all`
  - `useAccountScope(): { readonly accounts: readonly MailAccount[]; readonly current: MailAccount | null; readonly primary: MailAccount | null; readonly unified: boolean }`
  - `ThreadRows({ params, emptyText, renderRow }: { readonly params: ThreadListParams; readonly emptyText: string; readonly renderRow: (thread: ThreadSummary) => ReactNode })`, including loading, empty, error and paging states
  - `ThreadRow({ thread, onOpen }: { readonly thread: ThreadSummary; readonly onOpen: () => void })`

- [ ] **Step 1: Write the failing tests:**
  - `shows the same inbox threads as the demo client`: the row subjects match the order returned by `client.listThreads({ view: 'inbox' })`
  - `never shows AI one-liners`: no `aiOneLiner` from the demo inbox is on screen, and each row shows its `snippet`
  - `matches the desktop split tabs`: Dôležité comes first, then the splits from `splitsInScope`. A split without threads is hidden unless it is selected. Moje úlohy is not among them
  - `filters by account`: after picking an account, every row belongs to it, and the selected account also applies on the other tabs
  - `falls back to Dôležité when the account changes` (Review Focus)
  - `switches folders`: the sheet lists Doručená pošta, Pripomenuté, Hotovo, Archív and Odoslané, and each shows the threads the demo client returns for that view
  - `loads another page from the cursor`: a client wrapping the demo client with a page size of 5 makes the next rows appear when the list end is reached
  - `retries a failed list`: a client whose first `listThreads` call rejects shows Skúsiť znova, and tapping it loads the rows
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the components are missing.
- [ ] **Step 3: Implement the lists.** A row shows the sender (`jiraActorOf` first), time, Jira key and subject, snippet and unread state. It shows the account square only when `unified` is true. Detect the list end with `IntersectionObserver`, and also offer a "Načítať ďalšie" button. Tests and VoiceOver use that button.
- [ ] **Step 4: Run** lint, typecheck and test for `@relay/mobile`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): add mail lists, accounts and folders`.

### Task 6: Thread actions, undo and swipes

**Files:**

- Create: `M/mail/actions/{undo-action,use-mail-actions}.ts`, `M/mail/swipe/{swipe-gesture,use-row-swipe}.ts`, `M/mail/{SwipeRow,ReminderSheet}.tsx`
- Modify: `M/mail/MailScreen.tsx`, `M/styles/mail.css`
- Test: `T/undo-action.test.ts`, `T/swipe-gesture.test.ts`, `T/mail-actions.test.tsx`

**Interfaces:**

- Consumes: `useThreadAction` from `@relay/client/react`; `remindPresets` from `@relay/client`; `showToast` and `useDependencies` from Task 4.
- Produces:
  - `type MailActionType = 'done' | 'remind' | 'undone' | 'cancelReminder'`
  - `undoActionOf(before: ThreadSummary, type: MailActionType, now: Date): ThreadAction | null`
  - `useMailActions(): { readonly done: (thread: ThreadSummary) => void; readonly remind: (thread: ThreadSummary, at: Date) => void; readonly returnToInbox: (thread: ThreadSummary) => void; readonly restoreUnread: (before: ThreadSummary) => Promise<void> }`
  - `type SwipeState = { readonly phase: 'idle' | 'pending' | 'swiping' | 'scrolling'; readonly dx: number }` and `swipeResult(dx: number, width: number): 'done' | 'remind' | null`
  - `SwipeRow({ thread, onOpen, onDone, onRemind })`
  - `ReminderSheet({ thread, onPick, onClose }: { readonly thread: ThreadSummary; readonly onPick: (at: Date) => void; readonly onClose: () => void })`

Gesture decisions: ignore touches that start within 24 px of the left edge, which is reserved for going back. Lock to horizontal when `abs(dx) > 10` and `abs(dx) > 1.5 * abs(dy)`. Lock to scrolling when `abs(dy) > 10` before that. The commit distance is `max(96, 0.3 * width)`. `pointercancel` returns the row without an action. Rows use `touch-action: pan-y`, and a horizontal swipe never triggers a tap.

- [ ] **Step 1: Write the failing unit tests:**
  - `undoActionOf`: `done` from inbox -> `undone`; `remind` from inbox -> `cancelReminder`; `cancelReminder` with a future `remindAt` -> `remind` at that time, and with a past one -> `null`; `undone` with `markedDone: true` -> `done`, otherwise -> `archive`
  - `swipeResult`: with width 390, 117 -> `done`, 116 -> `null`, -117 -> `remind`. With width 300, 96 -> `done`
- [ ] **Step 2: Write the failing screen tests:**
  - `swipes right to Hotovo and restores an unread thread`: the thread moves to Hotovo. After Späť it has `state === 'inbox'` and `unread === true`
  - `swipes left to pick a reminder`: the labels match `remindPresets(now)`. Closing the sheet changes nothing, and picking one sets `remindAt`
  - `does nothing on a short swipe, vertical scroll, edge swipe or pointercancel`
  - `keeps the undo when only markUnread fails`: the thread stays in the inbox and an error toast appears
  - `undoes once and only after the action finishes` (Review Focus): hold the first client call open, tap Späť twice and release it. The recorded client actions are exactly `done`, `undone`, `markUnread`
  - `has no swipes outside Doručená pošta`
  - `offers the swipe actions to VoiceOver`: each inbox row has the buttons `Hotovo: <predmet>` and `Pripomenúť: <predmet>`, visually hidden until focused
- [ ] **Step 3: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the modules are missing.
- [ ] **Step 4: Implement the actions.** `done`, `remind` and `returnToInbox` show the toasts `Hotovo`, `Pripomenie sa <describeWhen(at, now).phrase>` and `Vrátené do Doručenej pošty`. Each has the action `Späť` unless `undoActionOf` returns `null`. Undo waits for the original mutation, then applies the undo action, and calls `restoreUnread` only if `before.unread`. If the original action fails, its undo does nothing. If the undo action fails, show the error and do not call `restoreUnread`.
- [ ] **Step 5: Run** lint, typecheck and test for `@relay/mobile`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(mobile): add mail actions with undo and swipes`.

### Task 7: Thread screen and safe mail content

**Files:**

- Create: `M/thread/{ThreadScreen,MessageCard,MessageContent,HtmlMail,PlainTextMail,ThreadActions,EdgeBack}.tsx`, `M/thread/{thread-actions,use-mark-read}.ts`, `M/styles/thread.css`
- Modify: `M/shell/MobileShell.tsx`
- Test: `T/thread-actions.test.ts`, `T/thread.test.tsx`, `T/html-mail.test.tsx`

**Interfaces:**

- Consumes: `useThreadDetail`, `useMessageBody` and `useThreadAction` from `@relay/client/react`; `buildMailDocument`, `hasRemoteImages`, `useFrameHeight` and `MAIL_FRAME_SANDBOX` from `@relay/client/mail-html`; `useMailActions` and `ReminderSheet` from Task 6.
- Produces:
  - `type ThreadActionId = 'done' | 'remind' | 'return' | 'reply'`
  - `threadActions(detail: ThreadDetail, ownEmails: ReadonlySet<string>): readonly ThreadActionId[]`
  - `ThreadScreen({ threadId, origin })`
  - `ThreadActions({ actions, onAction }: { readonly actions: readonly ThreadActionId[]; readonly onAction: (action: ThreadActionId) => void })`. In this PR `reply` is filtered out of the bar so it never shows a dead button, and own-only threads have no bar. Task 8 enables it

- [ ] **Step 1: Write the failing unit tests** for `threadActions`: inbox -> `['done', 'remind', 'reply']`; reminder -> `['return', 'reply']`; done, with or without `markedDone` -> `['return', 'reply']`; all messages from own addresses -> `['reply']` in every state. Addresses are compared case-insensitively.
- [ ] **Step 2: Write the failing screen tests:**
  - `opens the last message and expands older ones`
  - `marks an unread thread read once`: opening an unread thread sends one `markRead`, and opening a read one sends none
  - `never shows AI content`: opening the demo thread `z-release` shows neither its `aiSummary` nor its checklist. Opening the first inbox thread whose detail has `replySuggestions` shows none of them. Assert first that this data exists. Neither screen has a button with `Zhrnúť` in its name
  - `returns to the same list after an action`: the tab, folder and split stay selected, and Späť is offered. Use `done`, `remind` and `return`
  - `keeps the list mounted and goes back from the button and the left edge`: the list element is the same DOM node after going back. A drag that starts within 24 px of the edge and moves at least 96 px closes the thread without changing any row
  - `recovers when the thread cannot be loaded` (Review Focus)
- [ ] **Step 3: Write the failing HTML mail tests** using the demo newsletter `Č. 212: CSS anchor positioning v praxi`:
  - Before consent, the `srcdoc` CSP has no `https:` in `img-src` and the banner URL is not an image source. After Zobraziť obrázky it is
  - A mail with `<script>` has no script element in `srcdoc`, and its CSP contains `script-src 'none'`
  - The iframe `sandbox` equals `MAIL_FRAME_SANDBOX` and contains neither `allow-scripts` nor `allow-top-navigation`. `srcdoc` contains `<base target="_blank">`, and `referrerPolicy` is `no-referrer`
  - In plain text, tapping an `https:` link calls `platform.openExternal` with that URL. `javascript:` is shown as text, not as a link
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the modules are missing.
- [ ] **Step 5: Implement the screen** as a layer over the mounted list, which is `inert` while a thread is open. The HTML frame starts at least 24 px from the left screen edge so it never covers `EdgeBack`, and `useFrameHeight` fits wide mail to the screen. A message stored without its body loads through `useMessageBody` and shows its snippet until then, with Skúsiť znova on error.
- [ ] **Step 6: Run** lint, typecheck and test for `@relay/mobile`. Expected: PASS.
- [ ] **Step 7: Verify in the simulator** on the smallest and largest available iPhone, using the Task 4 commands. Check swiping against scrolling, edge back, wide HTML mail, image consent, VoiceOver names, reduced motion and safe areas. Tap the link in the newsletter: it must open in Safari, and Relay must still show the mail after returning. Do not handle links with a listener inside the frame, because WebKit does not run listeners in a sandboxed frame without `allow-scripts`. If the system does not open the link, add a `WKUIDelegate` `createWebViewWith` handler in a `CAPBridgeViewController` subclass. It opens only `http`, `https` and `mailto` with `UIApplication.shared.open` and returns `nil`. Never add `allow-scripts`.
- [ ] **Step 8: Run the four full-repository commands.** Expected: PASS. Commit `feat(mobile): add the thread screen with safe mail content`, then open PR 2 with simulator screenshots.

---

## PR 3: `feat/mobile-compose-tasks-search`

### Task 8: Reply and new mail

**Files:**

- Create: `M/compose/{ComposerScreen,RecipientField,SenderField,DiscardDialog}.tsx`, `M/compose/{composer-session,use-send-mail}.ts`, `M/styles/compose.css`
- Modify: `M/state/mobile-ui-store.ts`, `M/thread/{ThreadScreen,ThreadActions}.tsx`, `M/mail/MailScreen.tsx`, `M/shell/MobileShell.tsx`, `M/App.tsx`
- Test: `T/compose.test.tsx`, `T/send.test.tsx`

**Interfaces:**

- Consumes: `buildReplyDraft`, `parseRecipients`, `mergeEntries`, `validAddresses`, `messageProblem` and `sendQueue` from `@relay/client`; `useAccountScope` from Task 5.
- Produces:
  - `interface ComposerSession { readonly content: DraftContent; readonly recipientText: string; readonly initial: { readonly content: DraftContent; readonly recipientText: string } }`. `recipientText` holds text not yet turned into an address
  - `newMailSession(account: MailAccount): ComposerSession` and `replySession(detail: ThreadDetail, accounts: readonly MailAccount[]): ComposerSession`. A reply uses the account of the thread
  - `isChanged(session: ComposerSession): boolean`
  - `useMobileUi` gains `composer: ComposerSession | null`, `openComposer(session)` and `closeComposer()`
  - `useSendMail(): (session: ComposerSession) => void`

- [ ] **Step 1: Write the failing composer tests:**
  - `prefills a reply`: account, recipients and subject equal `buildReplyDraft(detail, '', account, accounts)`
  - `starts new mail from the selected account, or the primary one for all accounts`: the sender can be changed. There are no Cc, Bcc, attachment or AI controls
  - `accepts several recipients`: `a@b.sk, Jana <jana@b.sk>` becomes two addresses. Text still in the field is included when sending
  - `explains a problem next to its field`: it shows the exact `messageProblem` copy and sends nothing. An empty subject is allowed
  - `asks before discarding changed text`: the choices are Pokračovať v písaní and Zahodiť. An unchanged editor closes immediately, and no draft is saved
- [ ] **Step 2: Write the failing send tests** with `undoSendMs: 5_000` and fake timers:
  - `sends once on a double tap` (Review Focus): `client.send` runs once
  - `says that nothing was really sent`: the toast is exactly `Ukážka: mail sa nikam neodoslal` with Späť. After 5000 ms the mail is in Odoslané
  - `restores the text on undo`: the sender, recipients, subject and body return to the editor, and nothing is sent
  - `archives a reply after the undo time`: the thread is in Archív and Odoslané but not in Hotovo. A reply to a reminder clears `remindAt`. New mail archives nothing
  - `does not lose text when sending fails` (Review Focus): the toast `Odoslanie zlyhalo: <chyba>` has the action Otvoriť, which restores the whole editor. The thread is not archived
  - `sends pending mail when the app goes to the background`: after `platform.goToBackground()`, `client.send` has run once without advancing the timers
  - `offers Odpovedať only when it works`: the thread screen now shows the reply button, including on own-only threads
- [ ] **Step 3: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the composer is missing.
- [ ] **Step 4: Implement the composer and sending.** Send with `client.send({ source: 'inline', draft })`, then `archive` the thread if `inReplyToThreadId` is set, and refresh the thread and task lists. As on desktop, ignore an archive error. Sending closes the editor and the thread, so the user returns to the screen they came from. Undoing a reply reopens its thread with the same origin, then the editor. `App` connects `platform.onBackground` to `sendQueue.flushAll()`. The send button stays above the keyboard.
- [ ] **Step 5: Run** lint, typecheck and test for `@relay/mobile`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(mobile): add replies and new mail`.

### Task 9: Tasks

**Files:**

- Create: `M/tasks/{TasksScreen,TaskRow}.tsx`, `M/tasks/use-complete-thread.ts`, `M/styles/tasks.css`
- Modify: `M/shell/MobileShell.tsx`, `M/thread/ThreadScreen.tsx`
- Test: `T/tasks.test.tsx`

**Interfaces:**

- Consumes: `completeThread`, `revertChange`, `listOpenThreadTasks`, `compareTaskRows` and `groupByPriorityOf` from `@relay/client`; `restoreUnread` from Task 6; `useThreadList` and `useThreadListPaging`.
- Produces: `useCompleteThread(): (thread: ThreadSummary) => void`. Both the checkbox and Hotovo in a thread with `origin === 'tasks'` use it. Remind and reply do not change.

- [ ] **Step 1: Write the failing tests:**
  - `shows one row per thread in desktop order`: the thread ids equal those from `client.listThreads({ view: 'tasks' })` sorted with `compareTaskRows`. Groups use `PRIORITY_GROUP_LABEL`, and empty groups are absent
  - `shows mail subjects, not AI or task titles`: no `aiWhat` or `title` that differs from its mail subject is on screen. The demo thread `fl-dph`, whose task was created by AI, is still listed. There is no add or priority control
  - `completes every open task and undoes everything`: the demo data has no thread with two open tasks. Build the state with `buildDemoState`, add a second open task to the thread of an unread row in Úlohy, and pass it to `createDemoMailClient({ state })`. Both tasks become `done` and the thread moves to Hotovo. Späť restores both task states, the inbox state and the unread state
  - `rolls back when one task update fails`: use the same state and a client whose second `updateTask` call rejects. The thread stays in Úlohy, no task is left `done`, and an error toast appears
  - `uses the same completion from a thread opened in Úlohy`, and opening the same thread from Pošta uses plain `done`, which leaves its tasks open
  - `follows the selected account`
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the tasks screen is missing.
- [ ] **Step 3: Implement the screen and hook.** Pass `completeThread` and `revertChange` a `CompletionGateway` built as in desktop `use-complete-task.ts`. Refresh the thread and task lists after completion and undo. Call `restoreUnread` only if the undo moved the thread back and it was unread before. If undo fails partway, show the error with Späť again for the remaining change.
- [ ] **Step 4: Run** lint, typecheck and test for `@relay/mobile`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): add the task list`.

### Task 10: Search and final check

**Files:**

- Create: `M/search/{SearchScreen,SearchField}.tsx`, `M/search/use-search-text.ts`, `M/styles/search.css`
- Modify: `M/shell/MobileShell.tsx`, `docs/ARCHITECTURE.md`
- Test: `T/search.test.tsx`, `T/offline.test.tsx`, `T/accessibility.test.tsx`

**Interfaces:**

- Consumes: `ThreadRows` and `ThreadRow` from Task 5, with `{ view: 'inbox', everywhere: true, q, accountId }`. `accountId` is left out for all accounts.
- Produces: `useSearchText(): { readonly text: string; readonly query: string | null; readonly setText: (text: string) => void }`. `query` is the trimmed text 200 ms after the last change, or `null` if it is empty.

- [ ] **Step 1: Write the failing tests:**
  - `searches every folder in the selected account`: results match the demo client and include a thread from Archív. After the account changes, only its threads remain
  - `starts empty and explains no results`: empty text makes no search request. No match shows `Nič sme nenašli`. Rows cannot be swiped, and there are no filters, recent searches or server search
  - `opens a result with actions for its state`: a thread from Hotovo offers Vrátiť do Doručenej pošty. Going back keeps the search text and results
  - `uses no network`: replace the global `fetch`, `XMLHttpRequest` and `WebSocket` with recorders, then visit all three tabs, open a mail, complete an action and send a reply. Nothing is recorded
  - `names every control`: on all tabs, a thread, the editor and all sheets, every button, link and field has an accessible name
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile test`. Expected: FAIL because the search screen is missing.
- [ ] **Step 3: Implement search** and fix any accessibility gap the test finds. Add the final mobile screens and rules to `docs/ARCHITECTURE.md`.
- [ ] **Step 4: Run the four full-repository commands.** Expected: PASS.
- [ ] **Step 5: Verify in the simulator** on the smallest and largest available iPhone, using the Task 4 commands. Repeat the Task 7 checks and add the keyboard (the active field and Odoslať stay visible), undo while going to the background, restarting the app (the original demo returns), airplane mode and VoiceOver for every flow. Attach screenshots of all screens and sheets to the PR, and list separately anything that could not be checked.
- [ ] **Step 6: Commit** `feat(mobile): add search and finish accessibility`, then open PR 3 with steps for installing the app on the owner's iPhone with their own Apple account. Only the owner can confirm that installation.

## Later work

Server access, the real mail client on mobile, notifications and on-demand AI summaries stay in the TODO section of the spec. Each needs its own design. This plan implements none of them.
