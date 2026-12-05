# Mobile React Native, PR 3b: actions, undo, reply and new mail - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the iOS app act on mail: swipe a Doručená pošta row right to Hotovo and left to a reminder, undo every action with Späť (including the unread state), act from the thread through a state-based action bar, and write, reply to and really send mail over SMTP with the desktop undo window, archiving after a reply, sending pending mail when the app leaves the foreground, and never silently losing or doubling a send that iOS interrupted.

**Architecture:** The action, undo, toast and composer rules that `apps/mobile` (Capacitor) owns today move into `@relay/client`, so both mobile apps share them and `apps/mobile` only changes imports and injects its toast store. The native app adds react-native-gesture-handler and Reanimated for row swipes on the UI thread, a toast host at the root of the navigator, a thread action bar, and a composer modal. Sending goes through the normal `MailClient.send` into the core, whose SMTP traffic uses the PR 3a socket path (base64 writes, write window). The undo window is the shared `DeferredQueue`; on background the app flushes it inside an iOS background task (one native glue call pair) before it suspends the core. Every send is journaled in a platform document with a Message-ID chosen before sending; a journal entry left by an interrupted send is resolved on the next launch through a new engine use case that looks the Message-ID up in the account's Sent folder, and a resend reuses the same Message-ID.

**Tech Stack:** Everything from PR 2a, 2b and 3a, plus react-native-gesture-handler 3.3.0 and react-native-reanimated 4.7.2 (peer `react-native-worklets` 0.13.x, React Native 0.86 to 0.88; both versions are from the PR 2a dependency list). zustand 5.0.16 becomes a peer dependency of `@relay/client`. Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library + `react-native-gesture-handler/jest-utils` in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Obrazovky": real sending, "Synchronizácia a práca na pozadí": pending send on background, `beginBackgroundTask`, uncertain send checked by Message-ID in Sent, "Overenie": Hotovo, pripomienka, Späť, odpoveď s archivovaním, nový mail) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Pošta" gestures and Späť, "Vlákno" action bar by state, "Odpoveď a nový mail", "Spoločné pravidlá"). Depends on PR 3a (`docs/superpowers/plans/2026-12-05-mobile-react-native-pr3a-transport-memory.md`) being merged; the PR 2a, 2b and 3a Rulings apply.

## Global Constraints

- Desktop behavior does not change. The new optional `messageIdHeader` on an inline send, the new `local.send.lookup` channel and the new `MailClient.lookupSentMail` method are unused by desktop (`RemoteMailClient` rejects it with `not_implemented`); desktop tests pass with unchanged expectations.
- `apps/mobile` keeps working: its tests pass with unchanged assertions after its modules move into `@relay/client`; only imports change and it injects its own toast store and dependencies. No re-export shims.
- iOS only. Slovak copy with diacritics, informal "ty", no em or en dash; exact strings are listed in the tasks.
- Worker and channel rules from PR 2a/2b/3a. Reanimated and gesture-handler must not enter the worker import graph (`worker-import-graph.test.ts`). The babel config keeps `react-native-worklets/plugin` in Bundle Mode and `babel-preset-expo` with `reanimated: false`; Reanimated 4 uses the worklets plugin.
- Tests: the real demo client for pure screen tests, the real core in process (`runTappedInProcessCore`) with GreenMail and better-sqlite3 for sending and lookups. Stubs only at native boundaries: gesture events through `react-native-gesture-handler/jest-utils`, `Alert.alert` (jest-expo native module), the background task glue, the memory platform. Never mock our services or repositories; never `throw` in tests.
- Touch targets at least 44 x 44 pt; every control has an `accessibilityLabel`; gesture actions are also VoiceOver actions; reduce motion turns swipe and toast animations into instant changes.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. No production builds except the Release check in Task B8.
- Out of scope: tabs, Úlohy, Hľadať, Účty and the accessibility audit (PR 3c); attachments in outgoing mail, cc/bcc, drafts UI, scheduled send, forwarding (spec "Mimo rozsahu").
- Branch `feat/mobile-native-actions-compose` from `main` after PR 3a. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

- No copies of rules: `undo-action`, `action-runs`, `thread-actions`, `toast-list`, the toast store, `swipe-gesture`, `composer-session`, `recipient-text`, `archive-replied`, `refresh-mail`, `deliver-mail` and `use-mail-actions` move from `apps/mobile` into `@relay/client`. App-specific effects (toasts, completion phases, reopening the composer) are injected.
- Swipe thresholds are the shared `swipe-gesture.ts` values (`LOCK_PX = 10`, `EDGE_PX = 24`, commit at `max(96 px, 30 % of the row width)`), driven by a gesture-handler `Pan` gesture.
- The undo-send window is `DEFAULT_UNDO_SEND_MS` (5 s, as desktop). The window lives in the app's `DeferredQueue`; leaving the foreground flushes it inside `beginBackgroundTask` before the core gets `suspend`.
- Interrupted sends: the app journals each send (draft, subject, a Message-ID it generated, start time) in the platform document `pending-sends` before calling `send`, and removes the entry when the send settles. An entry found at launch or on returning to the foreground is checked with `lookupSentMail` (Sent folder, by Message-ID): `sent` drops it with a notice, `not_found` offers the text again with a warning that the mail may already have left, `unknown` waits for the next check. A resend reuses the Message-ID, so receiving clients can collapse a duplicate.
- Send texts: window card `Odosielam mail...` with `Späť` (VoiceOver `Odoslanie mailu, {subject}`), success `Mail odoslaný`, failure `Odoslanie zlyhalo: {describeError(error)}` with `Otvoriť`, interrupted `Mail možno neodišiel` with the subject and `Otvoriť`, resolved `Mail bol odoslaný: {subject}`, composer warning `Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.`

## Review Focus

- A vertical scroll that drifts sideways, a swipe that starts at the left screen edge (the iOS back gesture area) or a swipe released before the threshold: the row returns and nothing happens (Task B3 `never acts on a vertical scroll`, `returns the row on a short swipe`, `ignores a swipe from the left edge`).
- Späť pressed after a newer action on the same thread, or twice: only the newest action is undone, once, and an unread thread comes back unread (Task B2 `undoes once and only the newest action`, Task B3 `swipes right past the threshold to Hotovo and offers Späť`).
- Sending while the account was removed, the server is unreachable or the app goes to the background during the undo window: the text is never lost (failure keeps it under `Neodoslaný mail`), and pending mail is sent before the core suspends (Task B6 `keeps the text when sending fails`, `refuses to send from a removed account`; Task B6 `flushes pending sends under a background task before suspending`).
- iOS ends the app while SMTP is in progress: the next launch says whether the mail is in Odoslané and, if not, warns before a resend that it may already have left; a resend keeps the Message-ID (Task B7 `resolves an interrupted send found in Odoslané`, `warns before resending an interrupted send and keeps its Message-ID`).
- The keyboard covers the text field or the Odoslať button on a small iPhone, or closing a changed composer loses text without asking (Task B5 `asks before discarding changed text`; Task B8 device check on iPhone SE size).

---

## Task B1: Share action, undo, toast and composer rules in @relay/client

**Files:**

- Move (`git mv`) into `packages/client/src/mobile/`: `apps/mobile/src/mail/actions/undo-action.ts`, `src/mail/actions/action-runs.ts`, `src/thread/thread-actions.ts`, `src/state/toast-list.ts`, `src/mail/swipe/swipe-gesture.ts`, `src/compose/composer-session.ts`, `src/compose/recipient-text.ts`
- Move (`git mv`) into `packages/client/src/data/hooks/`: `apps/mobile/src/mail/actions/refresh-mail.ts`, `src/compose/archive-replied.ts`, `src/compose/deliver-mail.ts`, `src/mail/actions/use-mail-actions.ts`
- Create: `packages/client/src/mobile/toast-store.ts`, `packages/client/src/mobile/toast-sink.ts`
- Modify: `packages/client/src/mobile.ts`, `src/react.ts`, `packages/client/package.json` (peer and dev dependency `zustand` 5.0.16), `apps/mobile/src/state/toast-store.ts` (becomes `createToastStore()` usage), `apps/mobile/src/mail/actions/` call sites (a small `use-mobile-mail-actions.ts` passes the app's toast store, `now` and `isCompletionBusy`), `apps/mobile/src/compose/use-send-mail.ts`, `mail-recovery.ts`, every `apps/mobile` import site
- Move tests: `apps/mobile/test/undo-action.test.ts`, `thread-actions.test.ts`, `swipe-gesture.test.ts`, `composer-session.test.ts`, `archive-replied.test.ts` -> `packages/client/test/mobile/` (same assertions); `toast.test.tsx`, `toast-cards.test.tsx` and `toast-later.test.tsx` stay in `apps/mobile` because they render its `ToastHost`, now over the shared store
- Test: `packages/client/test/mobile/toast-store.test.ts`

**Interfaces:**

- Produces:
  - `@relay/client/mobile`: `undoActionOf`, `MailActionType`, `threadActions(detail, ownEmails): readonly ThreadActionId[]`, `ThreadActionId`, `addToast`, `findPlain`, `ToastAction`, `ToastEntry`, `ToastList`, `swipeResult`, `startSwipe`, `moveSwipe`, `endSwipe`, `cancelSwipe`, `EDGE_PX`, `LOCK_PX`, `newMailSession`, `replySession`, `senderIn`, `isReply`, `isChanged`, `problemOf`, `outgoingDraft`, `ComposerSession`, `splitRecipientText`, `hasSeparator` (moved unchanged), plus `startActionRun(client: MailClient, threadId: ThreadId, type: MailActionType, busy: (threadId: ThreadId) => boolean): ActionRun | null` (the completion check is injected instead of imported).
  - `interface ToastOptions { readonly action?: ToastAction; readonly durationMs?: number; readonly key?: string; readonly pinned?: boolean }`; `interface ToastSink { show(message: string, options?: ToastOptions): number; close(id: number): void; closeOf(key: string): void; showLater(message: string): void }`; `createToastStore(): ToastStore` with `ToastStore extends ToastSink { useToasts<T>(select: (list: ToastList) => T): T; runAction(id: number): void; reset(): void }` (zustand `createStore` + `useStore`, the behavior of today's `apps/mobile/src/state/toast-store.ts`: 5 000 ms default, at most three cards with a button, pinned cards stay).
  - `@relay/client/react`: `refreshMail(queryClient, threadId | null)`, `repliedThread`, `archiveReplied`, `RepliedThread`, `deliverMail(client, queryClient, mail: { draft: DraftContent }, replied: RepliedThread | null, onFailed: (error: unknown) => void): Promise<boolean>` (`recoverFailed` is no longer imported; returns `true` when sent), `useMailActions(deps: { toasts: ToastSink; now: () => Date; busy: (threadId: ThreadId) => boolean }): MailActions` with `MailActions { done(thread); remind(thread, at: Date); returnToInbox(thread); restoreUnread(before: ThreadSummary): Promise<void> }` and the existing texts (`Hotovo`, `Pripomenie sa {phrase}`, `Vrátené do Doručenej pošty`, `Späť`, `Čas pripomienky už uplynul, mail zostal v Doručenej pošte`).
- Consumed by: Tasks B2 to B7, `apps/mobile`.

- [ ] **Step 1: Write the failing test** `toast-store.test.ts`: `keeps at most three cards with a button but never closes a pinned one`, `replaces a card with the same key`, `closes a card after its duration` (fake timers), `runs an action once and closes its card`.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- toast-store`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the store factory and the injected dependencies.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`, `pnpm --filter @relay/desktop exec vitest run src/renderer`. Expected: PASS with unchanged assertions.
- [ ] **Step 5: Commit** `refactor(client): share mail actions, undo, toasts and composer rules`

## Task B2: Gesture runtime, toast host and mail actions in the app

**Files:**

- Modify: `apps/mobile-native/package.json` (react-native-gesture-handler 3.3.0, react-native-reanimated 4.7.2), `src/app/App.tsx` (`GestureHandlerRootView` around the providers, `ToastHost` above the navigator), `src/app/app-services.tsx` (`AppServices` gains `now: () => Date` and `undoSendMs: number`; the composition passes `() => new Date()` and `DEFAULT_UNDO_SEND_MS`), `test/support/jest-setup.ts` (gesture-handler jest setup and Reanimated test setup), `test/support/render-app.tsx` (`testServices` with `undoSendMs: 50`)
- Create: `apps/mobile-native/src/ui/toasts.ts` (`appToasts = createToastStore()`), `src/ui/ToastHost.tsx`, `src/ui/ToastCard.tsx`, `src/ui/use-reduced-motion.ts`, `src/features/actions/use-app-mail-actions.ts`
- Test: `apps/mobile-native/src/ui/__tests__/toast-host.test.tsx`, `src/features/actions/__tests__/mail-actions.test.tsx`, `src/core/__tests__/worker-import-graph.test.ts`

**Interfaces:**

- Produces: `useAppMailActions(): MailActions` (= `useMailActions({ toasts: appToasts, now, busy })`, `busy` from the PR 3c completion phases, `() => false` until then); `ToastHost` renders `appToasts` cards at the bottom above the safe area, each with its message and, when present, a 44 pt action button labelled by the action (`Späť`) with `accessibilityHint` = the action's `about`; a new card is announced with `AccessibilityInfo.announceForAccessibility`; `useReducedMotion(): boolean` (Reanimated `useReducedMotion`) makes cards appear and leave without animation.

- [ ] **Step 1: Write the failing tests**
  - `toast-host.test.tsx`: `shows a card with Späť and runs it once`, `announces a new card to VoiceOver` (recording `AccessibilityInfo.announceForAccessibility` spy, the native boundary), `keeps at most three cards with a button`.
  - `mail-actions.test.tsx` (real demo client, a test component calling `useAppMailActions`): `marks done and restores an unread thread on Späť` (the thread leaves `inbox` and returns unread), `undoes once and only the newest action` (done, then remind on the same thread, then the first card's `Späť` does nothing and the second restores the inbox state), `offers no Späť for a reminder whose time has passed` (`now` moved past the reminder before `Späť`).
  - `worker-import-graph.test.ts`: the worker graph contains no `react-native-reanimated` or `react-native-gesture-handler` module.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- toast-host mail-actions worker-import-graph`. Expected: FAIL.
- [ ] **Step 3: Implement** the dependencies, the root view, the host and the hook; `pnpm --filter @relay/mobile-native exec expo install --check` reports no mismatch.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): add the gesture runtime, toasts and undoable mail actions`

## Task B3: Swipe rows and the reminder sheet

**Files:**

- Create: `apps/mobile-native/src/features/inbox/SwipeableThreadRow.tsx`, `src/features/inbox/use-row-swipe.ts`, `src/features/inbox/SwipeBackdrop.tsx`, `src/features/actions/ReminderSheetScreen.tsx`, `src/features/actions/reminder-choices.ts`
- Modify: `apps/mobile-native/src/features/inbox/InboxList.tsx` (swipeable rows only when `view === 'inbox'`), `src/features/inbox/ThreadRow.tsx` (accessibility actions), `src/navigation/routes.ts` (`Reminder: { threadId: ThreadId; from: 'list' | 'thread' }`), `src/navigation/RootNavigator.tsx` (`Reminder` in the form sheet group)
- Test: `apps/mobile-native/src/features/inbox/__tests__/swipe-row.test.tsx`, `src/features/actions/__tests__/reminder-sheet.test.tsx`

**Interfaces:**

- `useRowSwipe(onCommit: (result: 'done' | 'remind') => void): { gesture: PanGesture; style: AnimatedStyle; reset(): void }`: `Gesture.Pan().activeOffsetX([-LOCK_PX, LOCK_PX]).failOffsetY([-LOCK_PX, LOCK_PX]).hitSlop({ left: -EDGE_PX })`, translation in a shared value, on end `swipeResult(translationX, width)`; `done` slides the row out, `remind` keeps it shifted until `reset()`; without a result it springs back (instant with reduce motion). `withTestId('swipe-<threadId>')` for the jest utils.
- `SwipeableThreadRow({ thread, now, account, onOpen })`: `GestureDetector` around `ThreadRow`; right shows a green `Hotovo` backdrop, left an amber `Pripomenúť` one; `done` calls `useAppMailActions().done(thread)`; `remind` navigates to `Reminder { threadId, from: 'list' }` and resets the row when the sheet closes without a choice.
- `ThreadRow` (inbox rows) gets `accessibilityActions = [{ name: 'activate' }, { name: 'done', label: 'Hotovo' }, { name: 'remind', label: 'Pripomenúť' }]` and `onAccessibilityAction`; other folders keep only `activate`.
- `ReminderSheetScreen`: title `Pripomenúť`, the subject (`subjectWithKeyOf`), one 52 pt choice per `remindPresets(openedAt)` showing `describeWhen(date, openedAt).short` and read as `{label}, {phrase}`; a pick calls `remind(thread, date)` and closes; the sheet closes itself when the thread is no longer in the inbox (`InboxReminder` rule).

- [ ] **Step 1: Write the failing tests** (demo client; gestures through `fireGestureHandler(getByGestureTestId('swipe-<id>'), [{ state: State.BEGAN }, { state: State.ACTIVE, translationX }, { state: State.END, translationX }])`)
  - `swipe-row.test.tsx`: `swipes right past the threshold to Hotovo and offers Späť` (`translationX: 150` on an unread thread: the row leaves the inbox, the card `Hotovo` has `Späť`, pressing it brings the row back unread); `returns the row on a short swipe` (`translationX: 40`: no action, no card); `never acts on a vertical scroll` (`translationY: 200`, `translationX: 20`: no action); `ignores a swipe from the left edge` (gesture started at `x: 10`: no action); `swipes left to pick a reminder and returns the row when the sheet closes without a choice`; `has no swipes outside Doručená pošta` (Archív rows have no gesture test id); `offers the swipe actions to VoiceOver` (row `accessibilityActions` contain `Hotovo` and `Pripomenúť`; firing `accessibilityAction` `done` marks it done).
  - `reminder-sheet.test.tsx`: `lists the remind presets with spoken times`, `reminds the thread and shows Pripomenie sa ...`, `closes when the thread leaves the inbox`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- swipe-row reminder-sheet`. Expected: FAIL.
- [ ] **Step 3: Implement** the swipe row, backdrop, sheet and accessibility actions.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): swipe inbox rows to Hotovo or a reminder`

## Task B4: Thread action bar

**Files:**

- Create: `apps/mobile-native/src/features/thread/ThreadActionBar.tsx`, `src/features/thread/use-thread-commands.ts`
- Modify: `apps/mobile-native/src/features/thread/ThreadScreen.tsx`, `src/features/thread/ThreadContent.tsx` (bottom padding for the bar), `src/navigation/routes.ts` (`Thread: { threadId: ThreadId; origin?: 'mail' | 'tasks' | 'search' }`, default `mail`)
- Test: `apps/mobile-native/src/features/thread/__tests__/thread-actions.test.tsx`

**Interfaces:**

- `useThreadCommands(threadId: ThreadId, origin: 'mail' | 'tasks' | 'search'): { done(): void; returnToInbox(): void; remind(): void; reply(): void }`: `done` and `returnToInbox` run the matching `useAppMailActions` call and `navigation.goBack()`; `remind` opens `Reminder { threadId, from: 'thread' }`, and a pick there also leaves the thread; `reply` opens `Compose` with a reply session (Task B5). `origin === 'tasks'` is reserved for PR 3c (`done` completes tasks there).
- `ThreadActionBar({ detail })`: `threadActions(detail, useOwnEmails().emails)`, rendered only when `useOwnEmails().ready`; buttons `Hotovo`, `Pripomenúť`, `Vrátiť do Doručenej pošty`, `Odpovedať` (44 pt, above the bottom safe area); a button is disabled while its action runs, so a double tap acts once.

- [ ] **Step 1: Write the failing tests** `thread-actions.test.tsx` (demo client, `renderApp` and the thread route): `offers done, remind and reply in the inbox`, `offers return and reply for a reminder and for a done thread`, `offers only reply for a thread of own messages`, `marks done, returns to the list and offers Späť`, `acts once on a double tap`, `waits for the accounts before it offers actions`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- thread-actions`. Expected: FAIL.
- [ ] **Step 3: Implement** the bar and the commands.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): act on a thread from its action bar`

## Task B5: Composer for reply and new mail

**Files:**

- Create: `apps/mobile-native/src/features/compose/ComposerScreen.tsx`, `src/features/compose/SenderField.tsx`, `src/features/compose/RecipientField.tsx`, `src/features/compose/RecipientChip.tsx`, `src/features/compose/FieldProblem.tsx`, `src/features/compose/SenderPickerScreen.tsx`, `src/features/compose/composer-sessions.ts`, `src/features/compose/use-composer.ts`, `src/features/inbox/ComposeButton.tsx`
- Modify: `apps/mobile-native/src/navigation/routes.ts` (`Compose: { sessionId: string }` as a modal, `SenderPicker: { sessionId: string }` as a form sheet), `src/navigation/RootNavigator.tsx`, `src/features/inbox/InboxHeader.tsx` (`Nový mail` button), `src/features/thread/use-thread-commands.ts` (`reply`)
- Test: `apps/mobile-native/src/features/compose/__tests__/composer.test.tsx`

**Interfaces:**

- `composer-sessions.ts`: zustand store of open `ComposerSession`s by id: `openNewMail(account: MailAccount): string`, `openReply(detail: ThreadDetail, accounts: readonly MailAccount[]): string`, `reopen(session: ComposerSession, notice: string | null): string`, `update(id, session)`, `close(id)`, `useComposerSession(id)`.
- `useComposer(sessionId)`: `{ session, accounts, sender, problem, notice, changeSender, changeRecipients(entries, text), changeSubject, changeBody, submit(), cancel() }`; `problem = problemOf(session)` shown only after the first `submit`.
- `ComposerScreen`: header `Zrušiť` (left) and `Odoslať` (right), title `Odpoveď` or `Nový mail`; fields `Od` (opens `SenderPicker` with 2+ accounts), `Komu` (entries as chips with `Odstrániť {address}` buttons, text split by `splitRecipientText`), `Predmet`, and the multiline text; the problem text appears under its field with `accessibilityLiveRegion="polite"`; `ScrollView` with `keyboardShouldPersistTaps="handled"` and `automaticallyAdjustKeyboardInsets`, so the keyboard never covers the focused field, and `Odoslať` stays in the header. Closing a changed session (`isChanged`) by `Zrušiť` or the modal swipe asks through `usePreventRemove` and `Alert.alert('Zahodiť rozpísaný mail?', undefined, [{ text: 'Pokračovať v písaní', style: 'cancel' }, { text: 'Zahodiť', style: 'destructive' }])`; an unchanged one closes at once.
- `ComposeButton`: `Nový mail`, 44 pt, opens `openNewMail(selected account, or primaryAccountOf(accounts) in Všetky účty)`.

- [ ] **Step 1: Write the failing tests** `composer.test.tsx` (demo client; `Alert.alert` spied as the native boundary, its button handlers called by the test):
  - `fills the reply like buildReplyDraft` (Komu, `Re: ` subject and Od equal to `buildReplyDraft` of the thread for the same account).
  - `starts new mail from the selected account or the primary one in Všetky účty`.
  - `stops sending without a recipient and explains it at the field` (`Doplň, komu správu posielaš`), `marks an invalid address` (the `messageProblem` text for `nie-je-adresa`), `allows an empty subject`.
  - `asks before discarding changed text` (`Pokračovať v písaní` keeps the text, `Zahodiť` closes), `closes without asking when nothing changed`.
  - `changes the sender among accounts`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- composer`. Expected: FAIL.
- [ ] **Step 3: Implement** the sessions, the screen and the routes.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): write replies and new mail`

## Task B6: Sending with undo, archive after reply and background flush

**Files:**

- Create: `apps/mobile-native/src/features/compose/use-send-mail.ts`, `src/features/compose/unsent-mails.ts` (zustand list of failed sends), `src/features/compose/UnsentMails.tsx`, `src/platform/background-time.ts`
- Modify: `apps/mobile-native/modules/relay-worker-glue/ios/RelayWorkerGlue.mm` (`beginBackgroundTask`, `endBackgroundTask` as synchronous exported methods on the React Native module), `modules/relay-worker-glue/index.ts` (`nativeBackgroundTasks(): BackgroundTime | null`, zod-checked), `src/platform/app-state-power.ts`, `src/session/compose-mobile-client.ts` (wires `sendQueue.flushAll` and the background time into `AppStatePower`), `src/features/compose/ComposerScreen.tsx` (`Odoslať` calls `useSendMail`), `src/features/inbox/InboxScreen.tsx` (`UnsentMails` under the status line)
- Test: `apps/mobile-native/src/features/compose/__tests__/send.greenmail.test.tsx`, `src/platform/__tests__/app-state-power.test.ts`

**Interfaces:**

- `interface BackgroundTime { begin(): number | null; end(id: number): void }` (native: `UIApplication beginBackgroundTaskWithName:expirationHandler:`, the expiration handler ends the task; `null` when iOS refuses).
- `new AppStatePower(target: PowerTarget, options?: { beforeSuspend?: () => Promise<void>; background?: BackgroundTime | null })`: on `background` it begins a background task, awaits `beforeSuspend` (errors logged, never thrown), posts `suspend`, ends the task; a `resume` that arrives while flushing is posted after `suspend`, in order.
- `useSendMail(): (sessionId: string) => void`: ignores a second submit of the same session; refuses when `problemOf` is set; refetches accounts and refuses with `Účet odosielateľa už nie je v aplikácii.` when the sender account is gone; closes the composer and returns to the screen it was opened from; `sendQueue.enqueue(undoSendMs, commit)` with the pinned card `Odosielam mail...` (`Späť` cancels and `reopen`s the session); `commit` = `deliverMail(client, queryClient, mail, replied, onFailed)`, then `Mail odoslaný`; `onFailed` adds the mail to `unsent-mails` and shows `Odoslanie zlyhalo: {describeError(error)}` with `Otvoriť` (10 s, reopens the session). A reply archives the thread after sending (`archiveReplied`), unless a new reminder was set during the window; new mail archives nothing.
- `UnsentMails`: one row per failed send, `Neodoslaný mail`, the subject, `Otvoriť` (44 pt, label `Neodoslaný mail, {subject}, Otvoriť`).

- [ ] **Step 1: Write the failing tests**
  - `send.greenmail.test.tsx` (real core in process with GreenMail and better-sqlite3, two GreenMail users, `undoSendMs: 50`; delivery is checked by logging into the recipient's GreenMail mailbox over IMAP):
    - `sends a reply after the undo window, archives the thread and shows it in Odoslané`: the recipient receives one mail with the reply text and `In-Reply-To` of the thread; the thread is in Archív and Odoslané and not in Doručená pošta; the card `Mail odoslaný` appears.
    - `restores the text on Späť and sends nothing`: after `Späť` the composer shows the text and the recipient mailbox stays empty after 500 ms.
    - `sends new mail without archiving anything`.
    - `keeps the text when sending fails`: the account's SMTP host set to `127.0.0.1` port `1` through `updateAccount`; the failure card shows `Odoslanie zlyhalo: ...`, `UnsentMails` lists the subject, `Otvoriť` reopens the composer with the text.
    - `refuses to send from a removed account` (account removed while the composer is open: the refusal text, the composer stays open with the text).
    - `sends once on a double tap`.
  - `app-state-power.test.ts`: `flushes pending sends under a background task before suspending` (recording `BackgroundTime` and target: order is `begin`, the pending commit, `suspend`, `end`); `suspends without a background task when iOS refuses one`; `posts a resume that arrives during the flush after the suspend`.
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/mobile-native test -- send app-state-power`. Expected: FAIL.
- [ ] **Step 3: Implement** the send hook, the unsent list, the glue methods and the power change.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): send mail with undo and finish it in the background`

## Task B7: Interrupted sends checked by Message-ID

**Files:**

- Modify: `packages/shared/src/api/endpoints/compose.ts` (inline `SendBody` gains `messageIdHeader?: MessageIdHeaderSchema`), `packages/shared/src/ipc/local-channels.ts` (`'local.send.lookup'`)
- Create: `packages/shared/src/domain/sent-lookup.ts`
- Modify: `packages/engine/src/model/outgoing-message.ts` (`OutgoingMessage.messageIdHeader?: string`), `src/services/compose/outgoing-message-builder.ts`, `src/services/compose/send-service.ts`, `src/services/compose/compose-service.ts`, `src/services/compose/create-compose-service.ts`
- Create: `packages/engine/src/services/compose/sent-message-lookup.ts`
- Modify: `packages/mail-core/src/smtp/smtp-mail-sender.ts` (nodemailer `messageId` when set), `packages/local-runtime/src/handlers/compose-handlers.ts`, `packages/client/src/data/MailClient.ts`, `packages/client/src/local/local-mail-client.ts`, the demo client's compose methods, `apps/desktop/src/renderer/src/data/remote/RemoteMailClient.ts` (`not_implemented`), the client test fakes
- Modify: `packages/mobile-core/src/protocol/platform-call.ts` (`DocumentNameSchema` gains `'pending-sends'`), `apps/mobile-native/src/platform/file-json-documents.ts`
- Create: `apps/mobile-native/src/features/compose/pending-send-journal.ts`, `src/features/compose/message-id-header.ts`, `src/features/compose/use-interrupted-sends.ts`, `src/features/compose/InterruptedSends.tsx`
- Modify: `apps/mobile-native/src/features/compose/use-send-mail.ts`, `src/features/compose/ComposerScreen.tsx` (notice), `src/features/inbox/InboxScreen.tsx`
- Test: `packages/local-runtime/test/ipc/send-lookup.greenmail.test.ts`, `packages/engine/test/services/sent-message-lookup.test.ts`, `apps/mobile-native/src/features/compose/__tests__/interrupted-send.greenmail.test.tsx`, `src/features/compose/__tests__/message-id-header.test.ts`

**Interfaces:**

- Produces:
  - `MessageIdHeaderSchema = z.string().max(998).regex(/^<[^<>\s@]+@[^<>\s@]+>$/)`; `SentLookupInputSchema = z.object({ accountId: AccountIdSchema, messageIdHeader: MessageIdHeaderSchema })`; `SentLookupSchema = z.object({ status: z.enum(['sent', 'not_found', 'unknown']) })`; `'local.send.lookup': invokeChannel(SentLookupInputSchema, SentLookupSchema)`.
  - `SendService.sendNow(userId, content, lease?, headers = {}, identity?: { readonly messageIdHeader: string })`: the builder copies `identity.messageIdHeader` into `OutgoingMessage.messageIdHeader`, `SmtpMailSender` passes it as nodemailer `messageId`, and `SentOutcome.messageIdHeader` equals it. `ComposeService.send` passes the inline `messageIdHeader`.
  - `class SentMessageLookup { find(userId: UserId, input: SentLookupInput): Promise<SentLookup> }`: the account's mailbox with role `sent` (none -> `unknown`), `provider.status(path)` for UIDVALIDITY, `searchRelated(path, uidValidity, [messageIdHeader])`, then `fetchThreadHeaders` of the hits; `sent` only when a hit's own Message-ID equals the input; `not_found` when none does; any provider error -> `unknown`. Exposed as `ComposeService.lookupSent(userId, input)`.
  - `MailClient.lookupSentMail(input: SentLookupInput): Promise<SentLookup>` (`local.send.lookup`; demo client `{ status: 'not_found' }`).
  - `messageIdHeaderFor(email: string, random: (bytes: Uint8Array) => void): string` = `<{32 hex chars}@{domain of email, lowercase}>` (the app passes the native CSPRNG that the glue installs on the React Native runtime).
  - `PendingSendJournal` over `PlatformServices.documents` (`'pending-sends'`): `add(entry: PendingSend): Promise<void>`, `remove(id: string): Promise<void>`, `list(): Promise<readonly PendingSend[]>`; `PendingSendSchema = z.object({ id: z.string().min(1), draft: DraftContentSchema, subject: z.string(), messageIdHeader: MessageIdHeaderSchema, startedAt: IsoDateTimeSchema, replied: ThreadIdSchema.nullable() })`; an unreadable document counts as empty and is logged.
  - `useSendMail` writes the journal entry right before `client.send` (inline, with the entry's `messageIdHeader`) and removes it when the send settles with a result or a definite error; a send that never settled (app ended, core lost) stays.
  - `useInterruptedSends()`: at launch and on every `resume`, for entries older than 30 s, calls `lookupSentMail`: `sent` -> remove and card `Mail bol odoslaný: {subject}`; `not_found` -> listed by `InterruptedSends` as `Mail možno neodišiel`, subject, `Otvoriť` (reopens the session with the warning notice and the same `messageIdHeader`, then removes the entry when that send starts); `unknown` -> kept for the next check.

- [ ] **Step 1: Write the failing tests**
  - `sent-message-lookup.test.ts` (engine, fake provider): `finds a sent copy by its own Message-ID`, `ignores a hit that only references the Message-ID`, `reports unknown without a Sent mailbox`, `reports unknown when the provider fails`.
  - `send-lookup.greenmail.test.ts` (local-core harness, GreenMail): `sends with the given Message-ID` (the recipient's copy has `Message-ID` equal to the input), `finds the mail in Odoslané by Message-ID` (`sent`), `reports not_found for an unknown Message-ID`, `reports unknown when the server is unreachable`.
  - `message-id-header.test.ts`: `builds a Message-ID from random bytes and the sender domain` (bytes `0x00..0x0f` -> `<000102...0f...@relay.test>` shape), `lowercases the domain`.
  - `interrupted-send.greenmail.test.tsx` (real core in process, memory platform documents, GreenMail): `resolves an interrupted send found in Odoslané` (a journal entry whose Message-ID was appended to the Sent folder with `appendToFolder`: launch shows `Mail bol odoslaný: ...` and the journal is empty); `warns before resending an interrupted send and keeps its Message-ID` (an entry with an unknown Message-ID: `Mail možno neodišiel` is listed, `Otvoriť` shows the warning notice, sending delivers one mail whose `Message-ID` equals the entry's); `keeps an entry while the server is unreachable` (`unknown`: still listed in the journal, no card); `journals a send before calling the core and clears it after` (the document holds the entry while the send is in flight and is empty after `Mail odoslaný`).
- [ ] **Step 2: Run** `pnpm --filter @relay/engine test -- sent-message-lookup`, `pnpm --filter @relay/local-runtime test -- send-lookup`, `pnpm --filter @relay/mobile-native test -- interrupted-send message-id-header`. Expected: FAIL.
- [ ] **Step 3: Implement** the schema, the lookup, the client method, the journal and the screens.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS, desktop expectations unchanged.
- [ ] **Step 5: Commit** `feat: check interrupted sends by Message-ID before sending again`

## Task B8: Simulator verification, E2E and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/swipe-actions.yaml`, `e2e/flows/reply-archive.yaml`, `e2e/flows/new-mail.yaml`, `e2e/flows/send-undo.yaml`, `e2e/flows/background-send.yaml`, `e2e/scripts/count-received.js`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (a second GreenMail user as the recipient, `EMAIL2` in `flowEnv`, the new flows after `fix-password` in `FLOWS`), `e2e/support/e2e-servers.ts` (loopback route `greenmail/received` answering the recipient's message count and the last subject), `apps/mobile-native/e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": gestures and toasts, the thread action bar, the composer, the send window and background flush, the pending send journal and `local.send.lookup`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install`: new native dependencies and glue methods), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all earlier flows and the new ones PASS in both modes:
  - `swipe-actions`: swipe a row right, see `Hotovo`, tap `Späť`, the row is back; swipe left, pick `Zajtra ráno`, the row leaves, it is in `Pripomenuté`.
  - `reply-archive`: open a thread, `Odpovedať`, type, `Odoslať`, wait for `Mail odoslaný`; `count-received.js` sees one new mail for the recipient; the thread is in `Archív` and `Odoslané`.
  - `new-mail`: `Nový mail` to `EMAIL2`, received once.
  - `send-undo`: `Odoslať`, then `Späť`: the composer shows the text, the recipient count is unchanged after 7 s.
  - `background-send`: `Odoslať`, then `pressKey: Home` within the window, wait 10 s, `launchApp`: the recipient received the mail once.
- [ ] **Step 3: Device checks** (record in the PR with screenshots): iPhone SE (3rd generation) and iPhone 17 Pro Max simulators: the keyboard never covers the focused field or `Odoslať`; swipes do not fight vertical scrolling or the back gesture on the thread; VoiceOver offers `Hotovo` and `Pripomenúť` as row actions and reads the toast with `Späť`; Reduce Motion on: swipes and toasts change without animation; Release worker build: sending a mail with a 2 MB text body keeps the longest React Native JS block under 50 ms (PR 3a write path).
- [ ] **Step 4: Run** `coderabbit review --agent --base main` (fallback `codex review -c model="gpt-6.2-sol"`) and a diff read against Review Focus and the rule files; fix valid findings.
- [ ] **Step 5: Commit** `test(mobile-native): cover actions and sending on the simulator` and **open PR** `feat: actions, undo and sending in the React Native app` with the E2E table, device checks and screenshots of the swipe backdrops, toasts, action bar and composer.
