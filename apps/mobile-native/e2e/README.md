# Mobile E2E (Maestro on the iOS simulator)

The flows drive the real app against GreenMail from `docker-compose.test.yml`. Only the `e2e` app variant (bundle id `sk.relay.mobile.e2e`) trusts the GreenMail and STARTTLS test certificates, pinned per port and only for loopback hosts. The production variant (`sk.relay.mobile`) contains no test trust.

## Prerequisites

- Xcode with an iOS simulator, CocoaPods, Node 24 and pnpm.
- A JDK 17 or newer for Maestro. Pick one:
  - `brew install --cask temurin@21` (needs an admin password), or
  - `brew install openjdk@21` (no admin password), then
    `export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`.
- Maestro CLI 2.12.1: `curl -fsSL "https://get.maestro.mobile.dev" | MAESTRO_VERSION=2.12.1 bash`, then put `~/.maestro/bin` on `PATH`. Check with `maestro --version`.
- GreenMail: `pnpm test:infra:up` from the repo root.
- CocoaPods and prebuild need a UTF-8 locale: `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

## Run the flows

`RELAY_APP_VARIANT=e2e` must be set for prebuild, the native build and Metro, because Metro serves the app config that carries the test trust. Pick the core transport with `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, the default, or `in-process`).

```bash
cd apps/mobile-native
export RELAY_APP_VARIANT=e2e EXPO_PUBLIC_RELAY_CORE_RUNTIME=worker RCT_METRO_PORT=8081
UDID=<simulator udid>
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
pnpm prebuild
xcodebuild -workspace ios/RelayE2E.xcworkspace -scheme RelayE2E -configuration Debug \
  -sdk iphonesimulator -destination "id=$UDID" -derivedDataPath ios/build/e2e build
xcrun simctl install "$UDID" ios/build/e2e/Build/Products/Debug-iphonesimulator/RelayE2E.app
pnpm start --port 8081 --clear   # in its own terminal, with the same exports
RELAY_E2E_DEVICE="$UDID" pnpm e2e
```

### Runs in the background, never steals focus

An e2e run must not bring any window to the front or switch the Mac to another Space. Keep the simulator headless and never open the Simulator (or DeviceHub) app:

- Boot, install and launch only with `xcrun simctl` (`boot`, `bootstatus`, `install`, `launch`). Do not run `open -a Simulator`. If something really has to open, use `open -g` so it stays in the background.
- Build with `xcodebuild` and install with `xcrun simctl install` as above, not with `pnpm ios` / `expo run:ios`. Expo's run command opens Simulator.app (DeviceHub on Xcode 27) through `ensureSimulatorAppRunningAsync` and activates it in an interactive terminal, and it has no option to skip that.
- Maestro drives the booted simulator through its XCTest runner and does not need the Simulator window. Start it with `pnpm e2e` (or `maestro test --device <udid>`) against an already booted simulator.
- React Native DevTools: in Debug builds expo-dev-menu opens the dev menu by itself on every launch of a cleared app (its defaults are `EXDevMenuShowsAtLaunch=true` and `EXDevMenuIsOnboardingFinished=false`). The menu's `Open DevTools` button sits where the flows' first tap lands, so the tap went to that button instead of the app. The app then sent `PUT /_expo/debugger` to Expo CLI, which calls Metro's `/open-debugger` and starts a React Native DevTools window that takes the focus. That is also why the first `Pridať IMAP účet` tap used to fail. The e2e variant therefore sets `EXDevMenuShowsAtLaunch: false`, `EXDevMenuIsOnboardingFinished: true` and `EXDevMenuShowFloatingActionButton: false` in its iOS `Info.plist` (`ios.infoPlist` in `app.config.ts`). expo-dev-menu reads its defaults from `Info.plist` first, so they hold after every `clearState`, and the dev menu never opens during a run. The production variant and plain dev builds keep the Expo defaults. A rebuild after `pnpm prebuild` is needed for the change to reach the simulator. The e2e variant also turns LogBox off (`extra.e2eQuietLogs`), so no "Open debugger to view warnings." banner can be tapped either.

Check it while a run is going: `osascript -e 'tell application "System Events" to get name of first process whose frontmost is true'` must keep returning the app you were using, never `Simulator`, `DeviceHub` or `React Native DevTools`.

The app is a development build, so a cleared app opens the dev-client launcher. Every flow therefore opens the bundle through the `exp+relay://expo-development-client` link. The link still passes `disableFab=1`, which hides the dev menu's floating tools button that would otherwise cover `Nový mail` and `Odoslať` in the top right corner. The `EXDevMenuShowFloatingActionButton: false` entry in the e2e `Info.plist` already hides it, so the flag is no longer needed, but it is harmless and stays in the link. `pnpm e2e` passes the Metro URL from `RELAY_E2E_DEV_SERVER` (default `http://localhost:8081`). Set it when Metro runs on another port, or to `none` for a Release build that has the bundle embedded.

Both app variants register the `exp+relay` scheme. Keep only one of them installed on the simulator while the flows run, otherwise the link can open the wrong app (`xcrun simctl uninstall booted sk.relay.mobile`).

`pnpm e2e` refuses to run without `RELAY_APP_VARIANT=e2e`. It creates four fresh GreenMail users through the REST API on port 8086 (a shared user for most flows, a user of its own for `fix-password`, a recipient for the send flows, passed to the flows as `EMAIL2`, and a second account for `accounts`, passed as `SECOND_EMAIL` and `SECOND_PASSWORD`), delivers 3 mails to the shared user over SMTP 3025 and starts three local servers: the STARTTLS test SMTP server on port 3587, an IMAP STARTTLS front on port 3144 that forwards the upgraded session to GreenMail IMAP 3143 (both write their STARTTLS reply in three separate parts) and a loopback web server on port 8095 (`127.0.0.1` and `::1`). Then it runs these flows in order, stops the servers and deletes the users:

1. `flows/fix-password.yaml`: before it the runner delivers `Pred zmenou hesla` to the fix-password user. The flow clears the app state, adds that user's account over IMAPS 3993 and SMTPS 3465 and changes its GreenMail password through the web server (`__greenmail/rotate`: only the fix-password user is deleted and created again with a new password, which closes its IMAP sessions and empties its mailbox, then `Po zmene hesla` is delivered to it). It waits for `Účet ... sa nevie prihlásiť.`, tries a wrong password and then the new one, expects the banner to disappear and `Po zmene hesla` to appear. The shared user is never touched, and the next flow clears the app state again.
2. `flows/add-account-starttls.yaml`: IMAPS 3993 with TLS and SMTP 3587 with STARTTLS, the inbox appears, then the app state is cleared.
3. `flows/add-account-starttls-imap.yaml`: IMAP 3144 with STARTTLS (the split-reply front before GreenMail IMAP 3143) and SMTPS 3465 with TLS, waits for the inbox and for `Vitaj v Relay`, so the first sync ran over the upgraded connection, then the app state is cleared.
4. `flows/add-account-and-sync.yaml`: IMAPS 3993 and SMTPS 3465 with TLS, waits for `Vitaj v Relay` and checks the 3 seeded rows, the IDN sender and the dated mail.
5. `flows/restart-persists.yaml`: stops and relaunches the app without clearing state and expects the same rows without a new login.
6. `flows/inbox-folders.yaml`: before it the runner delivers 205 older bulk mails, appends a mail to a `Sent` folder over IMAP and delivers the fixtures from `e2e/fixtures`. The flow pulls to refresh, switches to `Odoslané` and back, and scrolls to the oldest row, which is only on the second list page (a page has 200 threads).
7. `flows/thread-html.yaml`: opens the hostile mail (no alert, nothing requested), taps its plain link and its `target="_blank"` link (each opens Safari and the web server sees exactly one request), taps its `javascript:` link, its `onclick` element and its `#anchor` link (the thread stays, nothing is requested), opens the newsletter (nothing requested until `Zobraziť obrázky`, then the images and the tracking pixel load and the remote font still does not) and scrolls to its end, and opens the `cid:` mail.
8. `flows/attachment-open.yaml`: opens the PDF and the attachment without an extension in the share sheet.
9. `flows/attachment-large.yaml`: before it the runner delivers `Veľká zmluva v prílohe` with a 20 MB PDF (`velka-zmluva.pdf`, `LARGE_ATTACHMENT_BYTES`). The flow pulls to refresh until the row appears, opens the thread and opens the PDF in the share sheet (it waits up to 3 minutes for the share sheet, because the core reads the part and writes the file in 64 KB chunks).

10. `flows/swipe-actions.yaml`: before it the runner delivers `Porada o rozpočte`. The flow pulls to refresh until the row appears, swipes it right (the toast `Hotovo`, the row leaves), taps `Späť` (the row is back and unread), swipes it left, picks `Zajtra ráno` in the reminder sheet and finds the row under `Pripomenuté`.
11. `flows/reply-archive.yaml`: before it the runner empties the recipient's mailbox and delivers `Otázka k ponuke` from the recipient to the shared user. The flow opens the thread, checks the action bar, taps `Odpovedať`, types, taps `Odoslať` and waits for `Mail odoslaný`; the list is shown, the recipient has received exactly `Re: Otázka k ponuke`, and the thread is under `Archív` and `Odoslané`.
12. `flows/new-mail.yaml`: `Nový mail` to `EMAIL2`, `Odoslať`, `Odosielam mail...`, `Mail odoslaný`, and the recipient has received exactly that mail.
13. `flows/send-undo.yaml`: `Odoslať`, then `Späť` in the send window: the composer shows the text again, after 7 s nothing was received, then the composer is discarded and no `Neodoslaný mail` row is left.
14. `flows/background-send.yaml`: `Odoslať`, then `Home` within the window, 10 s in the background, then the app is brought back without a new launch (`launchApp` with `stopApp: false`): the recipient has received the mail and no unsent row is shown. The send holds the `relay-send` background task (`RelayBackgroundTasks.mm`), and leaving the foreground flushes the window.
15. `flows/interrupted-send.yaml`: `Odoslať`, then `stopApp` within the window and a new launch: the mail is listed under `Neodoslaný mail` and nothing was received; `Otvoriť` and `Odoslať` send it, and the recipient has received exactly one mail.
16. `flows/tasks.yaml`: before it the runner delivers `Podpis zmluvy`. The flow pulls to refresh until the row appears, opens the thread, taps `Pridať úlohu`, picks `Vysoká` and taps `Pridať` (the toast `Úloha pridaná`, the sheet closes). The `Úlohy` tab lists the thread under `Vysoká`; its check button (`Dokončiť úlohy: ...`) shows the toast `Hotovo` and the row leaves, `Späť` brings it back under `Vysoká`. Completion and `Späť` are optimistic, so the flow proves both were stored: after the toast is gone it relaunches the app and finds the row under `Vysoká` again, completes it once more, waits until the `Hotovo` toast is gone (the undo window has closed), relaunches and sees `Žiadne úlohy.` without the row. The thread is then in `Hotovo` without an open task.
17. `flows/accounts.yaml`: before it the runner delivers `Pozdrav z druhého účtu` to the second account's user. The flow first opens `Hotovo`, where `tasks` left `Podpis zmluvy`, opens it and taps `Vrátiť do Doručenej pošty` (Úlohy lists only threads in the inbox), then adds a `Vysoká` task to it in `Doručená pošta` (`subflows/add-task.yaml`). Then it opens the account picker from the `Účet: ...` control, taps `Spravovať účty` (Účty replaces the picker sheet), taps `Pridať IMAP účet` and adds the second account (`subflows/add-imap-account.yaml` starts from Welcome or from Účty), and the form returns to Účty with both accounts listed. In `Všetky účty` the Pošta tab shows the second account's mail next to the shared one, the flow opens `Pozdrav z druhého účtu` and adds a `Stredná` task to it, the Úlohy tab lists `Podpis zmluvy` under `Vysoká` and `Pozdrav z druhého účtu` under `Stredná`, and Hľadať finds `Pozdrav z druhého`. From Hľadať it opens Účty again, taps `Odobrať` for the second account and confirms `Odobrať účet ...?`: the account leaves Účty, the open search shows `Nič sme nenašli`, Úlohy keeps `Podpis zmluvy` under `Vysoká` without the second account's task or the `Stredná` section (`subflows/assert-shared-task-only.yaml`), and Pošta no longer shows its mail. After a relaunch Pošta still has the shared mail and not the second one, Úlohy is checked again the same way, and Účty lists only the shared account. The flow runs before `search`, which clears the app state.
18. `flows/search.yaml`: before it the runner appends `Starý kalamár z povaly` to the shared user's `INBOX` over IMAP with an internal date and a `Date` header 400 days old. The flow clears the app state and adds the shared account again, so the old mail is outside the 30 day initial window of that first sync, and the e2e variant holds the history backfill for an hour (`e2eHoldHistory` in `app.config.ts`), so the phone never syncs it on its own. Before it opens `Hľadať` it scrolls Pošta until `Vitaj v Relay` is listed, so that mail is already stored on the phone. In `Hľadať` the flow types `Vitaj v Relay` and sees the result, waits until the server search is no longer pending and asserts the result is not listed under `Staršia pošta na serveri`, so it is a local result. Then it clears the search, types `kalamár`, sees `Nič sme nenašli` for the phone's database and then the old mail exactly once under `Staršia pošta na serveri`, and opens it with its text. Both queries are typed with a leading space. Maestro's iOS driver types the first character alone and waits about a second before the rest, so a lone `V` or `k` would settle as a query, its server search would find the old mail and store it on the phone, and the full query would then list it as a local result. A lone space trims to an empty query, so no search starts before the whole text is in.

19. `flows/gmail-token-redirect.yaml`: the runner starts the Gmail fixture (below). The flow clears the app state, sets the stub's token behavior to `redirect` through `e2e/scripts/google-stub.js`, opens `Pridať IMAP účet`, types the Gmail address, checks the Gmail hint (`Pri IMAP použi heslo aplikácie.` and `Prihlásiť sa cez Google`) and taps `Prihlásiť sa cez Google`. The sheet follows the stub, the token endpoint answers 307 to `/sink`, and the form shows `Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.`. The stub reports exactly one token request and one redirect served (so the POST reached the stub and got the 307), no request to `/sink` (`RelayTokenPost` did not follow the redirect) and no grant, and after leaving the form and relaunching the app Welcome is shown, so no account was created.
20. `flows/gmail-sign-in.yaml`: before it the runner empties the recipient's mailbox and starts the Gmail fixture. The flow clears the app state, taps `Prihlásiť sa cez Google` on Welcome, the sheet follows the stub and closes, the inbox shows the seeded subject and Účty lists the Gmail address. It sends a mail to `EMAIL2` over `smtp.gmail.com` (routed to GreenMail SMTPS 3465 with XOAUTH2) and `assert-received` confirms it. Then it waits 20 s (the 75 s token expiry minus the 60 s refresh skew), reads the stub's refresh grant count, relaunches the app, waits for the inbox and expects exactly one more `refresh_token` grant, one `authorization_code` grant and no request to `/sink`.
21. `flows/gmail-relogin.yaml`: the runner starts the Gmail fixture. The flow clears the app state and signs in on Welcome, waits for the seeded subject, sets the stub's refresh answer to `reject` (`invalid_grant`) through `google-stub.js` and waits 20 s, so the access token is inside the refresh skew. Pull to refresh then needs a refresh that Google rejects: the banner shows `Účet ... sa nevie prihlásiť.` with `Prihlásiť sa znova` and no `Opraviť heslo`, and Účty lists the account with `Účet sa nevie prihlásiť`. Back in Pošta the flow sets the refresh answer to `approve` and taps `Prihlásiť sa znova`: the sheet follows the stub, the banner disappears, the inbox still shows the seeded subject, and the stub reports two `authorization_code` grants (the sign-in and the re-sign-in) and no request to `/sink`.

The Gmail fixture (`e2e/support/gmail-flow.ts`) is set up before each Gmail flow and torn down in the `finally` of that flow run, so the shared IMAP flows keep their state: it creates the GreenMail user `gmail-e2e-<random>@gmail.com`, delivers `Pozdrav z Gmailu <random>` to it and starts `startGoogleSignInStub` (`@relay/config/test-infra`) on `127.0.0.1:8096` with `control: true` and a 75 s token expiry. The stub issues the user's GreenMail password as the access token, which GreenMail accepts for XOAUTH2. The flows get `GMAIL_EMAIL`, `GMAIL_SUBJECT` and `GOOGLE_STUB`. The e2e variant points the app at the stub (`extra.e2eGoogle`, the test client ID `000000000000-relaye2e.apps.googleusercontent.com`) and routes `imap.gmail.com:993` and `smtp.gmail.com:465` to GreenMail 3993 and 3465 (`extra.e2eRoutes`), both honoured only by the e2e bundle id. `google-stub.js` reads the stub's `/control` route (grant counts, token requests, redirects served, `/sink` requests, token and refresh behavior; an answer whose token behavior is not `answer` or `redirect`, or whose refresh behavior is not `approve`, `reject` or `echo`, counts as no answer), sets the token behavior with `TOKEN` and the refresh answer (`approve`, `reject` or `echo`) with `REFRESH`, and with `REFRESHES` polls until that many refresh grants arrived (at most 45 s). The e2e variant asks for an ephemeral sign-in session; on the iOS 27 simulator no permission alert appears, and `subflows/google-sheet.yaml` would tap `Continue` if one did.

Before each send flow (11 to 15) the runner empties the recipient's mailbox by deleting and creating the recipient again with the same password, so every flow asserts its own count. The flows read it with `e2e/scripts/count-received.js` from the web server's `__greenmail/received` route, which answers `{ "ok": true, "count": n, "lastSubject": "..." }` for the recipient's inbox, or `{ "ok": false, "error": "..." }` when GreenMail cannot be reached or does not list the inbox (the GreenMail answer is checked with zod, the script checks the shape of the route's answer). A failed query sets `output.received.error`, which the `assert-received` subflow asserts first and the script logs, so it never reads as a wrong count. `e2e/scripts/wait-ms.js` waits in the flows that must let time pass (Maestro has no sleep): it asks the web server for pages with `?delay=` of at most 5 s each.

If the measured `ATTACHMENT_OPEN_LIMIT_BYTES` in `src/platform/attachment-opener.ts` ends up below 20 MB, set `LARGE_EXPECT: too-large` in the `env` header of `flows/attachment-large.yaml`. The flow then expects `Príloha je príliš veľká na otvorenie v telefóne (viac ako ...).` under the attachment instead of the share sheet.

Links and remote resources in the fixtures point at `127.0.0.1:8095` (trackers, images, links) and `localhost:8095` (the remote font), and the flows read the request counts from the web server with `runScript` (`e2e/scripts`). Each flow writes its Maestro output, including its screenshots under `takeScreenshot/`, to a folder named after the flow in `RELAY_E2E_SCREENSHOTS` (default: `relay-e2e-screenshots` in the system temp folder).

## Seed large mailboxes for measurements

`e2e/support/large-mails.ts` builds large mails while it sends them: the attachment is generated and base64 encoded in 57 KB chunks and streamed to GreenMail SMTP 3025, so a 20 MB attachment never sits in Node memory as one string. The same helpers have a CLI for seeding a mailbox by hand. Create the user first (`curl -X POST -H 'Content-Type: application/json' -d '{"email":"m@relay.test","login":"m@relay.test","password":"pw"}' http://127.0.0.1:8086/api/user`), then:

```bash
cd apps/mobile-native
pnpm exec tsx e2e/support/large-mails-cli.ts attachment m@relay.test pw 20000000
pnpm exec tsx e2e/support/large-mails-cli.ts unmatched m@relay.test pw 20000000
pnpm exec tsx e2e/support/large-mails-cli.ts mails m@relay.test pw 20000000 30
pnpm exec tsx e2e/support/large-mails-cli.ts plain m@relay.test pw 440
```

- `attachment`: one mail `Veľká zmluva v prílohe` with a valid PDF of exactly `<bytes>` bytes (`deliverLargeAttachmentMail`). It opens by its MIME section.
- `unmatched`: one mail `Stránka bez zhody časti` with `velka-stranka.html` of `<bytes>` bytes (`deliverUnmatchedAttachmentMail`). The part is `text/x-amp-html` without a `Content-Disposition`: the summary lists it as an attachment, but the engine's part pick never reads inline text parts by section (imapflow would convert their charset), so the open goes through the bounded source read and the mailparser extraction (the source fallback).
- `mails`: `<count>` mails `Veľká správa 001`, ... each with a PDF of `<bytes>` bytes (`deliverLargeMails`).
- `plain`: `<count>` small text mails `Bežná správa 001`, ... (`deliverPlainMails`).

`<bytes>` is the decoded attachment size. The message source is about 1.37 times larger (base64 with line breaks), so a mail of about 900 KB, just under the 1 MB live sync source cap, needs an attachment of 655 000 bytes (897 100 bytes of source). GreenMail keeps every message in its JVM heap (the image starts Java without `-Xmx`, so the heap is a quarter of the Docker memory): 30 mails with 20 MB attachments are about 820 MB of source.

With more than one booted simulator, pass the target with `RELAY_E2E_DEVICE=<udid>`.

For the other transport, restart Metro with `EXPO_PUBLIC_RELAY_CORE_RUNTIME=in-process` (for example `pnpm start --clear`) and run `pnpm e2e` again.

## Production variant rejects the test certificate

Stop the e2e Metro server first (Ctrl+C in its terminal, or `lsof -ti tcp:8081 | xargs kill`), so `pnpm ios` does not reuse a server that still serves the e2e config. The app also ignores the e2e trust unless its native bundle identifier is `sk.relay.mobile.e2e`.

```bash
cd apps/mobile-native
unset RELAY_APP_VARIANT
xcrun simctl uninstall booted sk.relay.mobile.e2e
pnpm prebuild
pnpm ios --device "iPhone 17e"
maestro test -e EMAIL=relay@relay.test -e PASSWORD=relay-secret \
  -e DEV_SERVER=http://localhost:8081 e2e/production-flows
```

The flow fills IMAPS 3993 and SMTPS 3465 with TLS on `localhost`, scrolls to the connection problems and expects `Certifikát servera nie je dôveryhodný.` while the form stays open. Use `-e DEV_SERVER=none` for a Release build.
