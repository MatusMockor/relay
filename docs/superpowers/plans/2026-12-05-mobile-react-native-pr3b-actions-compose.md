# Mobile React Native, PR 3b: actions, undo, reply and new mail - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the iOS app act on mail: swipe a Doručená pošta row right to Hotovo and left to a reminder, undo every action with Späť (including the unread state), act from the thread through a state-based action bar, and write, reply to and really send mail over SMTP with the desktop undo window, archiving after a reply, finishing pending mail when the app leaves the foreground, and never silently losing or doubling a send that iOS interrupted or whose outcome is unknown.

**Architecture:** The action, undo, toast and composer rules that `apps/mobile` (Capacitor) owns today move into `@relay/client`, so both mobile apps share them and `apps/mobile` only changes imports and injects its stores and navigation effects. The native app adds react-native-gesture-handler 3 (hook API) and Reanimated for row swipes on the UI thread, a toast host at the root of the navigator, a composer modal and a thread action bar. Sending goes through `MailClient.send` into the core, whose SMTP traffic uses the PR 3a socket path. Each send carries a Message-ID chosen by the app and is recorded in a durable send journal (one atomically written file per send) before the composer closes; the journal tracks the send through `pending`, `sending`, `failed` and `uncertain`, so a kill, a lost reply or an ambiguous SMTP ending is resolved on the next launch through a new engine use case that looks the Message-ID up in the account's Sent folder. The undo window is the shared `DeferredQueue`; a background task is held from the first queued send until the queue settles, and leaving the foreground flushes the queue within the remaining background time before the core suspends.

**Tech Stack:** Everything from PR 2a, 2b and 3a, plus react-native-gesture-handler 3.3.0 and react-native-reanimated 4.7.2 (peer `react-native-worklets` 0.13.x, React Native 0.86 to 0.88; both versions are from the PR 2a dependency list). zustand 5.0.16 becomes a peer dependency of `@relay/client`. Tests: Vitest in packages, Jest (jest-expo) + React Native Testing Library + `react-native-gesture-handler` jest utils (`fireGestureHandler`, `getByGestureTestId`) in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Obrazovky": real sending, "Synchronizácia a práca na pozadí": pending send on background, `beginBackgroundTask`, uncertain send checked by Message-ID in Sent, "Overenie": Hotovo, pripomienka, Späť, odpoveď s archivovaním, nový mail) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Pošta" gestures and Späť, "Vlákno" action bar by state, "Odpoveď a nový mail", "Spoločné pravidlá"). Depends on PR 3a (`docs/superpowers/plans/2026-12-05-mobile-react-native-pr3a-transport-memory.md`) being merged; the PR 2a, 2b and 3a Rulings apply.

## Global Constraints

- Desktop behavior does not change. The optional `messageIdHeader` on an inline send, the optional `delivery` field on API errors, the new `local.send.lookup` channel and the new `MailClient.lookupSentMail` method are unused by desktop (`RemoteMailClient` rejects `lookupSentMail` with `not_implemented`); desktop tests pass with unchanged expectations.
- `apps/mobile` keeps working: its tests pass with unchanged assertions after its modules move into `@relay/client`; only imports change and it injects its own toast store, completion check and navigation effects. No re-export shims.
- iOS only. Slovak copy with diacritics, informal "ty", no em or en dash; exact strings are listed in the tasks.
- Worker and channel rules from PR 2a/2b/3a. Reanimated and gesture-handler must not enter the worker import graph (`worker-import-graph.test.ts`). The babel config keeps `react-native-worklets/plugin` in Bundle Mode and `babel-preset-expo` with `reanimated: false`; Reanimated 4 uses the worklets plugin.
- Tests: the real demo client for pure screen tests, the real core in process (`runTappedInProcessCore`) with GreenMail and better-sqlite3 for sending and lookups. Stubs only at native or third-party boundaries: gesture events through the gesture-handler jest utils, `Alert.alert` (jest-expo native module), the background task glue, the memory platform, a temp folder for the journal files, scripted SMTP servers for SMTP endings GreenMail cannot produce. The undo window in tests is controlled through the injected `DeferredQueue` (`flushAll`), never through sleeps. Never mock our services or repositories; never `throw` in tests.
- Touch targets at least 44 x 44 pt; every control has an `accessibilityLabel`; gesture actions are also VoiceOver actions; reduce motion turns swipe and toast animations into instant changes.
- Each task is committed after the per-task spec and quality review of subagent-driven development. The CodeRabbit and gpt-6.2-sol gate in Task B9 runs before the last commit and before the PR; valid findings are fixed first, rejected ones are recorded with a reason in a PR comment.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. No production builds except the Release check in Task B9.
- Out of scope: tabs, Úlohy, Hľadať, Účty and the accessibility audit (PR 3c); attachments in outgoing mail, cc/bcc, drafts UI, scheduled send, forwarding (spec "Mimo rozsahu").
- Branch `feat/mobile-native-actions-compose` from `main` after PR 3a. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

Owner default recorded for step 3: interrupted-send detection stays in this PR.

- No copies of rules: `undo-action`, `action-runs`, `thread-actions`, `toast-list`, the toast store, `swipe-gesture`, `composer-session`, `recipient-text`, `archive-replied`, `refresh-mail`, `deliver-mail`, the data part of `outgoing-mail` and `use-mail-actions` move from `apps/mobile` into `@relay/client`. App-specific effects (toasts, completion phases, closing and reopening the composer and thread) are injected.
- Swipes use the gesture-handler 3 hook API (`usePanGesture` with `GestureDetector`), never the legacy `Gesture.Pan()` builder. The UI-thread callbacks only move a shared value; on `onDeactivate` the worklet hands `translationX`, `translationY` and the row width to the React Native runtime with `scheduleOnRN`, where the shared `swipe-gesture.ts` rules decide (`isMostlyHorizontal`, `LOCK_PX = 10`, `EDGE_PX = 24`, commit at `max(96 px, 30 % of the row width)`) and the action and navigation run.
- The undo-send window is `DEFAULT_UNDO_SEND_MS` (5 s, as desktop). The window lives in the app's `DeferredQueue`. The app begins one iOS background task when the queue gets its first send and ends it exactly once when the queue is empty and settled, when iOS expires it, or on suspend. Leaving the foreground flushes the queue, bounded by the background time left (refused task: 5 s), then the core gets `suspend`; a send that has not settled by then stays in the journal as `sending`.
- Send journal: one file per send in the app's document folder (`pending-sends/<id>.json`, written to a temporary file and renamed), so concurrent sends never rewrite each other and a crash never leaves a half-written entry. Transitions per entry are serialized. States: `pending` (written before the composer closes; the undo window is running), `sending` (written before `client.send` is called), `failed` (a definite rejection; listed under `Neodoslaný mail`), `uncertain` (an ambiguous ending, or a `sending` entry from an earlier process). A successful send or Späť removes the entry. A resend writes its new entry before the old one is removed. An unreadable file is renamed to `<id>.unreadable.json`, never overwritten, and listed as `Neodoslaný mail sa nepodarilo načítať.` with `Zahodiť`.
- Ambiguous SMTP endings: the SMTP sender reports a delivery as uncertain when the connection ends without a server reply after the message data was sent (the final reply was lost), and as rejected when the server answered with a 4xx or 5xx reply or the failure happened before the data phase. The engine raises `DeliveryUncertainError` (code `provider_error`, `delivery: 'uncertain'` on the API error); the app also treats a lost core reply (channel failure, core restart while `client.send` was pending) as uncertain. An uncertain send is never resent automatically; it is checked by Message-ID in Sent: `sent` drops it with a notice, `not_found` offers the text again with the duplicate warning, `unknown` stays visible with `Skúsiť znova` and `Otvoriť`. A resend reuses the Message-ID so receiving clients can collapse a duplicate, but the warning stays, because the same Message-ID does not prevent a second delivery.
- Send texts: window card `Odosielam mail...` with `Späť` (VoiceOver `Odoslanie mailu, {subject}`), success `Mail odoslaný`, rejection `Odoslanie zlyhalo: {describeError(error)}` with `Otvoriť`, uncertain `Mail možno neodišiel` with the subject and `Otvoriť`, unknown `Stav mailu sa nedá overiť` with `Skúsiť znova` and `Otvoriť`, resolved `Mail bol odoslaný: {subject}`, journal write failure `Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.`, composer warning `Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.`
- After a reply is sent the app returns to the list the thread was opened from (the `apps/mobile` and spec behavior); `Späť` and `Otvoriť` reopen that thread and then the composer.

## Review Focus

- A vertical scroll that drifts sideways, a diagonal start, a swipe from the left screen edge (the iOS back gesture area), a cancelled gesture or a swipe released before the threshold: the row returns and nothing happens (Task B3 tests; Task B9 device check on the native recognizer).
- Späť pressed after a newer action on the same thread, or twice: only the newest action is undone, once, and an unread thread comes back unread (Task B2 `undoes once and only the newest action`, Task B3 `swipes right past the threshold to Hotovo and offers Späť`).
- A reply sent while the thread already had a reminder, or a newer reminder set during the undo window: the thread is archived only when the existing archive-replied rules allow it (Task B1 `keeps a thread whose reminder changed during the window`, Task B7 `archives a replied thread unless a newer reminder was set`).
- The app is killed during the undo window, during SMTP, or right after SMTP succeeded but before the core answered; two sends are in flight; the journal write fails: the text is never lost, nothing is sent twice without a warning, and the next launch shows each send as sent, unsent or uncertain (Task B7 `keeps the composer open when the journal cannot be written`, Task B8 tests).
- An SMTP server that accepts the data and drops the connection before its final reply: the send becomes uncertain, not failed, and a resend warns first (Task B6 `reports an uncertain delivery when the final reply is lost`, Task B8 `warns before resending an uncertain send and keeps its Message-ID`).
- iOS expires or refuses the background task while a send waits: the token ends once, the core suspends, and the unfinished send stays in the journal (Task B7 `suspends when the background time expires and keeps the send journaled`).
- The keyboard covers the text field or the Odoslať button on a small iPhone, or closing a changed composer loses text without asking (Task B4 `asks before discarding changed text`; Task B9 device check on iPhone SE size).

---

## Task B1: Share action, undo, toast, composer and delivery rules in @relay/client

**Files:**

- Move (`git mv`) into `packages/client/src/mobile/`: `apps/mobile/src/mail/actions/undo-action.ts`, `src/mail/actions/action-runs.ts`, `src/thread/thread-actions.ts`, `src/state/toast-list.ts`, `src/mail/swipe/swipe-gesture.ts`, `src/compose/composer-session.ts`, `src/compose/recipient-text.ts`
- Move (`git mv`) into `packages/client/src/data/hooks/`: `apps/mobile/src/mail/actions/refresh-mail.ts`, `src/compose/archive-replied.ts`, `src/compose/deliver-mail.ts`, `src/mail/actions/use-mail-actions.ts`
- Create: `packages/client/src/mobile/toast-store.ts`, `src/mobile/toast-sink.ts`, `src/mobile/outgoing-mail.ts` (the data part of `apps/mobile/src/compose/outgoing-mail.ts`), `src/data/hooks/after-delivery.ts`
- Modify: `packages/client/src/mobile.ts`, `src/react.ts`, `packages/client/package.json` (peer and dev dependency `zustand` 5.0.16), `apps/mobile/src/state/toast-store.ts` (becomes `createToastStore()` usage), `apps/mobile/src/compose/outgoing-mail.ts` (keeps only `outgoingMailOf`, `closeMail` and `reopenMail` over its UI store), `apps/mobile/src/mail/actions/` call sites (a small `use-mobile-mail-actions.ts` passes the app's toast store, `now` and `isCompletionBusy`), `apps/mobile/src/compose/use-send-mail.ts`, `mail-recovery.ts`, every `apps/mobile` import site
- Move tests: `apps/mobile/test/undo-action.test.ts`, `thread-actions.test.ts`, `swipe-gesture.test.ts`, `composer-session.test.ts`, `archive-replied.test.ts` -> `packages/client/test/mobile/` (same assertions); `toast.test.tsx`, `toast-cards.test.tsx` and `toast-later.test.tsx` stay in `apps/mobile` because they render its `ToastHost`, now over the shared store
- Test: `packages/client/test/mobile/toast-store.test.ts`, `packages/client/test/mobile/deliver-mail.test.ts`

**Interfaces:**

- Produces:
  - `@relay/client/mobile`: `undoActionOf`, `MailActionType`, `threadActions(detail, ownEmails): readonly ThreadActionId[]`, `ThreadActionId`, `addToast`, `findPlain`, `ToastAction`, `ToastEntry`, `ToastList`, `swipeResult`, `isMostlyHorizontal`, `startSwipe`, `moveSwipe`, `endSwipe`, `cancelSwipe`, `EDGE_PX`, `LOCK_PX`, `newMailSession`, `replySession`, `senderIn`, `isReply`, `isChanged`, `problemOf`, `outgoingDraft`, `ComposerSession`, `splitRecipientText`, `hasSeparator` (moved unchanged), `startActionRun(client: MailClient, threadId: ThreadId, type: MailActionType, busy: (threadId: ThreadId) => boolean): ActionRun | null` (the completion check is injected instead of imported), `interface OutgoingMail { readonly session: ComposerSession; readonly thread: { readonly threadId: ThreadId; readonly origin: string } | null }`, `mailSubjectOf(mail)`.
  - `interface ToastOptions { readonly action?: ToastAction; readonly durationMs?: number; readonly key?: string; readonly pinned?: boolean }`; `interface ToastSink { show(message: string, options?: ToastOptions): number; close(id: number): void; closeOf(key: string): void; showLater(message: string): void }`; `createToastStore(): ToastStore` with `ToastStore extends ToastSink { useToasts<T>(select: (list: ToastList) => T): T; runAction(id: number): void; reset(): void }` (zustand `createStore` + `useStore`, the behavior of today's `apps/mobile/src/state/toast-store.ts`: 5 000 ms default, at most three cards with a button, pinned cards stay).
  - `@relay/client/react`: `refreshMail(queryClient, threadId | null)`, `repliedThread`, `archiveReplied`, `RepliedThread` (moved unchanged, including the reminder race rules); `type DeliveryOutcome = { readonly kind: 'sent'; readonly messageIdHeader: string; readonly threadId: ThreadId | null } | { readonly kind: 'rejected'; readonly error: unknown } | { readonly kind: 'uncertain'; readonly error: unknown }`; `deliverMail(client: MailClient, mail: OutgoingMail, identity: { readonly messageIdHeader: string } | null): Promise<DeliveryOutcome>` (checks the sender account still exists, sends inline with the identity when given, classifies errors: `delivery: 'uncertain'` or a transport failure -> `uncertain`, everything else -> `rejected`; until Task B6 adds the schema field the identity is not sent); `afterDelivery(client, queryClient, outcome, replied: RepliedThread | null): Promise<void>` (archives the replied thread through `archiveReplied` only for `sent`, then `refreshMail`); `useMailActions(deps: { toasts: ToastSink; now: () => Date; busy: (threadId: ThreadId) => boolean }): MailActions` with `MailActions { done(thread); remind(thread, at: Date); returnToInbox(thread); restoreUnread(before: ThreadSummary): Promise<void> }` and the existing texts (`Hotovo`, `Pripomenie sa {phrase}`, `Vrátené do Doručenej pošty`, `Späť`, `Čas pripomienky už uplynul, mail zostal v Doručenej pošte`).
- `apps/mobile` keeps its behavior: its `use-send-mail.ts` maps `rejected` and `uncertain` to its existing `recoverFailed`.
- Consumed by: Tasks B2 to B8, `apps/mobile`.

- [ ] **Step 1: Write the failing tests**
  - `toast-store.test.ts`: `keeps at most three cards with a button but never closes a pinned one`, `replaces a card with the same key`, `closes a card after its duration` (fake timers), `runs an action once and closes its card`.
  - `deliver-mail.test.ts` (demo client): `reports sent with the Message-ID`, `reports rejected when the sender account is gone`, `archives a replied thread after a send`, `keeps a thread whose reminder changed during the window` (a reminder set on the thread after `repliedThread` was taken: `afterDelivery` does not archive), `keeps a thread that already had a reminder only when the rules say so` (the existing `archive-replied` cases run through `afterDelivery`), `archives nothing after a rejected or uncertain outcome`.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- toast-store deliver-mail`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves, the store factory, the delivery contract and the injected dependencies.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`, `pnpm --filter @relay/desktop exec vitest run src/renderer`. Expected: PASS with unchanged assertions.
- [ ] **Step 5: Commit** `refactor(client): share mail actions, undo, toasts, composer and delivery rules`

## Task B2: Gesture runtime, toast host and mail actions in the app

**Files:**

- Modify: `apps/mobile-native/package.json` (react-native-gesture-handler 3.3.0, react-native-reanimated 4.7.2), `src/app/App.tsx` (`GestureHandlerRootView` around the providers, `ToastHost` above the navigator), `src/app/app-services.tsx` (`AppServices` gains `now: () => Date`, `undoSendMs: number` and `sendQueue: DeferredQueue`; the composition passes `() => new Date()`, `DEFAULT_UNDO_SEND_MS` and the shared `sendQueue`), `test/support/jest-setup.ts` (gesture-handler jest setup and Reanimated test setup), `test/support/render-app.tsx` (`testServices` with `undoSendMs: 60_000` and a fresh `DeferredQueue` the test flushes)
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

- Create: `apps/mobile-native/src/features/inbox/SwipeableThreadRow.tsx`, `src/features/inbox/use-row-swipe.ts`, `src/features/inbox/swipe-commit.ts`, `src/features/inbox/SwipeBackdrop.tsx`, `src/features/actions/ReminderSheetScreen.tsx`, `src/features/actions/reminder-choices.ts`
- Modify: `apps/mobile-native/src/features/inbox/InboxList.tsx` (swipeable rows only when `view === 'inbox'`), `src/features/inbox/ThreadRow.tsx` (accessibility actions), `src/navigation/routes.ts` (`Reminder: { threadId: ThreadId; from: 'list' | 'thread' }`), `src/navigation/RootNavigator.tsx` (`Reminder` in the form sheet group)
- Test: `apps/mobile-native/src/features/inbox/__tests__/swipe-row.test.tsx`, `src/features/inbox/__tests__/swipe-commit.test.ts`, `src/features/actions/__tests__/reminder-sheet.test.tsx`

**Interfaces:**

- `swipeCommit(input: { startX: number; translationX: number; translationY: number; width: number }): 'done' | 'remind' | null` (React Native runtime, plain function over the shared rules: `null` when `startX < EDGE_PX`, when the movement is not `isMostlyHorizontal`, or below the commit distance).
- `useRowSwipe(onCommit: (result: 'done' | 'remind') => void, testID: string): { gesture: PanGesture; style: AnimatedStyle; reset(): void }`: `usePanGesture({ activeOffsetX: [-LOCK_PX, LOCK_PX], failOffsetY: [-LOCK_PX, LOCK_PX], hitSlop: { left: -EDGE_PX }, testID, onBegin, onUpdate, onDeactivate, onFinalize })`; `onUpdate` writes `translationX` to a shared value; `onDeactivate` calls `scheduleOnRN(decide, { startX, translationX, translationY, width })`, where `decide` runs `swipeCommit` and then `onCommit` or a spring back; `onFinalize` without a commit (cancel or fail) springs back. `done` slides the row out, `remind` keeps it shifted until `reset()`; reduce motion makes every move instant.
- `SwipeableThreadRow({ thread, now, account, onOpen })`: `GestureDetector` around `ThreadRow`; right shows a green `Hotovo` backdrop, left an amber `Pripomenúť` one; `done` calls `useAppMailActions().done(thread)`; `remind` navigates to `Reminder { threadId, from: 'list' }` and resets the row when the sheet closes without a choice.
- `ThreadRow` (inbox rows) gets `accessibilityActions = [{ name: 'activate' }, { name: 'done', label: 'Hotovo' }, { name: 'remind', label: 'Pripomenúť' }]` and `onAccessibilityAction`; other folders keep only `activate`.
- `ReminderSheetScreen`: title `Pripomenúť`, the subject (`subjectWithKeyOf`), one 52 pt choice per `remindPresets(openedAt)` showing `describeWhen(date, openedAt).short` and read as `{label}, {phrase}`; a pick calls `remind(thread, date)` and closes; the sheet closes itself when the thread is no longer in the inbox (`InboxReminder` rule).

- [ ] **Step 1: Write the failing tests**
  - `swipe-commit.test.ts`: `commits right past the threshold`, `commits left past the threshold`, `ignores a start inside the edge`, `ignores a diagonal movement` (`translationX: 150`, `translationY: 120`), `ignores a short swipe`, `uses 30 % of a wide row`.
  - `swipe-row.test.tsx` (demo client; gestures through `fireGestureHandler(getByGestureTestId('swipe-<id>'), [...])`): `swipes right past the threshold to Hotovo and offers Späť` (on an unread thread: the row leaves the inbox, the card `Hotovo` has `Späť`, pressing it brings the row back unread); `returns the row on a short swipe` (no action, no card); `never acts on a vertical scroll`; `ignores a swipe from the left edge`; `returns the row when the gesture is cancelled` (`State.CANCELLED` after `State.ACTIVE`: no action, the row offset is 0); `swipes left to pick a reminder and returns the row when the sheet closes without a choice`; `has no swipes outside Doručená pošta` (Archív rows have no gesture test id); `offers the swipe actions to VoiceOver` (row `accessibilityActions` contain `Hotovo` and `Pripomenúť`; firing `accessibilityAction` `done` marks it done).
  - `reminder-sheet.test.tsx`: `lists the remind presets with spoken times`, `reminds the thread and shows Pripomenie sa ...`, `closes when the thread leaves the inbox`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- swipe-commit swipe-row reminder-sheet`. Expected: FAIL.
- [ ] **Step 3: Implement** the swipe row, backdrop, sheet and accessibility actions.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS. Native recognition (diagonal starts, the back gesture, row reset) is checked on the simulator in Task B9.
- [ ] **Step 5: Commit** `feat(mobile-native): swipe inbox rows to Hotovo or a reminder`

## Task B4: Composer for reply and new mail

**Files:**

- Create: `apps/mobile-native/src/features/compose/ComposerScreen.tsx`, `src/features/compose/SenderField.tsx`, `src/features/compose/RecipientField.tsx`, `src/features/compose/RecipientChip.tsx`, `src/features/compose/FieldProblem.tsx`, `src/features/compose/SenderPickerScreen.tsx`, `src/features/compose/composer-sessions.ts`, `src/features/compose/use-composer.ts`, `src/features/compose/composer-navigation.ts`, `src/features/inbox/ComposeButton.tsx`
- Modify: `apps/mobile-native/src/navigation/routes.ts` (`Compose: { sessionId: string }` as a modal, `SenderPicker: { sessionId: string }` as a form sheet, `Thread: { threadId: ThreadId; origin?: 'mail' | 'tasks' | 'search' }` with default `mail`), `src/navigation/RootNavigator.tsx`, `src/features/inbox/InboxHeader.tsx` (`Nový mail` button)
- Test: `apps/mobile-native/src/features/compose/__tests__/composer.test.tsx`

**Interfaces:**

- `composer-sessions.ts`: zustand store of open `ComposerSession`s by id: `openNewMail(account: MailAccount): string`, `openReply(detail: ThreadDetail, accounts: readonly MailAccount[]): string`, `reopen(mail: OutgoingMail, notice: string | null, messageIdHeader: string | null): string`, `update(id, session)`, `close(id)`, `useComposerSession(id)`.
- `composer-navigation.ts`: `closeComposedMail(navigation, mail: OutgoingMail)` (closes the composer and, for a reply, the thread, so the app shows the list the thread was opened from) and `reopenComposedMail(navigation, mail, sessionId)` (opens `Thread { threadId, origin }` for a reply, then `Compose`).
- `useComposer(sessionId, onSubmit: (sessionId: string) => void)`: `{ session, accounts, sender, problem, notice, changeSender, changeRecipients(entries, text), changeSubject, changeBody, submit(), cancel() }`; `submit` shows `problem = problemOf(session)` and calls `onSubmit` only when there is none. In this task `ComposerScreen` passes a submit that only validates; Task B7 passes the send. Both land in this PR.
- `ComposerScreen`: header `Zrušiť` (left) and `Odoslať` (right), title `Odpoveď` or `Nový mail`; fields `Od` (opens `SenderPicker` with 2+ accounts), `Komu` (entries as chips with `Odstrániť {address}` buttons, text split by `splitRecipientText`), `Predmet`, and the multiline text; the problem text appears under its field with `accessibilityLiveRegion="polite"`; `ScrollView` with `keyboardShouldPersistTaps="handled"` and `automaticallyAdjustKeyboardInsets`, so the keyboard never covers the focused field, and `Odoslať` stays in the header. Closing a changed session (`isChanged`) by `Zrušiť` or the modal swipe asks through `usePreventRemove` and `Alert.alert('Zahodiť rozpísaný mail?', undefined, [{ text: 'Pokračovať v písaní', style: 'cancel' }, { text: 'Zahodiť', style: 'destructive' }])`; an unchanged one closes at once.
- `ComposeButton`: `Nový mail`, 44 pt, opens `openNewMail(selected account, or primaryAccountOf(accounts) in Všetky účty)`.

- [ ] **Step 1: Write the failing tests** `composer.test.tsx` (demo client; `Alert.alert` spied as the native boundary, its button handlers called by the test):
  - `starts new mail from the selected account or the primary one in Všetky účty`.
  - `opens a reply session filled like buildReplyDraft` (`openReply` for a demo thread: Komu, `Re: ` subject and Od equal to `buildReplyDraft` of the thread for the same account).
  - `stops sending without a recipient and explains it at the field` (`Doplň, komu správu posielaš`), `marks an invalid address` (the `messageProblem` text for `nie-je-adresa`), `allows an empty subject` (`onSubmit` called).
  - `asks before discarding changed text` (`Pokračovať v písaní` keeps the text, `Zahodiť` closes), `closes without asking when nothing changed`.
  - `changes the sender among accounts`.
  - `returns to the list after closing a reply and reopens thread and composer` (`closeComposedMail` then `reopenComposedMail`: the list is focused in between, then the thread and the composer with the text).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- composer`. Expected: FAIL.
- [ ] **Step 3: Implement** the sessions, the navigation helpers, the screen and the routes.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): write replies and new mail`

## Task B5: Thread action bar

**Files:**

- Create: `apps/mobile-native/src/features/thread/ThreadActionBar.tsx`, `src/features/thread/use-thread-commands.ts`
- Modify: `apps/mobile-native/src/features/thread/ThreadScreen.tsx`, `src/features/thread/ThreadContent.tsx` (bottom padding for the bar)
- Test: `apps/mobile-native/src/features/thread/__tests__/thread-actions.test.tsx`

**Interfaces:**

- `useThreadCommands(threadId: ThreadId, origin: 'mail' | 'tasks' | 'search'): { done(): void; returnToInbox(): void; remind(): void; reply(): void }`: `done` and `returnToInbox` run the matching `useAppMailActions` call and `navigation.goBack()`; `remind` opens `Reminder { threadId, from: 'thread' }`, and a pick there also leaves the thread; `reply` opens `Compose` with `openReply` (Task B4). `origin === 'tasks'` is reserved for PR 3c.
- `ThreadActionBar({ detail, origin })`: `threadActions(detail, useOwnEmails().emails)`, rendered only when `useOwnEmails().ready`; buttons `Hotovo`, `Pripomenúť`, `Vrátiť do Doručenej pošty`, `Odpovedať` (44 pt, above the bottom safe area); a button is disabled while its action runs, so a double tap acts once.

- [ ] **Step 1: Write the failing tests** `thread-actions.test.tsx` (demo client, `renderApp` and the thread route): `offers done, remind and reply in the inbox`, `offers return and reply for a reminder and for a done thread`, `offers only reply for a thread of own messages`, `marks done, returns to the list and offers Späť`, `acts once on a double tap`, `waits for the accounts before it offers actions`, `opens the reply composer from Odpovedať`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- thread-actions`. Expected: FAIL.
- [ ] **Step 3: Implement** the bar and the commands.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): act on a thread from its action bar`

## Task B6: Send identity, uncertain delivery and the Sent lookup

**Files:**

- Modify: `packages/shared/src/api/endpoints/compose.ts` (inline `SendBody` gains `messageIdHeader?: MessageIdHeaderSchema`), `packages/shared/src/api/errors.ts` (`ApiErrorBodySchema` gains `delivery: z.literal('uncertain').optional()`), `packages/shared/src/ipc/local-channels.ts` (`'local.send.lookup'`)
- Create: `packages/shared/src/domain/sent-lookup.ts`, `packages/shared/src/domain/message-id-header.ts`
- Modify: `packages/engine/src/errors/errors.ts` (`DeliveryUncertainError extends ProviderError`), `src/model/outgoing-message.ts` (`OutgoingMessage.messageIdHeader?: string`), `src/ports/mail-sender.ts` (the sender rejects with `DeliveryUncertainError` for an uncertain ending), `src/services/compose/outgoing-message-builder.ts`, `src/services/compose/send-service.ts` (keeps a `DeliveryUncertainError` instead of wrapping it), `src/services/compose/compose-service.ts`, `src/services/compose/create-compose-service.ts`
- Create: `packages/engine/src/services/compose/sent-message-lookup.ts`
- Modify: `packages/mail-core/src/smtp/smtp-mail-sender.ts` (nodemailer `messageId` when set; classifies the nodemailer error), `packages/local-runtime/src/ipc/to-api-error.ts` (copies `delivery`), `packages/local-runtime/src/handlers/compose-handlers.ts`, `packages/client/src/data/MailClient.ts`, `packages/client/src/local/local-mail-client.ts`, the demo client's compose methods, `apps/desktop/src/renderer/src/data/remote/RemoteMailClient.ts` (`not_implemented`), the client test fakes, `packages/client/src/data/hooks/deliver-mail.ts` (sends the identity)
- Create: `packages/mail-core/test/support/lost-reply-smtp-server.ts`
- Test: `packages/mail-core/test/smtp/smtp-delivery-outcome.test.ts`, `packages/local-runtime/test/ipc/send-lookup.greenmail.test.ts`, `packages/engine/test/services/sent-message-lookup.test.ts`, `packages/shared/test/message-id-header.test.ts`

**Interfaces:**

- Produces:
  - `MessageIdHeaderSchema = z.string().max(998).regex(/^<[^<>\s@]+@[^<>\s@]+>$/)`; `messageIdHeaderFor(email: string, random: (bytes: Uint8Array) => void): string` = `<{32 hex chars}@{domain of email, lowercase}>`; `SentLookupInputSchema = z.object({ accountId: AccountIdSchema, messageIdHeader: MessageIdHeaderSchema })`; `SentLookupSchema = z.object({ status: z.enum(['sent', 'not_found', 'unknown']) })`; `'local.send.lookup': invokeChannel(SentLookupInputSchema, SentLookupSchema)`.
  - `SendService.sendNow(userId, content, lease?, headers = {}, identity?: { readonly messageIdHeader: string })`: the builder copies `identity.messageIdHeader` into `OutgoingMessage.messageIdHeader`, `SmtpMailSender` passes it as nodemailer `messageId`, and `SentOutcome.messageIdHeader` equals it. `ComposeService.send` passes the inline `messageIdHeader`.
  - `SmtpMailSender` classification: an error with an SMTP `responseCode` (4xx or 5xx), or one raised before the data phase (connection, TLS, authentication, envelope), rejects as today (`ProviderError`); an error without a server response after the message data was sent (the final reply after the end-of-data marker never arrived, the connection closed or timed out) rejects with `DeliveryUncertainError`.
  - `class SentMessageLookup { find(userId: UserId, input: SentLookupInput): Promise<SentLookup> }`: the account's mailbox with role `sent` (none, or the account is gone -> `unknown`), `provider.status(path)` for UIDVALIDITY, `searchRelated(path, uidValidity, [messageIdHeader], { match: 'message-id' })`, then `fetchThreadHeaders` of the hits; `sent` only when a hit's own Message-ID equals the input exactly; `not_found` when none does; any provider error -> `unknown`. Exposed as `ComposeService.lookupSent(userId, input)`.
  - `MailClient.lookupSentMail(input: SentLookupInput): Promise<SentLookup>` (`local.send.lookup`; demo client `{ status: 'not_found' }`).
- `startLostReplySmtpServer(): Promise<{ port: number; accepted(): number; close(): Promise<void> }>`: a plaintext SMTP server that answers `EHLO`, `MAIL`, `RCPT` and `DATA` normally, reads the message up to `\r\n.\r\n`, counts it as accepted and closes the connection without the final `250`; option `reject: 554` answers the end of data with that code instead.

- [ ] **Step 1: Write the failing tests**
  - `smtp-delivery-outcome.test.ts` (`SmtpMailSender` against the scripted server): `reports an uncertain delivery when the final reply is lost` (`DeliveryUncertainError`, `accepted()` is 1); `reports a rejection when the server answers 554 after the data` (`ProviderError`, not uncertain); `reports a rejection when the connection is refused` (closed port).
  - `sent-message-lookup.test.ts` (engine, fake provider): `finds a sent copy by its own Message-ID` (the fake recorded `match: 'message-id'`), `ignores a hit that only references the Message-ID`, `reports unknown without a Sent mailbox`, `reports unknown for a removed account`, `reports unknown when the provider fails`.
  - `send-lookup.greenmail.test.ts` (local-core harness, GreenMail): `sends with the given Message-ID` (the recipient's copy has `Message-ID` equal to the input), `finds the mail in Odoslané by Message-ID` (`sent`), `reports not_found for an unknown Message-ID`, `reports unknown when the server is unreachable`, `answers an uncertain send with delivery uncertain` (the account's SMTP host set to the lost-reply server: the `local.send` error has `code: 'provider_error'` and `delivery: 'uncertain'`).
  - `message-id-header.test.ts`: `builds a Message-ID from random bytes and the sender domain` (bytes `0x00..0x0f` -> `<000102...0f...@relay.test>` shape), `lowercases the domain`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- smtp-delivery-outcome`, `pnpm --filter @relay/engine test -- sent-message-lookup`, `pnpm --filter @relay/local-runtime test -- send-lookup`, `pnpm --filter @relay/shared test -- message-id-header`. Expected: FAIL.
- [ ] **Step 3: Implement** the schemas, the classification, the lookup and the client method.
- [ ] **Step 4: Run** `pnpm --filter @relay/shared test`, `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`. Expected: PASS, desktop expectations unchanged.
- [ ] **Step 5: Commit** `feat: send with a chosen Message-ID and report uncertain deliveries`

## Task B7: Sending with undo, the send journal and background time

**Files:**

- Create: `apps/mobile-native/src/features/compose/send-journal.ts`, `src/features/compose/journal-files.ts`, `src/features/compose/use-send-mail.ts`, `src/features/compose/UnsentMails.tsx`, `src/platform/background-time.ts`, `src/platform/send-background.ts`
- Modify: `apps/mobile-native/modules/relay-worker-glue/ios/RelayWorkerGlue.mm` (`beginBackgroundTask(name)` returning an id or `-1`, `endBackgroundTask(id)`, and an `expired` event with the id, as exported methods on the React Native module), `modules/relay-worker-glue/index.ts` (`nativeBackgroundTasks(): BackgroundTime | null`, zod-checked), `src/platform/app-state-power.ts`, `src/session/compose-mobile-client.ts` (wires the queue, the journal and the background time into `AppStatePower`), `src/features/compose/ComposerScreen.tsx` (`Odoslať` calls `useSendMail`), `src/features/inbox/InboxScreen.tsx` (`UnsentMails` under the status line)
- Test: `apps/mobile-native/src/features/compose/__tests__/send.greenmail.test.tsx`, `src/features/compose/__tests__/send-journal.test.ts`, `src/platform/__tests__/app-state-power.test.ts`

**Interfaces:**

- `interface JournalFiles { list(): Promise<readonly string[]>; read(id: string): Promise<string | null>; writeAtomically(id: string, text: string): Promise<void>; remove(id: string): Promise<void>; setAside(id: string): Promise<void> }` (expo-file-system under `Paths.document/pending-sends`, temporary file then `move`; tests use a `node:fs` temp folder).
- `JournaledSendSchema = z.object({ id: z.string().min(1), state: z.enum(['pending', 'sending', 'failed', 'uncertain']), owner: z.string().min(1), draft: DraftContentSchema, subject: z.string(), messageIdHeader: MessageIdHeaderSchema, thread: z.object({ threadId: ThreadIdSchema, origin: z.string() }).nullable(), updatedAt: IsoDateTimeSchema, error: z.string().nullable() })`.
- `class SendJournal { constructor(files: JournalFiles, owner: string, now: () => Date); write(entry): Promise<void>; transition(id, state, error?): Promise<void>; remove(id): Promise<void>; replace(oldId, entry): Promise<void>; list(): Promise<{ entries: readonly JournaledSend[]; unreadable: readonly string[] }> }`: transitions for one id run one after another; `replace` writes the new entry before removing the old one; an unreadable file is set aside and reported, never removed by `list`. `owner` is a random id per app process.
- `interface BackgroundTime { begin(onExpired: () => void): BackgroundToken | null }`, `interface BackgroundToken { end(): void }` (ends at most once; `null` when iOS refuses).
- `class SendBackground { constructor(queue: DeferredQueue, time: BackgroundTime | null); hold(): void; settled(): void; flushWithin(fallbackMs: number): Promise<'flushed' | 'expired'> }`: one token while sends are queued or in flight; `flushWithin` races `queue.flushAll()` against expiry (or `fallbackMs` when iOS refused the token).
- `new AppStatePower(target: PowerTarget, options?: { beforeSuspend?: () => Promise<unknown>; background?: SendBackground })`: on `background` it awaits `beforeSuspend` (errors logged, never thrown), posts `suspend`, then lets the token end; a `resume` that arrives while flushing is posted after `suspend`, in order; a second `background` while one is in progress does not start another flush.
- `useSendMail(): (sessionId: string) => Promise<void>`: ignores a second submit of the same session; refuses when `problemOf` is set; refetches accounts and refuses with `Účet odosielateľa už nie je v aplikácii.` when the sender account is gone; creates the Message-ID (`messageIdHeaderFor` with the native CSPRNG), writes a `pending` journal entry and only then closes the composer (`closeComposedMail`); a failed journal write keeps the composer open with `Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.`; `sendQueue.enqueue(undoSendMs, commit)` with the pinned card `Odosielam mail...` (`Späť` cancels, removes the entry and `reopenComposedMail`s the session); `commit` writes `sending` (a failed write leaves the entry `pending`, sends nothing and lists it under `Neodoslaný mail`), then `deliverMail(client, mail, { messageIdHeader })`: `sent` removes the entry, shows `Mail odoslaný` and runs `afterDelivery`; `rejected` writes `failed` and shows `Odoslanie zlyhalo: {describeError(error)}` with `Otvoriť` (10 s); `uncertain` writes `uncertain` and shows `Mail možno neodišiel` (Task B8 resolves it).
- `UnsentMails`: one row per `failed` entry and per `pending` entry of an earlier process, `Neodoslaný mail`, the subject, `Otvoriť` (44 pt, label `Neodoslaný mail, {subject}, Otvoriť`); `Otvoriť` reopens the session and the entry is replaced when that send is queued.

- [ ] **Step 1: Write the failing tests**
  - `send-journal.test.ts` (temp folder): `writes an entry atomically` (a crash simulated between the temporary write and the rename leaves the old entry readable); `keeps concurrent entries apart` (ten writes and transitions started together all end in their own files); `orders transitions of one entry`; `keeps the old entry until the replacement is written` (the replacement write fails: the old entry is still listed); `sets an unreadable file aside and reports it`.
  - `send.greenmail.test.tsx` (real core in process with GreenMail and better-sqlite3, two GreenMail users, the test flushes the injected queue; delivery is checked by logging into the recipient's GreenMail mailbox over IMAP):
    - `sends a reply after the undo window, archives the thread and shows it in Odoslané`: the recipient receives one mail with the reply text, `In-Reply-To` of the thread and the journaled Message-ID; the thread is in Archív and Odoslané and not in Doručená pošta; the app shows the list the thread was opened from; the card `Mail odoslaný` appears and the journal is empty.
    - `archives a replied thread unless a newer reminder was set` (a reminder set on the thread during the window: after the send the thread stays in Pripomenuté).
    - `restores the text on Späť and sends nothing`: after `Späť` the thread and the composer show again with the text, the journal is empty, `flushAll` resolves, and the recipient mailbox is empty.
    - `sends new mail without archiving anything`.
    - `keeps the text when sending fails`: the account's SMTP host set to `127.0.0.1` port `1` through `updateAccount`; the failure card shows `Odoslanie zlyhalo: ...`, `UnsentMails` lists the subject, the journal holds a `failed` entry, `Otvoriť` reopens the composer with the text.
    - `keeps the composer open when the journal cannot be written` (the journal folder made read-only: the composer stays with the text and the write-failure text; nothing is queued).
    - `refuses to send from a removed account` (account removed while the composer is open: the refusal text, the composer stays open with the text).
    - `sends once on a double tap`.
  - `app-state-power.test.ts` (recording `BackgroundTime` and target): `holds one background task from the first queued send until the queue settles` (two sends, one `begin`, one `end`); `flushes pending sends before suspending` (order: the pending commit, `suspend`, `end`); `suspends when the background time expires and keeps the send journaled` (expiry while the commit hangs: `suspend` is posted, `end` once, the entry stays `sending`); `suspends after the fallback when iOS refuses a task`; `posts a resume that arrives during the flush after the suspend`; `survives repeated background and foreground transitions` (three cycles: one flush per cycle, `end` once per token).
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/mobile-native test -- send-journal send app-state-power`. Expected: FAIL.
- [ ] **Step 3: Implement** the journal, the send hook, the unsent list, the glue methods and the power change.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): send mail with undo through a durable send journal`

## Task B8: Interrupted and uncertain sends

**Files:**

- Create: `apps/mobile-native/src/features/compose/use-journal-recovery.ts`, `src/features/compose/journal-recovery.ts`, `src/features/compose/UncertainSends.tsx`
- Modify: `apps/mobile-native/src/features/compose/ComposerScreen.tsx` (notice), `src/features/compose/use-send-mail.ts` (resend reuses the Message-ID and replaces the entry), `src/features/inbox/InboxScreen.tsx`
- Test: `apps/mobile-native/src/features/compose/__tests__/interrupted-send.greenmail.test.tsx`, `src/features/compose/__tests__/journal-recovery.test.ts`

**Interfaces:**

- `recoveryPlan(entries: readonly JournaledSend[], owner: string, inFlight: ReadonlySet<string>): { readonly unsent: readonly JournaledSend[]; readonly check: readonly JournaledSend[] }`: entries of this process that are queued or in flight are left alone; `pending` of another owner -> `unsent` (it never reached SMTP); `sending` of another owner and every `uncertain` entry -> `check`.
- `useJournalRecovery()`: at launch and on every `resume`, applies the plan; for each `check` entry calls `lookupSentMail`: `sent` -> remove and card `Mail bol odoslaný: {subject}`; `not_found` -> `uncertain` and listed by `UncertainSends` as `Mail možno neodišiel`, subject, `Otvoriť` (reopens the session with the warning notice and the same Message-ID; the entry is replaced when that send is queued); `unknown` (no Sent folder, removed account, unreachable server) -> listed as `Stav mailu sa nedá overiť`, subject, `Skúsiť znova` (checks again) and `Otvoriť` (as above, with the warning). For a removed account, `Otvoriť` opens the composer with the primary account as sender.

- [ ] **Step 1: Write the failing tests**
  - `journal-recovery.test.ts`: `leaves this process's in-flight sends alone`, `treats a pending entry of an earlier process as unsent`, `checks a sending entry of an earlier process at once` (no age threshold), `checks every uncertain entry`.
  - `interrupted-send.greenmail.test.tsx` (real core in process, temp journal folder, GreenMail):
    - `resolves an interrupted send found in Odoslané` (a `sending` entry of another owner whose Message-ID was appended to the Sent folder with `appendToFolder`: launch shows `Mail bol odoslaný: ...` and the journal is empty).
    - `warns before resending an uncertain send and keeps its Message-ID` (an entry with an unknown Message-ID: `Mail možno neodišiel` is listed, `Otvoriť` shows the warning notice, sending delivers one mail whose `Message-ID` equals the entry's, and the old entry is gone only after the new one was written).
    - `marks a send uncertain when the final SMTP reply is lost` (the account's SMTP host set to the lost-reply server from Task B6: the card `Mail možno neodišiel`, the entry is `uncertain`, nothing is resent).
    - `marks a send uncertain when the core reply is lost after SMTP succeeded` (the tapped core drops the `invoke.result` of `local.send` and then the channel closes: the entry stays `sending`; after a relaunch the lookup finds it in Odoslané and shows `Mail bol odoslaný: ...`).
    - `offers an unsent mail after a kill during the undo window` (a `pending` entry of another owner: listed under `Neodoslaný mail` without the warning; `Otvoriť` sends it once).
    - `shows a send that cannot be checked` (no Sent mailbox, and separately a removed account: `Stav mailu sa nedá overiť` with `Skúsiť znova` and `Otvoriť`).
    - `checks an entry right after a quick relaunch` (a `sending` entry of another owner updated one second ago is checked at launch).
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- journal-recovery interrupted-send`. Expected: FAIL.
- [ ] **Step 3: Implement** the plan, the recovery hook and the screens.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): resolve interrupted and uncertain sends by Message-ID`

## Task B9: Simulator verification, E2E, review and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/swipe-actions.yaml`, `e2e/flows/reply-archive.yaml`, `e2e/flows/new-mail.yaml`, `e2e/flows/send-undo.yaml`, `e2e/flows/background-send.yaml`, `e2e/flows/interrupted-send.yaml`, `e2e/scripts/count-received.js`
- Modify: `apps/mobile-native/e2e/support/loopback-web.ts` (control routes can answer JSON: `type ControlAction = () => Promise<ControlAnswer | void>` with `ControlAnswer = { readonly json: unknown }`, answered with 200 and the JSON, 204 otherwise), `e2e/support/e2e-servers.ts` (route `greenmail/received` answering `{ count, lastSubject }` for the recipient, zod-checked in `count-received.js`), `e2e/run-e2e.ts` (a second GreenMail user as the recipient, `EMAIL2` in `flowEnv`, the received count reset before each send flow, the new flows after the existing ones in `FLOWS`), `apps/mobile-native/e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": gestures and toasts, the composer and the thread action bar, the send window, background time, the send journal and its states, uncertain deliveries and `local.send.lookup`)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install`: new native dependencies and glue methods), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all earlier flows and the new ones PASS in both modes, and each send flow asserts its own recipient count:
  - `swipe-actions`: swipe a row right, see `Hotovo`, tap `Späť`, the row is back; swipe left, pick `Zajtra ráno`, the row leaves, it is in `Pripomenuté`.
  - `reply-archive`: open a thread, `Odpovedať`, type, `Odoslať`, wait for `Mail odoslaný`; the list is shown; `count-received.js` reports `count: 1`; the thread is in `Archív` and `Odoslané`.
  - `new-mail`: `Nový mail` to `EMAIL2`, `count: 1`.
  - `send-undo`: `Odoslať`, then `Späť`: the composer shows the text, `count: 0` after 7 s.
  - `background-send`: `Odoslať`, then `pressKey: Home` within the window, wait 10 s, `launchApp` with `stopApp: false` (resume, not a new launch): `count: 1`, `Mail odoslaný` or no unsent row.
  - `interrupted-send`: `Odoslať`, then `stopApp` within the window, `launchApp`: the mail is listed under `Neodoslaný mail`, `count: 0`; `Otvoriť`, `Odoslať`, wait for `Mail odoslaný`: `count: 1`.
- [ ] **Step 3: Device checks** (record in the PR with screenshots): iPhone SE (3rd generation) and iPhone 17 Pro Max simulators: the keyboard never covers the focused field or `Odoslať`; swipes do not fight vertical scrolling or the back gesture on the thread, a diagonal start scrolls, a cancelled swipe returns the row; VoiceOver offers `Hotovo` and `Pripomenúť` as row actions and reads the toast with `Späť`; Reduce Motion on: swipes and toasts change without animation; Release worker build: sending a mail with a 2 MB text body keeps the longest React Native JS block under 50 ms (PR 3a write path).
- [ ] **Step 4: Review gate before the last commit:** run `coderabbit review --agent --base main` and `codex exec -m gpt-6.2-sol -s read-only` with a self-contained prompt that has the reviewer read `~/.claude/CLAUDE.md`, `CLAUDE.md` and `docs/ARCHITECTURE.md` first and check the diff against them and against this plan's Review Focus (if CodeRabbit fails, run only the gpt-6.2-sol review and say so in the PR). Do a diff read against the same rules. Fix every valid finding and rerun the affected checks from Step 1; keep a list of rejected findings with the reason for each.
- [ ] **Step 5: Commit** `test(mobile-native): cover actions and sending on the simulator`, **open PR** `feat: actions, undo and sending in the React Native app` with the E2E table, device checks and screenshots of the swipe backdrops, toasts, action bar and composer, then post one PR comment listing every rejected review finding with its reason.
