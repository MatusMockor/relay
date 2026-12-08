# Mobile React Native, PR 4c: Remove the Capacitor app and finish step 4 - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete `apps/mobile` (the unreleased Capacitor app with demo data) now that `apps/mobile-native` replaces it. Keep every assertion about shared code it held and remove the shared code only it used. Bring `docs/ARCHITECTURE.md` to the state after step 4, including the follow-ups that stay open.

**Architecture:** No new behavior. The shared rules already live in `@relay/client` (moved during PR 3b and 3c), and `apps/mobile` only consumes them. The work runs in three steps:

1. Tests in `apps/mobile/test` that exercise `@relay/client` code without the app move to `packages/client/test` with unchanged assertions.
2. The app and the exports only it used are deleted together, so no commit has a dangling import.
3. Sanitizer assertions written against the retired `prepareMail` entry point are mapped one by one to `prepareNativeMail`. Both run the same `preparing` pipeline with different profiles.

**Tech Stack:** pnpm workspaces, Turborepo, Vitest, ESLint boundaries rule (`packages/config/eslint/boundaries.js`).

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md`. The relevant sections are:

- "Aplikácia": `apps/mobile` stays as the behavior reference until the new app replaces it, and is removed in the last PR.
- "Obrazovky": HTML mail keeps today's protection and its hostile-mail tests.
- "Poradie práce" step 4: the removal of `apps/mobile` and the `docs/ARCHITECTURE.md` update.

This PR runs after PR 4b (`2026-12-08-mobile-react-native-pr4b-gmail-relogin-background-sync.md`) is merged. It touches no code of PR 4a or 4b.

## Global Constraints

- Desktop, server and `apps/mobile-native` behavior does not change. Their tests pass with unchanged expectations.
- A moved test keeps its assertions; only imports and paths change. A sanitizer assertion is removed only when it tests behavior specific to the shared profile, and the PR table names each one.
- Nothing may reach into `apps/mobile` after the change: no `@relay/mobile` import, no relative path, no workspace, CI, Turborepo, Prettier, ESLint or lockfile entry. Historical plans and specs under `docs/superpowers` stay as they are.
- Code rules, verification (`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, no production builds), the review before every commit, and the commit rules are as in PR 4a.
- Branch `chore/remove-capacitor-mobile-app` from `main` after PR 4b.

## Rulings

- **What goes with the app.**
  - `apps/mobile` is deleted together with its committed Xcode project (`apps/mobile/ios`). It was never released, so nobody loses an installed app.
  - `design/prototype/mobile.html` stays as the design reference of the native app.
- **Tests that move.** These import nothing from `apps/mobile/src` or its `test/support`.
  - `recipient-text.test.ts` and `text-links.test.ts` move to `packages/client/test/mobile/`.
  - From `search-text.test.tsx`, the hook case `gives the trimmed text 200 ms after the last change` is ported unchanged to `packages/client/test/use-search-text.test.tsx` with a local `advance` helper. It is a pure `renderHook(useSearchText)` with fake timers.
  - The other cases of `search-text.test.tsx` drive the old app's search screen and go with it. The `apps/mobile-native` search tests cover that behavior.
  - `built-page.test.ts` and `csp.test.ts` test the Capacitor build and its CSP, and go with the app.
- **Sanitizer coverage.**
  - `prepareMail` (`SHARED_PROFILE`) has no source user besides `apps/mobile`, so it goes.
  - These tests reference it: `safe-mail-controls.test.ts`, `prepare-mail-limits.test.ts`, `mail-html/linkedom-parity.test.ts`, `mail-html/preload-links-worker.test.ts` and `mail-html/prepare-native-mail.test.ts`. Each assertion is rewritten to `prepareNativeMail` with the same input and expected output.
  - An assertion stays deleted only if it checks a difference between `SHARED_PROFILE` and `NATIVE_PROFILE`. `SHARED_PROFILE` is removed if nothing else uses it.
  - The PR has a table with the columns file, case, kept on `prepareNativeMail` / removed, and the reason.
- **Other dead exports.**
  - An export of `packages/*/src` goes when its only importers outside tests were in `apps/mobile/src`, as found by the scan in Task C1.
  - Expected from the scan on `main` at planning time: `summarySenderOf` (`@relay/client/mobile`), `stateLabel`, `hasSeparator`, and the swipe reducers `startSwipe`, `moveSwipe`, `endSwipe`, `cancelSwipe` (only if `apps/mobile-native` does not use them under another name).
  - A name that is still used inside its own module loses only its `export`.
  - Component prop types of `@relay/ui` (`TabItem`, `AccountLike`, `SheetProps`) stay exported, because they are part of the component API desktop uses.
  - Tests of removed code that assert nothing else are removed with it.
- **Boundaries rule.** The rule drops `mobile` from `^@relay/(desktop|server|mobile|mobile-native)(/|$)`, and `packages/config/test/boundaries.test.ts` checks `@relay/mobile-native` instead of `@relay/mobile`.
- **Token-aware scans.**
  - A path match uses `(^|[^-[:alnum:]_])apps/mobile([^-[:alnum:]_]|$)` and a package match uses `@relay/mobile([^-[:alnum:]_]|$)`, so `apps/mobile-native`, `@relay/mobile-core` and `@relay/mobile-native` never match, while a match followed by a space, a backtick or a quote still counts.
  - Separate checks cover the lockfile importer key `^  apps/mobile:$`, every `@capacitor/` package in `pnpm-lock.yaml`, and prose in `docs/ARCHITECTURE.md` that describes two phone apps without naming a path (`Capacitor`, `both iPhone apps`, `oba`, `two mobile apps`).
- **Follow-ups that stay open.** The audit of the PR 2a, 2b and 3b deferred lists against `main` on 2026-12-08 leaves three open follow-ups. `docs/ARCHITECTURE.md` records them:
  1. The Release reload crash in `react-native-worklets` 0.13.x, which blocks OTA updates (already listed).
  2. Android `react-native-tcp-socket` without hostname and SNI checks, which blocks an Android release.
  3. The UTS 46 ignored code point table kept in three copies (`packages/react-native-node/src/shims/uts46-domain.ts`, `packages/mail-core/src/parser/uts46-mapping.ts`, `patches/whatwg-url-without-unicode@8.0.0.patch`) instead of a full UTS 46 implementation.

  Everything else on those lists is done on `main`:
  - STARTTLS read-once, write backpressure and bridge payload validation;
  - the shutdown and boot fixes;
  - the live sync source cap with summary ingest;
  - the 25 MB attachment open limit;
  - `cid:` images by MIME section;
  - the imapflow receive cap;
  - worker-side base64 writes;
  - GreenMail authentication;
  - the PR #162 promises for 3b and 3c: delivered write retry, `earlierUncertain` on reopen, paused `DeferredQueue` timers, journal snapshots and `actedAfter`, and removal-aware server search.

## Review Focus

- A sanitizer or shared-code assertion silently disappears with the app. Every moved, ported or rewritten case runs in `packages/client`, and the PR table accounts for every assertion that referenced `prepareMail` (Task C1, Task C2 Step 2).
- Something still reaches into `apps/mobile` after the deletion: an import, a tsconfig path, a CI filter, a Prettier ignore, the lockfile importer or a Capacitor package. The token-aware scans in Task C2 find nothing, and `pnpm install --frozen-lockfile` passes.
- Shared code is removed while another app still uses it. Each removal is backed by the scan output and by `pnpm typecheck` across the workspace (Task C2).
- `docs/ARCHITECTURE.md` still describes `apps/mobile` in a path or in prose, or omits an open follow-up. Covered by Task C3 Step 1.
- Desktop or native app behavior changes through the cleanup. Their suites pass unchanged (Task C2 Step 5).

---

## Task C1: Inventory and move shared-code tests

**Files:**

- Move (`git mv`): `apps/mobile/test/recipient-text.test.ts` -> `packages/client/test/mobile/recipient-text.test.ts`, `apps/mobile/test/text-links.test.ts` -> `packages/client/test/mobile/text-links.test.ts`
- Create: `packages/client/test/use-search-text.test.tsx`

- [ ] **Step 1: Run the scans** and paste their output into the PR description.
  - Importers: `git grep -nE "(^|[^-[:alnum:]_])apps/mobile([^-[:alnum:]_]|$)|@relay/mobile([^-[:alnum:]_]|$)" -- . ':!apps/mobile' ':!docs/superpowers'`. Expected hits only: `.prettierignore` (`apps/mobile/ios`), `pnpm-lock.yaml`, `docs/ARCHITECTURE.md`, `packages/config/test/boundaries.test.ts`, and the test name in `packages/client/test/mail-html/remote-images.test.ts`.
  - Dead exports: for every `export (const|function|class|interface|type) <name>` in `packages/*/src`, list the names used in `apps/mobile/src` and in no other source file of `apps/mobile-native/src`, `apps/desktop/src`, `apps/server/src` or `packages/*/src` (tests excluded).
  - `prepareMail` users: `git grep -n "prepareMail\b" -- packages apps ':!apps/mobile'`. The result is the start of the sanitizer table.
- [ ] **Step 2: Port the test** `use-search-text.test.tsx`: `gives the trimmed text 200 ms after the last change`, with the assertions copied unchanged from `apps/mobile/test/search-text.test.tsx`.
- [ ] **Step 3: Run** `pnpm --filter @relay/client test -- recipient-text text-links use-search-text`. Expected: PASS. The code exists; this pins the moved coverage before the app goes.
- [ ] **Step 4: Review and commit** `test(client): keep the shared mobile tests in the client package`

## Task C2: Delete `apps/mobile` and the code only it used

**Files:**

- Delete: `apps/mobile` (`git rm -r apps/mobile`)
- Modify: the `packages/*/src` files of the exports the scan reported, and `packages/client/src/mobile.ts` and other entry files that re-export them
- Modify: `packages/client/src/mail-html` (`prepareMail` and, if unused, `SHARED_PROFILE`), and the five sanitizer test files per Rulings
- Modify: `.prettierignore` (drop `apps/mobile/ios`), `packages/config/eslint/boundaries.js` (its alternation `(desktop|server|mobile|mobile-native)` is not found by the path scan), `packages/config/test/boundaries.test.ts`, `packages/client/test/mail-html/remote-images.test.ts` (the test name now says desktop and the native app), `pnpm-lock.yaml` (regenerated by `pnpm install`), and any CI or Turborepo entry the scan found

- [ ] **Step 1: Delete** the app and remove the dead exports in the same change. Run `pnpm install` to drop the importer and the Capacitor packages from the lockfile.
- [ ] **Step 2: Rewrite the sanitizer assertions** to `prepareNativeMail` per Rulings, fill in the PR table, and run `pnpm --filter @relay/client test -- mail-html safe-mail-controls prepare-mail-limits`. Expected: PASS.
- [ ] **Step 3: Check** with token-aware patterns:
  - `git grep -nE "(^|[^-[:alnum:]_])apps/mobile([^-[:alnum:]_]|$)|@relay/mobile([^-[:alnum:]_]|$)" -- . ':!docs/superpowers' ':!docs/ARCHITECTURE.md'`. Expected: no output.
  - `grep -nE "^  apps/mobile:$" pnpm-lock.yaml`. Expected: no output.
  - `grep -n "@capacitor/" pnpm-lock.yaml`. Expected: no output.
- [ ] **Step 4: Run** `pnpm install --frozen-lockfile` and `pnpm --filter @relay/config test -- boundaries`. Expected: PASS.
- [ ] **Step 5: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 6: Review and commit** `chore: remove the Capacitor mobile app and the code only it used`

## Task C3: Architecture after step 4, review and PR

**Files:**

- Modify: `docs/ARCHITECTURE.md`:
  - remove `apps/mobile` from the first paragraph, the High-level diagram and the Monorepo layout;
  - delete the section "Mobile (`apps/mobile`)";
  - rewrite the remaining mentions in other sections (`summarySenderOf`, `prepareMail`, the shared rules lists) so they name only desktop and `apps/mobile-native`;
  - in "Mobile native", drop "The React Native successor of `apps/mobile`";
  - add a short "Known limitations" list with the three open follow-ups from Rulings next to the existing reload note.

- [ ] **Step 1: Check** `grep -nE "(^|[^-[:alnum:]_])apps/mobile([^-[:alnum:]_]|$)|@relay/mobile([^-[:alnum:]_]|$)" docs/ARCHITECTURE.md` and `grep -niE "capacitor|both iPhone apps|two mobile apps" docs/ARCHITECTURE.md`. Expected: no output. Then read every match of `grep -ni "mobile" docs/ARCHITECTURE.md` and confirm that none describes two phone apps.
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Review gate** (PR 4a Global Constraints) over the final diff, against this plan's Review Focus. There is no simulator run, because no app code changes; the `apps/mobile-native` Jest suites already ran in Task C2.
- [ ] **Step 4: Commit** `docs: describe the mobile apps after step 4`.
- [ ] **Step 5: Open the PR** `chore: remove the Capacitor mobile app` with the scan output, the moved tests, the sanitizer table and the removed exports. Post one PR comment that lists every rejected review finding with its reason.
