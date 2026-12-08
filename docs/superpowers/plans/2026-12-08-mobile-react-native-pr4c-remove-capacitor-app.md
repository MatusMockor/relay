# Mobile React Native, PR 4c: Remove the Capacitor app and finish step 4 - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete `apps/mobile` (the unreleased Capacitor app with demo data) now that `apps/mobile-native` replaces it, keep every test of shared code it held, remove the shared code only it used, and bring `docs/ARCHITECTURE.md` to the state after step 4, including the follow-ups that stay open.

**Architecture:** No new behavior. Shared rules already live in `@relay/client` (moved during PR 3b and 3c); `apps/mobile` only consumes them. Tests in `apps/mobile/test` that exercise `@relay/client` code without the app move to `packages/client/test` with unchanged assertions; screen tests go away with the app because `apps/mobile-native` covers the same behavior. A scan of exports with no importer left after the deletion decides which shared code goes too.

**Tech Stack:** pnpm workspaces, Turborepo, Vitest, ESLint boundaries rule (`packages/config/eslint/boundaries.js`).

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Aplikácia": `apps/mobile` stays as the behavior reference until the new app replaces it and is removed in the last PR; "Poradie práce" step 4: removal of `apps/mobile`, `docs/ARCHITECTURE.md` update). Runs after PR 4b (`2026-12-08-mobile-react-native-pr4b-gmail-relogin-background-sync.md`) is merged; it touches no code of PR 4a or 4b.

## Global Constraints

- Desktop, server and `apps/mobile-native` behavior does not change; their tests pass with unchanged expectations.
- A moved test keeps its assertions; only imports and paths change.
- Nothing outside `apps/mobile` may import it after the change: no `@relay/mobile` import, no relative path into `apps/mobile`, no workspace, CI, Turborepo, Prettier or ESLint entry naming it (historical plans and specs under `docs/superpowers` stay as they are).
- Code rules, verification (`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, no production builds), review gate and commit rules as in PR 4a.
- Branch `chore/remove-capacitor-mobile-app` from `main` after PR 4b.

## Rulings

- `apps/mobile` is deleted with its committed Xcode project (`apps/mobile/ios`); it was never released, so nobody loses an installed app. `design/prototype/mobile.html` stays as the design reference of the native app.
- Tests that move (they import nothing from `apps/mobile/src` or its `test/support`): `recipient-text.test.ts` and `text-links.test.ts` -> `packages/client/test/mobile/`. From `search-text.test.tsx` the hook case `gives the trimmed text 200 ms after the last change` (pure `renderHook(useSearchText)` with fake timers) is ported unchanged to `packages/client/test/use-search-text.test.tsx` with a local `advance` helper; its other cases drive the old app's search screen and go with it (`apps/mobile-native` search tests cover that behavior). `built-page.test.ts` and `csp.test.ts` test the Capacitor build and CSP and go with the app.
- Shared code removed: an export of `packages/*/src` whose only importers outside tests were in `apps/mobile/src`, found by the scan in Task C1. Expected from the scan on `main` at planning time: `summarySenderOf` (`@relay/client/mobile`), `prepareMail` (`@relay/client` mail-html, only if `prepareNativeMail` does not call it; the limit cases of `prepare-mail-limits.test.ts` then move to `prepareNativeMail` when it applies the same limits), `stateLabel`, `hasSeparator`, the swipe reducers `startSwipe`, `moveSwipe`, `endSwipe`, `cancelSwipe` (only if `apps/mobile-native` does not use them through another name). A name that is still used inside its own module loses only its `export`. Component prop types of `@relay/ui` (`TabItem`, `AccountLike`, `SheetProps`) stay exported: they are part of the component API desktop uses. The tests of removed code are removed with it.
- The boundaries rule drops `mobile` from `^@relay/(desktop|server|mobile|mobile-native)(/|$)`, and `packages/config/test/boundaries.test.ts` checks `@relay/mobile-native` instead of `@relay/mobile`.
- Follow-ups recorded as open in `docs/ARCHITECTURE.md` (audit of the PR 2a, 2b and 3b deferred lists against `main` on 2026-12-08): the Release reload crash in `react-native-worklets` 0.13.x (blocks OTA updates, already listed), Android `react-native-tcp-socket` without hostname and SNI checks (blocks an Android release), and the UTS 46 ignored code point table kept in three copies (`packages/react-native-node/src/shims/uts46-domain.ts`, `packages/mail-core/src/parser/uts46-mapping.ts`, `patches/whatwg-url-without-unicode@8.0.0.patch`) instead of a full UTS 46 implementation. Everything else on those lists is done on `main`: STARTTLS read-once, write backpressure, bridge payload validation, the shutdown and boot fixes, the live sync source cap with summary ingest, the 25 MB attachment open limit, `cid:` images by MIME section, the imapflow receive cap, worker-side base64 writes, GreenMail authentication, and the PR #162 promises for 3b and 3c (delivered write retry, `earlierUncertain` on reopen, paused `DeferredQueue` timers, journal snapshots and `actedAfter`, removal-aware server search).

## Review Focus

- A test of shared code silently disappears with the app: every moved or ported case runs in `packages/client` and the client test count does not drop by more than the removed dead-code tests (Task C1 Steps 1 to 3, Task C2 Step 4).
- Something still reaches into `apps/mobile` after the deletion (an import, a tsconfig path, a CI filter, a Prettier ignore, the lockfile importer): the grep in Task C2 finds nothing and `pnpm install --frozen-lockfile` passes on the updated lockfile.
- Shared code is removed while another app still uses it: each removal is backed by the scan output and by `pnpm typecheck` across the workspace (Task C1, Task C2).
- `docs/ARCHITECTURE.md` still describes `apps/mobile` or omits an open follow-up: Task C3's grep finds no `apps/mobile` outside `apps/mobile-native`, and the Known limitations list has the three open items.
- Desktop or mobile native behavior changes through the cleanup: their suites pass unchanged (Task C2 Step 4).

---

## Task C1: Inventory, move shared-code tests and remove dead shared code

**Files:**

- Move (`git mv`): `apps/mobile/test/recipient-text.test.ts` -> `packages/client/test/mobile/recipient-text.test.ts`, `apps/mobile/test/text-links.test.ts` -> `packages/client/test/mobile/text-links.test.ts`
- Create: `packages/client/test/use-search-text.test.tsx`
- Modify: the `packages/*/src` files of the exports the scan reports, `packages/client/src/mobile.ts` and other entry files that re-export them; delete their tests (for example `packages/client/test/mobile/summary-sender.test.ts`)

- [ ] **Step 1: Run the scans** and paste their output into the PR description:
  - Importers: `git grep -nE "@relay/mobile(['\"/]|$)|apps/mobile(/|['\"]|$)" -- . ':!apps/mobile' ':!docs/superpowers'`. Expected hits only: `.prettierignore` (`apps/mobile/ios`), `docs/ARCHITECTURE.md`, `packages/config/test/boundaries.test.ts`, the test name in `packages/client/test/mail-html/remote-images.test.ts`.
  - Dead exports: for every `export (const|function|class|interface|type) <name>` in `packages/*/src`, list the names used in `apps/mobile/src` and in no other file of `apps/mobile-native/src`, `apps/desktop/src`, `apps/server/src` or `packages/*/src` (tests excluded). The PR records the list and what was done with each name per Rulings.
- [ ] **Step 2: Port the test** `use-search-text.test.tsx`: `gives the trimmed text 200 ms after the last change`, assertions copied unchanged from `apps/mobile/test/search-text.test.tsx`.
- [ ] **Step 3: Run** `pnpm --filter @relay/client test -- recipient-text text-links use-search-text`. Expected: PASS (the code exists; this pins the moved coverage before the app goes).
- [ ] **Step 4: Remove** the dead exports per Rulings; run `pnpm --filter @relay/client test`, `pnpm --filter @relay/desktop test`, `pnpm --filter @relay/mobile-native test`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(client): keep shared mobile tests in the client package and drop code only apps/mobile used`

## Task C2: Delete `apps/mobile`

**Files:**

- Delete: `apps/mobile` (`git rm -r apps/mobile`)
- Modify: `.prettierignore` (drop `apps/mobile/ios`), `packages/config/eslint/boundaries.js`, `packages/config/test/boundaries.test.ts`, `packages/client/test/mail-html/remote-images.test.ts` (test name says desktop and the native app), `pnpm-lock.yaml` (regenerated by `pnpm install`), any CI or Turborepo entry the Step 1 scan of Task C1 found

- [ ] **Step 1: Delete** the app and update the entries above; run `pnpm install` to drop the importer and the Capacitor packages from the lockfile.
- [ ] **Step 2: Check** `git grep -nE "@relay/mobile(['\"/]|$)|apps/mobile(/|['\"]|$)" -- . ':!docs/superpowers' ':!docs/ARCHITECTURE.md'`. Expected: no output.
- [ ] **Step 3: Run** `pnpm install --frozen-lockfile`, `pnpm --filter @relay/config test -- boundaries`. Expected: PASS.
- [ ] **Step 4: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS; compare the `@relay/client` test count with `main` and explain any drop beyond the removed dead-code tests in the PR.
- [ ] **Step 5: Commit** `chore: remove the Capacitor mobile app`

## Task C3: Architecture after step 4, review and PR

**Files:**

- Modify: `docs/ARCHITECTURE.md` (first paragraph, High-level diagram and Monorepo layout without `apps/mobile`; delete the section "Mobile (`apps/mobile`)"; rewrite the remaining mentions of `apps/mobile` in other sections (`summarySenderOf`, `prepareMail`, the shared rules lists) to name only desktop and `apps/mobile-native`; in "Mobile native" drop "The React Native successor of `apps/mobile`" and add a short "Known limitations" list with the three open follow-ups from Rulings next to the existing reload note)

- [ ] **Step 1: Check** `grep -n "apps/mobile\b" docs/ARCHITECTURE.md | grep -v mobile-native` and `grep -n "@relay/mobile\b" docs/ARCHITECTURE.md`. Expected: no output.
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Review gate before the last commit** as in PR 4a Task A6 Step 4, against this plan's Review Focus (no simulator run: no app code changes; `apps/mobile-native` Jest suites already ran in Task C2).
- [ ] **Step 4: Commit** `docs: describe the mobile apps after step 4`, **open PR** `chore: remove the Capacitor mobile app` with the scan output, the moved tests and the removed exports, then post one PR comment listing every rejected review finding with its reason.
