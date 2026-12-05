# Mobile React Native, PR 3 infra: GreenMail authentication on - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the test GreenMail check passwords, fix every suite that relied on GreenMail accepting any login, and drop the IMAP password gate that PR 2b added only to work around it.

**Architecture:** `docker-compose.test.yml` passes `-Dgreenmail.auth.disabled=false`, and GreenMail 2.1.15 treats the presence of the property as "disabled", so every login succeeds and unknown users are created on login. Removing the property turns authentication on. Suites that log in as users they never created then fail and must create their user through the GreenMail REST API with the existing helpers. With real authentication, the mobile password tests and the `fix-password` Maestro flow rotate the password through the REST API instead of the TLS proxy in `apps/mobile-native/test/support/imap-password-gate.ts`, so the proxy, its E2E port 3994 and its pinned test certificate entry go away.

**Tech Stack:** GreenMail 2.1.15 (REST API on 8086), Vitest, Jest (jest-expo) in `apps/mobile-native`, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Overenie": GreenMail for every E2E check, test certificates only in the `e2e` variant). The PR 2b body (#160, "Known limitations") and the PR 2b deferred list record the defect.

This is a separate infra PR, not part of PR 3a: it changes shared test infrastructure used by desktop, server, mail-core and mobile suites. It is independent of the PR 3a/3b/3c code and should merge before PR 3a, so that PR 3b and PR 3c tests (wrong password, second account) run against real authentication.

## Global Constraints

- Production code does not change. Only `docker-compose.test.yml`, test files, test support, the E2E runner, flows, scripts and support under `apps/mobile-native/e2e`, `apps/mobile-native/e2e/README.md` (Task G2 removes the gate instructions from it), the `e2e` app variant configuration and `docs/ARCHITECTURE.md` change.
- Test assertions keep their meaning. A suite that logged in as a user it never created now creates that user through an existing REST helper (`createGreenMailAccount` from `@relay/local-runtime/testing`, `createGreenMailUser` from `packages/mail-core/test/support/greenmail.ts`, `createGreenMailMailbox` in `apps/mobile-native/test/support/greenmail-mailbox.ts`), and deletes it afterwards where the helper offers it. The preconfigured `relay@relay.test` / `relay-secret` user from `-Dgreenmail.users` stays and keeps working.
- Never `throw` in tests; use `expect`. Never make network requests to third parties.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` after `pnpm test:infra:down && pnpm test:infra:up` (the old container keeps the old options until it is recreated). No production builds.
- Branch `chore/greenmail-auth` from `main`. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Review Focus

- A suite that passes only because a previous suite created the user (order dependence across Turborepo packages running against one GreenMail): each suite creates its own user, so `pnpm --filter <pkg> test -- <file>` passes alone (Task G1 Step 4 runs each touched suite alone).
- A developer keeps an old GreenMail container running: the suites fail with login errors that look like product bugs; `test:infra:up` alone does not recreate the container (Task G1 documents `pnpm test:infra:down && pnpm test:infra:up` in the commit body and in `docs/ARCHITECTURE.md` "Tooling").
- A wrong password must now be refused by GreenMail itself, not by a test proxy (Task G1 `rejects a wrong password`, Task G2 `fixes the password from the account error banner`).
- The production app variant must still carry no test trust, and the e2e variant must lose exactly the 3994 pin (Task G2 `pins only the GreenMail and STARTTLS test ports`).

---

## Task G1: Turn GreenMail authentication on and fix the suites

**Files:**

- Modify: `docker-compose.test.yml` (remove the line `-Dgreenmail.auth.disabled=false`; keep `-Dgreenmail.setup.test.all`, `-Dgreenmail.hostname=0.0.0.0`, `-Dgreenmail.users.login=email`, `-Dgreenmail.users=relay:relay-secret@relay.test`)
- Modify: every suite found failing in Step 2 (known candidates from reading the code: `packages/mail-core/test/greenmail.test.ts` and `apps/mobile-native/src/features/accounts/__tests__/add-account.greenmail.test.tsx` use the preconfigured user and should keep passing; any suite that logs in with a generated address without a REST `POST /api/user` must create it)
- Modify: `docs/ARCHITECTURE.md` ("Tooling": GreenMail checks passwords; recreate the container after changing its options)
- Test: `packages/mail-core/test/greenmail.test.ts`, `packages/config/test/test-infra.test.ts`

- [ ] **Step 1: Write the failing tests**
  - `greenmail.test.ts`, `rejects a wrong password`: an `ImapFlow` client for `greenmail.host`/`greenmail.imapPort` (from `@relay/config/test-infra`) with `greenmail.user.login` and password `wrong-password` rejects on `connect()`, and the error has `authenticationFailed === true`.
  - `greenmail.test.ts`, `rejects a user that was never created`: a login as `never-created-<random>@relay.test` with any password rejects with `authenticationFailed === true`.
  - `test-infra.test.ts`, `keeps GreenMail authentication on`: the text of `docker-compose.test.yml` (read with `node:fs` relative to the repository root) does not contain `greenmail.auth.disabled`.
- [ ] **Step 2: Run** `pnpm test:infra:down && pnpm test:infra:up`, then `pnpm --filter @relay/mail-core test -- greenmail` and `pnpm --filter @relay/config test -- test-infra`. Expected: FAIL on the old compose file (both GreenMail tests resolve, the compose test finds the property).
- [ ] **Step 3: Remove the property**, recreate the container (`pnpm test:infra:down && pnpm test:infra:up`) and run `pnpm test`. For each failing suite, create the user it logs in as with the package's REST helper in `beforeAll`/`beforeEach` (and delete it in `afterAll` where the helper returns a remover). Do not change what any test asserts.
- [ ] **Step 4: Run** `pnpm test` and each touched suite alone (`pnpm --filter <package> test -- <file>`). Expected: PASS.
- [ ] **Step 5: Commit** `test: turn GreenMail authentication on` (body: recreate the container with `pnpm test:infra:down && pnpm test:infra:up`).

## Task G2: Drop the IMAP password gate

**Files:**

- Delete: `apps/mobile-native/test/support/imap-password-gate.ts`, `apps/mobile-native/e2e/scripts/rotate-password.js` (replaced below)
- Create: `apps/mobile-native/test/support/greenmail-password.ts`, `apps/mobile-native/e2e/scripts/rotate-greenmail-password.js`
- Modify: `apps/mobile-native/src/features/accounts/__tests__/fix-password.greenmail.test.tsx`, `apps/mobile-native/e2e/support/e2e-servers.ts` (no gate, no `PASSWORD_GATE_PORT`, `gate/rotate` route replaced by `greenmail/rotate`), `apps/mobile-native/e2e/run-e2e.ts` (no `GATE_PORT` in `flowEnv`), `apps/mobile-native/e2e/flows/fix-password.yaml` (IMAP port `3993`, rotation through the new script), `apps/mobile-native/e2e/support/__tests__/e2e-startup.test.ts`, `apps/mobile-native/app.config.ts` (remove the 3994 entry from `e2eTrust`), `apps/mobile-native/src/app/__tests__/app-config.test.ts`, `apps/mobile-native/e2e/README.md`, `docs/ARCHITECTURE.md` ("Mobile native": app variants and tests no longer mention the gate or 3994)

**Interfaces:**

- Produces: `rotateGreenMailPassword(account: GreenMailAccount, nextPassword: string): Promise<GreenMailAccount>` in `test/support/greenmail-password.ts`: `DELETE /api/user/{email}`, then `POST /api/user` with the same email and login and the new password, using `greenmail.apiUrl`. GreenMail drops the mailbox with the user, so callers deliver again what they assert on.
- The `greenmail/rotate` loopback route (served by `startE2eServers` on `LOOPBACK_WEB_PORT`) does the same for the fix-password user only and answers 204; `rotate-greenmail-password.js` calls it from Maestro `runScript` and sets `output.rotated`.
- Every E2E run starts from the initial passwords (as merged in #161): `run-e2e.ts` creates two GreenMail users through the REST API at the start of each run (`withGreenMailUser` -> `createGreenMailUser` in `e2e/support/greenmail-user.ts`, a random address and a random initial password each), the shared user that every other flow uses and a separate fix-password user. The route rotates only the fix-password user, and both users are deleted when the run ends. A second run, for example the second runtime mode in Step 4, therefore never sees a password that an earlier run rotated, and no reset step is needed.

- [ ] **Step 1: Rewrite the failing tests**
  - `fix-password.greenmail.test.tsx`, `fixes the password from the account error banner`: add the account against GreenMail IMAPS 3993 directly (no gate), `rotateGreenMailPassword(account, 'next-secret')`, deliver one mail with subject `Po zmene hesla`, `syncNow`; the banner `Účet {email} sa nevie prihlásiť.` appears; a wrong password shows `Prihlásenie zlyhalo. Skontroluj e-mail a heslo.` (the existing text from `packages/client/src/accounts/connection-problem.ts`) and the memory platform's secret store still holds the old password; `next-secret` clears the banner after the sync and the inbox lists `Po zmene hesla`.
  - `app-config.test.ts`, `pins only the GreenMail and STARTTLS test ports` (replaces the 3994 expectation in `e2e configuration pins the test certificates`): the e2e variant's `extra.e2eTrust` ports equal `[3993, 3465, 3587]`; the production variant has no `e2eTrust`.
  - `e2e-startup.test.ts`: the startup test no longer expects a listener on 3994 and expects `greenmail/rotate` to answer 204 and the old password to fail an IMAP login afterwards.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- fix-password app-config e2e-startup`. Expected: FAIL.
- [ ] **Step 3: Implement** the helper and the route, remove the gate and the pin.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`, then on the simulator (Debug, `RELAY_APP_VARIANT=e2e`, prebuild again because `app.config.ts` changed) `pnpm --filter @relay/mobile-native e2e` once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`). Expected: all 7 flows PASS in both modes, `fix-password` included. The second run confirms the fresh users: `fix-password` runs first and adds its account with `FIX_PASSWORD`, the initial password of the user created for that run, and must see the inbox before it rotates; `add-account-and-sync` logs in as the shared user with `PASSWORD`.
- [ ] **Step 5: Commit** `test(mobile-native): rotate the GreenMail password instead of a password gate`
- [ ] **Step 6: Run** `coderabbit review --agent --base main` (fallback `codex review -c model="gpt-6.2-sol"`), fix valid findings, and **open PR** `test: turn GreenMail authentication on` listing the suites that now create their users and the simulator results.
