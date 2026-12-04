# Mobile React Native, PR 2b: inbox list and thread - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On top of PR 2a, give `apps/mobile-native` the real inbox (folders, accounts, paging, sync status, account error with password fix) and the thread screen (messages, safe HTML in a WebView, links in the system browser, remote images only after consent, inline `cid:` images, opening received attachments), verified on the iOS simulator against GreenMail in both core modes.

**Architecture:** The pure mobile rules and the mail HTML preparation that `apps/mobile` (Capacitor) owns today move into `@relay/client`, so both mobile apps share them. HTML preparation needs `DOMParser`, so it runs in the worker: a new mobile request `mail.page` on the mobile-core channel loads the body through `services.bodies.get`, sanitizes it with the shared pipeline over linkedom, inlines `cid:` images as `data:` URLs within caps (read through a bounded attachment read), and returns a finished page with its own native CSP, or the body's `offline`/`gone`/plain-text state. The RN side only renders that page in a `react-native-webview` whose JavaScript runs nothing but one app-injected measurement script; every navigation after the initial document is cancelled and only `http`, `https` and `mailto` are handed to the system. Attachments open through an `AttachmentOpener` port: bytes come from `local.attachments.content` with a decoded size limit the core enforces before base64, are written to the app cache with expo-file-system and handed to the iOS share sheet with expo-sharing.

**Tech Stack:** Everything from PR 2a, plus react-native-webview 14.0.1 (the Expo SDK 58 bundled version), expo-sharing 58.0.23, linkedom 0.18.15 (worker DOM and Vitest parity suite). Tests: Vitest in packages, Jest + React Native Testing Library in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Obrazovky", "Obmedzenia", "Overenie", "Poradie práce" item 2 as updated by PR 2a Task 1) and `docs/superpowers/specs/2026-11-30-mobile-app-design.md` ("Obrazovky a správanie": list row content, folder and account pickers, cursor paging, thread with the last message open and older collapsed, mark read, HTML protection, links in the system browser, 44 pt targets, VoiceOver, list states). Depends on `docs/superpowers/plans/2026-12-03-mobile-react-native-pr2a-app-foundation.md` being merged; its Rulings apply.

## Global Constraints

- All PR 2a Global Constraints and Rulings apply (desktop unchanged, boundaries, no throws out of the worker, strict TypeScript, no comments, small files, zod at every boundary, real collaborators in tests, Slovak copy without em or en dashes, iOS only, no production desktop build).
- `apps/mobile` (Capacitor) keeps working: its tests pass with unchanged assertions after its modules move into `@relay/client`; only import paths change. No re-export shims left behind. Its sanitizer gains explicit removal of `on*` attributes (Task B1); that is the only behavior change and it is invisible there because its mail iframe is already sandboxed without scripts. Desktop does not use this sanitizer (only `apps/mobile` references `cleanMailBody`); desktop's shared `buildMailDocument` and `mailCsp` keep their output byte-identical.
- Mail HTML is never trusted: the WebView gets only pages produced by the shared sanitizer; the native page CSP (`nativeMailCsp`) keeps `script-src 'none'` and `font-src data:` even after image consent; remote images load only after the user taps `Zobraziť obrázky`; JavaScript runs only through our `injectedJavaScript` (a WKUserScript, not blocked by the page CSP); every navigation after the initial document leaves the WebView.
- Caps: HTML over `MAX_HTML_LENGTH` (5 000 000 characters) shows the failed state; at most 10 inline `cid:` images per message, each at most 2 MB and 8 MB in total, only `image/png`, `image/jpeg`, `image/gif`, `image/webp`; attachments over 25 MB are not opened. Byte caps are checked on the decoded bytes inside the core before base64 encoding or channel transfer, never only on metadata.
- Out of scope: swipe actions, reminders, compose and reply, search, tasks, light theme, Android, Gmail (PR 4).
- Branch `feat/mobile-native-inbox-thread` from `main` after PR 2a is merged. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Review Focus

- A malicious HTML mail (scripts, `on*` handlers, `javascript:` links, `<meta http-equiv="refresh">`, forms, `<iframe>`, `<object>`, SVG with script, CSS `url()` to a tracker): nothing runs, nothing loads, and tapping a link opens only `http`, `https` or `mailto` in the system browser, never inside the WebView, including `target="_blank"` links (Task B1 `sanitizes the hostile corpus the same under linkedom and jsdom`, `strips event handler attributes`, Task B6 `opens allowed links in the system browser and blocks the rest`, `routes new-window requests through the same check`, Task B8 device check with the hostile fixture mail).
- A newsletter with remote images, tracking pixels and remote web fonts: no remote request before consent; after `Zobraziť obrázky` images load for that message only and fonts still do not (Task B1 `keeps remote fonts blocked after image consent`, Task B3 `builds a blocked page until remote images are allowed`, Task B6 `shows remote images only after consent`).
- Inline `cid:` images that are oversized (including a part larger than its metadata says), over the count cap, of a disallowed type (`image/svg+xml`) or missing from the message: the page still renders, those images stay as blocked placeholders, and the worker never throws (Task B1 `inlineCidImages respects the caps and skips missing parts`, Task B3 `skips an svg cid image and a missing part`, `skips a cid part whose payload exceeds its advertised size`).
- A message whose body is not stored offline or is gone from the server: the thread shows the matching Slovak notice instead of an empty or failed page (Task B3 `passes offline and gone through`).
- An attachment over 25 MB (by metadata or by its real payload) or one whose message was deleted on the server: a clear Slovak message, no crash, no partial file left in the cache, and the oversized payload is never base64-encoded or sent over the channel; a filename like `../../evil.sh` stays inside the cache folder (Task B2 `rejects a payload larger than the limit even when the metadata is small`, Task B7 `refuses an attachment whose payload exceeds the limit despite small metadata`, `reports a missing attachment and leaves no file`, `keeps a hostile filename inside the cache`).
- The account password changes on the server: the inbox shows `Účet ... sa nevie prihlásiť` with `Opraviť heslo`, a wrong new password shows the login problem and keeps the old one, and the right one clears the banner after the next sync (Task B5 `fixes the password from the account error banner`).

---

## Task B1: Share mobile rules and mail HTML preparation in @relay/client

**Files:**

- Move (`git mv`) into `packages/client/src/mobile/`: `apps/mobile/src/mail/mail-list-params.ts`, `row-time.ts`, `thread-subject.ts`, the pure part of `account-display.ts` (`ALL_ACCOUNTS_LABEL`, `accountLabel`; `accountLike` stays in `apps/mobile` because it returns the `@relay/ui` type and `@relay/client` does not depend on `@relay/ui`), the label part of `mail-views.ts` (as `mail-view-labels.ts`, without `@relay/ui` icons, which stay in `apps/mobile/src/mail/mail-views.ts`), `apps/mobile/src/thread/message-people.ts`, the pure part of `own-emails.ts` (`emailKey`, `isOwnAddress`, `isOwnMessage`), `text-links.ts`, `text-paragraphs.ts`, `thread-meta.ts`; the `MailView` type moves out of `apps/mobile/src/state/mobile-ui-store.ts` into `packages/client/src/mobile/mail-view.ts`
- Create: `packages/client/src/mobile/summary-sender.ts` (the `senderOf` rule extracted from `apps/mobile/src/mail/use-row-content.ts`, which then imports it)
- Move (`git mv`) into `packages/client/src/mail-html/`: `apps/mobile/src/thread/safe-mail-html.ts`, `clean-mail-body.ts`, `mail-rules.ts`, `editable-css.ts`, `mail-page.ts`, `prepare-mail.ts`, and `apps/mobile/src/platform/external-url.ts` (the sanitizer imports it; `CapacitorMobilePlatform.ts` then imports it from `@relay/client/mail-html`). `mail-palette-tokens.ts` stays in `apps/mobile`: it names the Capacitor theme's CSS variables.
- Move (`git mv`) into `packages/client/src/data/hooks/`: `apps/mobile/src/thread/use-thread-load.ts`, `use-mark-read.ts` (takes `onError: (message: string) => void` instead of importing the toast store), and `useOwnEmails` (from `own-emails.ts`)
- Move tests: `apps/mobile/test/safe-mail-html.test.ts`, `safe-mail-links.test.ts`, `safe-mail-controls.test.ts`, `prepare-mail-limits.test.ts`, `message-people.test.ts`, `mail-list-params.test.ts`, `test/support/mail-document.ts` -> `packages/client/test/` (same relative layout). `csp.test.ts` and `built-page.test.ts` stay in `apps/mobile`: they test the Capacitor app's own `mobile-csp.ts` and its Vite build.
- Create: `packages/client/src/mail-html/dom-constants.ts`, `src/mail-html/install-mail-dom.ts`, `src/mail-html/native-mail-csp.ts`, `src/mail-html/native-mail-page.ts`, `src/mail-html/resolve-mail-palette.ts`, `src/mail-html/inline-cid-images.ts`, `src/mail-html/mail-frame-script.ts`, `packages/client/test/support/hostile-mail-corpus.ts`
- Modify: `packages/client/src/mobile.ts` (new entry `"./mobile"`), `src/mail-html.ts`, `src/react.ts`, `src/mail-html/html-mail.ts` (optional `csp` in `MailDocumentOptions`), `src/mail-html/read-mail-palette.ts` (uses `resolveMailPalette`), `src/mail-html/clean-mail-body.ts` (after the move: DOM constants and `on*` removal), `packages/client/package.json` (dependency linkedom 0.18.15, used by `installMailDom`), all `apps/mobile` import sites
- Test: `packages/client/test/mail-html/linkedom-parity.test.ts`, `test/mail-html/event-handlers.test.ts`, `test/mail-html/native-mail-csp.test.ts`, `test/mail-html/inline-cid-images.test.ts`, `test/mail-html/mail-frame-script.test.ts`, `test/mobile/summary-sender.test.ts`

**Interfaces:**

- Produces:
  - `@relay/client/mobile`: `MailView`, `MAIL_VIEWS`, `MAIL_VIEW_LABELS`, `mailListParams` (`MailListInput` keeps its required `splitId: SplitId | null`), `scopeParams`, `rowTimeOf(thread, view, now)`, `subjectOf`, `subjectWithKeyOf`, `ALL_ACCOUNTS_LABEL`, `accountLabel`, `senderLabel(message: Message, ownEmails)` and `recipientsLabel` (thread messages), `emailKey`, `isOwnAddress`, `isOwnMessage`, `textParts`, `paragraphsOf`, `messageCountLabel`, `stateLabel` (moved unchanged), plus `summarySenderOf(thread: ThreadSummary): string` (`jiraActorOf(thread) ?? participants[0].name ?? participants[0].email ?? 'Neznámy'`, the list-row rule).
  - `@relay/client/mail-html`: `safeMailHtml`, `hasVisibleContent`, `prepareMail(rawHtml, palette: MailPalette)`, `PreparedMail`, `ReadyMail`, `MAX_HTML_LENGTH`, `buildMailPage`, `isExternalUrl` (moved unchanged), plus:
    - `SHOW_COMMENT = 0x80`, `TEXT_NODE = 3` (`dom-constants.ts`, the DOM specification values). `clean-mail-body.ts` uses them instead of the `NodeFilter`/`Node` globals, so the sanitizer's only DOM global is `DOMParser`.
    - `installMailDom(target: object = globalThis): void`: sets `DOMParser` from linkedom when the target has none. It is the one function both the worker entry and the in-process composition call, and the tests below call it too, so tests run with exactly the worker's DOM globals.
    - `cleanMailBody` removes every attribute whose name starts with `on` (case-insensitive) before the existing attribute rules, so a script-capable renderer never receives a handler even if a CSP were missing.
    - `MailDocumentOptions.csp?: (allowRemote: boolean) => string` (default `mailCsp`, so desktop and Capacitor output is unchanged). `nativeMailCsp(allowRemote: boolean): string`: `mailCsp` with `font-src data:` regardless of `allowRemote` (the Capacitor page blocks remote fonts through its outer CSP, which srcdoc frames inherit; the RN WebView has no outer page). `buildNativeMailPage(html: SafeMailHtml, options: { allowRemote: boolean; look: MailLook }): string` = `buildMailPage` with `csp: nativeMailCsp`.
    - `resolveMailPalette(colors: MailColors): MailPalette` (the tail of `readMailPalette`: `MAIL_PAPER` when a color does not parse, otherwise the colors with `scheme` from `isDarkSurface`); `readMailPalette` calls it, unchanged behavior.
    - `interface CidImage { readonly contentType: string; readonly base64: string }`, `interface CidCaps { readonly maxImages: number; readonly maxBytesEach: number; readonly maxBytesTotal: number }`, `MOBILE_CID_CAPS = { maxImages: 10, maxBytesEach: 2_000_000, maxBytesTotal: 8_000_000 }`, `CID_IMAGE_TYPES`.
    - `inlineCidImages(html: SafeMailHtml, images: ReadonlyMap<string, CidImage>, caps: CidCaps): { html: SafeMailHtml; inlined: number; skipped: number }`: replaces `src="cid:<id>"` (case-insensitive, angle brackets stripped) with `data:<type>;base64,<data>` only for allowed types within caps (decoded size computed from the base64 length); others keep the `cid:` source, which the WebView cannot load and the blocked-image styling shows as a placeholder. It parses with `DOMParser` and never throws (failure returns the input with `inlined: 0`).
    - `MAIL_FRAME_SCRIPT: string`: a string constant (Hermes `Function.prototype.toString` returns no source, so it cannot be built from a function) that measures `document.documentElement.scrollHeight` after load, on image load and on `ResizeObserver`, fits wide mail with the existing `fit-mail-width` rules, and posts `{"type":"height","value":<px>}` through `window.ReactNativeWebView.postMessage`. It never navigates and never reads mail content beyond layout.
  - `@relay/client/react`: `useThreadLoad`, `useMarkRead(threadId, refreshed, onError)`, `useOwnEmails`.
- Consumed by: Task B3 (worker), Tasks B4 and B6 (screens), `apps/mobile`.

- [ ] **Step 1: Write failing tests**
  - `linkedom-parity.test.ts` (`// @vitest-environment node`, so no jsdom globals exist; `installMailDom(globalThis)` in `beforeAll` with `vi.stubGlobal` cleanup, which is the worker's DOM setup): `sanitizes the hostile corpus the same under linkedom and jsdom`: for every entry of `hostile-mail-corpus.ts` (script tag, `onerror` image, `onclick` link, `ONLOAD` body, `javascript:` and `data:text/html` links, meta refresh, form with `action`, iframe, object, embed, SVG with `<script>` and `onload`, CSS `url(https://tracker)` in a style attribute and in `<style>`, `<base href>`, `srcset` with remote URLs, a 1x1 tracking pixel, an HTML comment), `safeMailHtml(input)` under linkedom equals the stored jsdom result; parsing the output (linkedom) finds no element with an attribute name matching `/^on/i`, no `script`, `iframe`, `object`, `form` or `meta[http-equiv]` element, no comment node and no `href` starting with `javascript:` or `data:`; and `prepareMail` of the moved fixtures with `MAIL_PAPER` gives the same `status`, `remote` and `blockedPage` under both.
  - `event-handlers.test.ts` (jsdom, the Capacitor environment): `strips event handler attributes`: `safeMailHtml('<img src="x" onerror="a()"><a href="https://a.example" OnClick="b()">x</a><svg onload="c()"></svg>')` contains no `onerror`, `OnClick` or `onload` attribute and keeps `src` and the link.
  - `native-mail-csp.test.ts`: `keeps remote fonts blocked after image consent`: `nativeMailCsp(true)` contains `img-src data: cid: https: http:` and `font-src data:` with no `https:` in `font-src`, plus `default-src 'none'`, `script-src 'none'`, `form-action 'none'`; `buildNativeMailPage` of a mail with `@font-face { src: url(https://fonts.example/a.woff2) }` has a CSP meta equal to `nativeMailCsp(allowRemote)` for both values; `mailCsp(true)` still contains `font-src data: https:` (desktop unchanged).
  - `inline-cid-images.test.ts`: `inlines an allowed image`, `inlineCidImages respects the caps and skips missing parts` (11 images -> 10 inlined, 1 skipped; a 2.5 MB image skipped; `image/svg+xml` skipped; an id missing from the map skipped; total over 8 MB stops inlining), `matches content ids case-insensitively with angle brackets`, `returns the input when parsing fails`.
  - `mail-frame-script.test.ts` (jsdom): evaluating `MAIL_FRAME_SCRIPT` in a document with a stub `window.ReactNativeWebView = { postMessage }` (the WebView bridge is the native boundary) posts one JSON message matching `{ type: 'height', value: number }`; the script source contains no `location`, `fetch`, `XMLHttpRequest` or `open(`.
  - `summary-sender.test.ts`: the Jira actor wins, then the first participant's name, then its e-mail, then `Neznámy`.
  - Moved tests keep their assertions.
- [ ] **Step 2: Run** `pnpm --filter @relay/client test -- linkedom-parity event-handlers native-mail-csp inline-cid-images mail-frame-script summary-sender`. Expected: FAIL.
- [ ] **Step 3: Implement** the moves and the new modules; store the jsdom results for the parity table in `hostile-mail-corpus.ts`.
- [ ] **Step 4: Run** `pnpm --filter @relay/client test`, `pnpm --filter @relay/mobile test`, `pnpm --filter @relay/desktop exec vitest run src/renderer`. Expected: PASS with unchanged assertions (desktop uses `buildMailDocument`/`mailCsp` without the new option).
- [ ] **Step 5: Commit** `refactor(client): share mobile rules and mail page preparation`

## Task B2: Bounded attachment reads in the core

**Files:**

- Create: `packages/engine/src/model/attachment-read-limit.ts`
- Modify: `packages/engine/src/model/remote-mail.ts` (`RawMessageReadOptions`), `src/ports/mail-provider.ts`, `src/services/shared/verified-message-read.ts`, `src/services/attachments/received-attachment-reader.ts`, `src/services/attachments/attachment-content-service.ts`, `src/errors/errors.ts`, `packages/engine/test/support/mail/fake-mail-provider.ts`
- Modify: `packages/mail-core/src/imap/message-reads.ts`, `src/imap/imap-mail-provider.ts`
- Modify: `packages/shared/src/ipc/local-channels.ts` (`local.attachments.content` input), `packages/local-runtime/src/handlers/attachment-handlers.ts`
- Test: `packages/engine/test/services/attachment-read-limit.test.ts`, `packages/mail-core/test/imap/fetch-message-limit.test.ts`, `packages/local-runtime/test/ipc/attachment-content-limit.test.ts`

**Interfaces:**

- Produces:
  - `interface RawMessageReadOptions { readonly maxSourceBytes?: number }`; `MailProvider.fetchMessage(mailboxPath: string, uid: number, options?: RawMessageReadOptions): Promise<RawMessage | null>`. With `maxSourceBytes` a provider may return a source cut at `maxSourceBytes + 1` bytes; callers treat `source.byteLength > maxSourceBytes` as over the limit and never parse it. The IMAP provider fetches `source: { maxLength: maxSourceBytes + 1 }` (imapflow partial `BODY.PEEK[]<0.n>`), so the transfer is bounded no matter what the server's metadata says. Without options nothing changes (body repair and desktop keep full fetches).
  - `interface AttachmentReadLimit { readonly maxContentBytes: number; readonly maxSourceBytes: number }`, `attachmentReadLimit(maxContentBytes: number): AttachmentReadLimit` (`maxSourceBytes = Math.ceil(maxContentBytes * 1.37) + 1_048_576`: base64 with line breaks plus headers; a message whose other parts push it over this is refused too, which is acceptable on a phone).
  - `class AttachmentTooLargeError extends ValidationError` (`readonly limitBytes: number`), so it reaches the bridge as `validation_failed`.
  - `AttachmentContentService.content(userId, attachmentId, limit?: AttachmentReadLimit)`, `ReceivedAttachmentReader.read(userId, attachmentId, limit?)`, `readVerifiedMessage(provider, location, options?)`. With a limit: the source is read with `maxSourceBytes`; an over-limit source throws `AttachmentTooLargeError` before any parse; after extraction `content.byteLength > maxContentBytes` throws `AttachmentTooLargeError`; uploaded attachments from the store are checked the same way. `readVerifiedMessage` keeps its `null`-on-unreachable rule but rethrows nothing new (the size check happens in the reader, outside its `try`).
  - `local.attachments.content` input: `{ attachmentId, maxBytes?: number }` (`z.number().int().positive().max(MAX_ATTACHMENT_BYTES)`); the handler passes `attachmentReadLimit(maxBytes)` only when `maxBytes` is set, so the size check runs before `encodeBase64`. Desktop sends no `maxBytes` and keeps today's behavior.
- Consumed by: Task B3 (cid loader), Task B7 (attachment opener).

- [ ] **Step 1: Write failing tests**
  - `attachment-read-limit.test.ts` (engine with in-memory ports from `test/support`, the fake mail provider holding the raw message): `rejects a payload larger than the limit even when the metadata is small`: a message whose stored attachment metadata says `size: 10` but whose MIME part decodes to 3 000 000 bytes; `content(userId, id, attachmentReadLimit(1_000_000))` rejects with `AttachmentTooLargeError`; `rejects an oversized source before parsing` (raw message of 5 MB, limit 1 MB: rejected and the message parser was never called, counted through a counting `MessageParser` wrapping the real one); `reads within the limit` (100 KB attachment, 1 MB limit -> bytes equal); `keeps the unlimited path` (no limit -> the 3 MB payload is returned as today).
  - `fetch-message-limit.test.ts` (GreenMail): deliver a 200 KB message; `fetchMessage(path, uid, { maxSourceBytes: 1000 })` returns a source of exactly 1001 bytes and `size` equal to the full RFC822 size; without options the full source.
  - `attachment-content-limit.test.ts` (local-core harness, GreenMail): a 3 MB attachment; `local.attachments.content` with `maxBytes: 1_000_000` -> `{ ok: false, error: { code: 'validation_failed' } }`; without `maxBytes` -> `contentBase64` of the full 3 MB.
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/engine test -- attachment-read-limit`, `pnpm --filter @relay/mail-core test -- fetch-message-limit`, `pnpm --filter @relay/local-runtime test -- attachment-content-limit`. Expected: FAIL.
- [ ] **Step 3: Implement** the options, the limit checks and the handler argument.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/desktop test`. Expected: PASS, existing expectations unchanged.
- [ ] **Step 5: Commit** `feat(engine): bound received attachment reads by decoded size`

## Task B3: Worker `mail.page` request

**Files:**

- Create: `packages/mobile-core/src/protocol/mobile-request.ts`, `src/mail/mail-page-service.ts`, `src/mail/cid-image-loader.ts`, `src/mail/mail-page-result.ts`
- Modify: `src/protocol/to-core.ts` (`mobile.invoke`), `src/protocol/from-core.ts` (`mobile.result`), `src/core/start-core-host.ts`, `src/rn/connect-core.ts`, `packages/mobile-core/package.json` (dependency `@relay/client` for `./mail-html` only)
- Modify: `apps/mobile-native/src/core/worker-entry.ts`, `src/core/start-in-process-core.ts` (call `installMailDom()` before `startCoreHost`)
- Test: `packages/mobile-core/test/mail-page.greenmail.test.ts`, `test/mail-dom-import-graph.test.ts`

**Interfaces:**

- Produces:
  - `MailPaletteSchema = z.object({ scheme: z.enum(['light', 'dark']), background, text, link, muted, line })` (each `z.string().min(1).max(64)`).
  - `InlinePartSchema = z.object({ attachmentId: AttachmentIdSchema, contentId: z.string().min(1).max(998), contentType: z.string().min(1).max(255) })`.
  - `MobileRequestSchema = z.discriminatedUnion('kind', [z.object({ kind: z.literal('mail.page'), messageId: MessageIdSchema, allowRemote: z.boolean(), palette: MailPaletteSchema, inlineParts: z.array(InlinePartSchema).max(50) })])`. The RN side sends the resolved palette (Task B6) and the message's attachments that have a `contentId`, both from data it already holds.
  - `MailPageResultSchema = z.discriminatedUnion('status', [ready { page: string, remote: boolean, skippedImages: number, textBody: string | null }, empty { textBody: string | null }, failed { textBody: string | null }, offline {}, gone {}])`.
  - `ToCore` `mobile.invoke { id, request: MobileRequest }`; `FromCore` `mobile.result { id, result: IpcResult<MailPageResult> }`.
  - `CoreConnection.request(request: MobileRequest): Promise<IpcResult<MailPageResult>>` (same pending-call and shutdown rules as `invoke`).
  - `MailPageService.build(userId, request): Promise<MailPageResult>`: `services.bodies.get(userId, messageId)` (the same call `local.messages.body` makes); `offline` and `gone` are returned as they are; `local`/`ok` give `textBody` and `htmlBody`; `prepareMail(htmlBody, request.palette)`; `empty` -> `{ status: 'empty', textBody }`; `failed` (includes HTML over `MAX_HTML_LENGTH`) -> `{ status: 'failed', textBody }`; `ready` -> `inlineCidImages(mail.html, await cidLoader.load(userId, request.inlineParts), MOBILE_CID_CAPS)` -> `buildNativeMailPage(html, { allowRemote, look: mail.look })` -> `{ status: 'ready', page, remote: mail.remote, skippedImages, textBody }`. Any thrown error -> `{ status: 'failed', textBody: null }`, logged at `warn`.
  - `CidImageLoader.load(userId, parts): Promise<ReadonlyMap<string, CidImage>>`: skips parts whose `contentType` is not in `CID_IMAGE_TYPES` without reading them, reads the rest one by one through `services.attachments.content(userId, attachmentId, { maxContentBytes: Math.min(caps.maxBytesEach, remainingTotal), maxSourceBytes: attachmentReadLimit(caps.maxBytesTotal).maxSourceBytes })`, treats `AttachmentTooLargeError` and `NotFoundError` as skipped, and stops after `maxImages` images or when the total is used up. Bytes are base64-encoded only after the core accepted their decoded size. Each read refetches the message source (bounded); 10 images at most, so this is accepted for now and measured in Task B8.
- Consumed by: Task B6.

- [ ] **Step 1: Write failing tests** (core host + in-process channel + better-sqlite3 + GreenMail, as in PR 2a Task 13; the test calls `installMailDom()` like the worker entry; `palette` = `resolveMailPalette` of the native dark tokens)
  - `mail-page.greenmail.test.ts`:
    - `builds a blocked page until remote images are allowed`: deliver an HTML mail with `<img src="https://tracker.example/p.gif">` and a remote `@font-face`; `allowRemote: false` -> `remote: true` and the page CSP has no `https:` in `img-src`; `allowRemote: true` -> the CSP allows `https:` images and `font-src` is still `data:` only.
    - `inlines cid images from the message`: deliver a `multipart/related` mail with a PNG part `Content-ID: <logo@relay>` and `<img src="cid:logo@relay">`; the request carries that part from `getThread`'s message attachments; the page contains `data:image/png;base64,` and `skippedImages: 0`.
    - `skips an svg cid image and a missing part`: `skippedImages: 2`, still `ready`.
    - `skips a cid part whose payload exceeds its advertised size`: a request whose inline part points at a 3 MB PNG part (over `maxBytesEach`) -> `skippedImages: 1`, `ready`, the page has no `data:image/png`.
    - `returns empty with the text for a plain text message`: `{ status: 'empty', textBody: 'Ahoj' }`; `returns failed for an oversized body` (`textBody` kept).
    - `passes offline and gone through`: a message whose body is remote while GreenMail is unreachable for the account (account host switched to `127.0.0.1:1` through the repository) -> `offline`; a remote body whose message was deleted and expunged in GreenMail -> `gone`.
    - `answers a malformed mobile request with validation_failed` (no throw).
  - `mail-dom-import-graph.test.ts`: the worker-reachable graph of `src/mail` imports no `jsdom` and no `node:*`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-core test -- mail-page mail-dom`. Expected: FAIL.
- [ ] **Step 3: Implement** the request, service and loader, and the two `installMailDom()` calls in the app.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-core): build safe mail pages in the core`

## Task B4: Full inbox list

**Files:**

- Create: `apps/mobile-native/src/features/inbox/InboxHeader.tsx`, `FolderPickerScreen.tsx`, `AccountPickerScreen.tsx`, `use-inbox-scope.ts` (zustand store: `view: MailView`, `scope: AccountScope`), `use-inbox-list.ts`, `ThreadRowContent.tsx`, `AccountDot.tsx`
- Modify: `apps/mobile-native/src/features/inbox/InboxScreen.tsx`, `ThreadRow.tsx`, `ListState.tsx`, `src/navigation/RootNavigator.tsx`, `src/navigation/routes.ts` (`FolderPicker`, `AccountPicker` as `formSheet` modals)
- Test: `apps/mobile-native/src/features/inbox/__tests__/inbox-list.test.tsx`, `__tests__/inbox-pickers.test.tsx`

**Interfaces:**

- Row (a `ThreadSummary`): sender `summarySenderOf(thread)`, account dot and `accountLabel` only in `Všetky účty`, time `rowTimeOf(thread, view, now)`, subject with Jira key (`subjectWithKeyOf`), snippet (one line), unread in semibold with an unread dot; whole row is one button, at least 44 pt, `accessibilityLabel` = `Neprečítané, ` (when unread) + sender + subject + time.
- Header: folder title from `MAIL_VIEW_LABELS` (Doručená pošta, Pripomenuté, Hotovo, Archív, Odoslané) opens the folder picker; account control (`Všetky účty` or account name) opens the account picker, shown only with 2+ accounts.
- `useInboxList()`: `params = mailListParams({ view, scope, splitId: null })` (no inbox splits on native yet); `list = useThreadList(params)`; `page = list.isPlaceholderData ? undefined : list.data`; `paging = useThreadListPaging(params, page)` (the hook needs the current first page to know the cursor, as `apps/mobile`'s `ThreadRows` does). `onEndReached` calls `paging.loadMore`; footer `Načítavam ďalšie...` while `paging.loadingMore`; `paging.failed` shows `Ďalšie správy sa nepodarilo načítať` with `Skúsiť znova` (`paging.retry`) without dropping loaded rows.
- States: loading, empty per folder (`Žiadne správy`), error with `Skúsiť znova`; pull to refresh calls `syncNow`.

- [ ] **Step 1: Write failing tests** (real `createDemoMailClient()`, which has several accounts, folders and more threads than one page)
  - `inbox-list.test.tsx`: `shows sender, subject with Jira key, time and snippet`, `marks unread rows for VoiceOver`, `shows the account name only in all accounts`, `loads the next page at the end of the list`, `keeps loaded rows when the next page fails` (in-process core with GreenMail holding more mail than one page; the core is shut down after the first page, so the next page settles with `Jadro aplikácie nebeží.` and the loaded rows stay).
  - `inbox-pickers.test.tsx`: `switches to Archív from the folder picker`, `switches to one account and back to Všetky účty`, `hides the account control with one account`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- inbox`. Expected: FAIL.
- [ ] **Step 3: Implement** the list, header, pickers and scope store.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): show the inbox with folders, accounts and paging`

## Task B5: Sync status and account error with password fix

**Files:**

- Create: `apps/mobile-native/src/features/inbox/SyncStatus.tsx`, `src/features/accounts/AccountErrorBanner.tsx`, `src/features/accounts/FixPasswordScreen.tsx`, `src/features/accounts/use-fix-password.ts`
- Modify: `apps/mobile-native/src/features/inbox/InboxScreen.tsx`, `src/navigation/routes.ts` (`FixPassword`)
- Test: `apps/mobile-native/src/features/accounts/__tests__/fix-password.greenmail.test.tsx`, `src/features/inbox/__tests__/sync-status.test.tsx`

**Interfaces:**

- `SyncStatus` uses `useSyncProgress`: `Synchronizujem...` while any account syncs, `Offline - zobrazujem uloženú poštu` when the last sync failed for network reasons, nothing otherwise. It is an `accessibilityLiveRegion="polite"` text.
- `AccountErrorBanner` shows for accounts with `status: 'error'` whose `lastError` classifies as `login` (`classifyConnectionError`): `Účet {email} sa nevie prihlásiť.` with `Opraviť heslo`; other errors show `Účet {email} sa nepodarilo synchronizovať.` with `Skúsiť znova` (`syncNow(accountId)`).
- `useFixPassword(client, account)`: `testConnection` with the account's stored settings (their `secure` flags unchanged) and the new password, classify, then `updateAccount(accountId, { password })`, then `syncNow(accountId)`; a wrong password shows the login problem and changes nothing.

- [ ] **Step 1: Write failing tests**
  - `sync-status.test.tsx` (demo client): `shows syncing while a sync runs`, `shows nothing when idle`.
  - `fix-password.greenmail.test.tsx` (real core in process with GreenMail, as PR 2a Task 16): create a GreenMail user through the REST API, add the account, delete and recreate the user with a new password, `syncNow`; `fixes the password from the account error banner`: the banner `Účet ... sa nevie prihlásiť.` appears; entering a wrong password shows `Prihlásenie zlyhalo. Skontrolujte e-mail a heslo.` and the secret store still holds the old password; entering the new one clears the banner after the sync and the inbox lists the user's mail.
- [ ] **Step 2: Run** `pnpm test:infra:up` and `pnpm --filter @relay/mobile-native test -- sync-status fix-password`. Expected: FAIL.
- [ ] **Step 3: Implement** the status, banner and fix-password flow.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): show sync status and fix a rejected password`

## Task B6: Thread screen with a safe WebView

**Files:**

- Create: `apps/mobile-native/src/features/thread/ThreadScreen.tsx`, `MessageCard.tsx`, `MessageBody.tsx`, `CollapsedMessage.tsx`, `MessageHeader.tsx`, `PlainTextBody.tsx`, `HtmlMailView.tsx`, `RemoteImagesNotice.tsx`, `use-mail-page.ts`, `mail-navigation.ts`, `mail-frame-message.ts`, `apps/mobile-native/src/theme/mail-palette.ts`
- Modify: `src/navigation/routes.ts` (`Thread { threadId }`), `src/features/inbox/ThreadRow.tsx` (navigate), `src/session/compose-mobile-client.ts` (expose `connection.request` to the app through a `MailPages` context), `apps/mobile-native/package.json` (react-native-webview 14.0.1)
- Test: `apps/mobile-native/src/features/thread/__tests__/thread-screen.test.tsx`, `__tests__/mail-navigation.test.ts`, `__tests__/html-mail-view.test.tsx`, `__tests__/message-body.test.tsx`

**Interfaces:**

- `ThreadScreen`: `useThreadLoad(threadId)`; the last message open, older ones collapsed to sender, time and snippet (tap to open); `useMarkRead(threadId, refreshed, showError)` marks the thread read on open; header back button 44 pt with `accessibilityLabel="Späť"`.
- `MessageCard`: `MessageHeader` (`senderLabel(message, ownEmails)`, `recipientsLabel`, time) and `MessageBody`.
- `NATIVE_MAIL_PALETTE: MailPalette` (`theme/mail-palette.ts`) = `resolveMailPalette({ background: palette.panel, text: palette.fg2, link: palette.accent, muted: palette.muted, line: palette.line })`, the same tokens `apps/mobile`'s `MAIL_PALETTE_TOKENS` names, resolved once with its `scheme` (`'dark'`).
- `interface MailPages { page(request: MobileRequest): Promise<MailPageResult> }`; the composition implements it over `connection.request`, mapping an error result to `MailClientError`, and provides it through a React context.
- `useMailPage(message: Message, allowRemote: boolean)`: TanStack Query over `MailPages.page({ kind: 'mail.page', messageId: message.id, allowRemote, palette: NATIVE_MAIL_PALETTE, inlineParts })`, `inlineParts` from `message.attachments` with a `contentId`.
- `MessageBody` maps the result like `apps/mobile`'s `MessageContent`: `ready` -> `HtmlMailView` (+ `RemoteImagesNotice` when `remote`); `empty`/`failed` -> `PlainTextBody` of the first non-blank of `textBody` and `message.snippet` (paragraphs through `paragraphsOf`, links through `textParts` as pressable text opened by `UrlOpener` after `isExternalUrl`), plus `Formátovanú správu sa nepodarilo bezpečne zobraziť.` for `failed` or `Táto správa nemá žiadny text.` when there is no text; `offline` -> snippet + `Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.`; `gone` -> snippet + `Správu sa nepodarilo načítať zo servera.`; loading `Načítavam správu...`; a query error shows `describeError` with `Skúsiť znova`.
- `HtmlMailView` renders `<WebView>` with: `source={{ html: page, baseUrl: 'about:blank' }}`; `originWhitelist={['*']}` (react-native-webview checks `originWhitelist` before `onShouldStartLoadWithRequest` and hands any non-matching URL straight to `Linking.openURL`; `['*']` sends every request to our decision); `onShouldStartLoadWithRequest={(request) => applyDecision(decideMailNavigation(request))}`; `onOpenWindow={(event) => openIfAllowed(openWindowTarget(event.nativeEvent.targetUrl))}` and `setSupportMultipleWindows` (Android only, so `target="_blank"` and `window.open` arrive at `onOpenWindow` there too; on iOS WebKit asks the navigation decision first, and cancelling it means no window is created); `javaScriptEnabled` only for `injectedJavaScript={MAIL_FRAME_SCRIPT}` (mail scripts are stripped by the sanitizer and blocked by `script-src 'none'`; the injected script is a WKUserScript, which the page CSP does not block); `onMessage` parsed with `MailFrameMessageSchema` (invalid messages ignored); `scrollEnabled={false}` inside the thread `ScrollView`; `javaScriptCanOpenWindowsAutomatically={false}`, `allowsLinkPreview={false}`, `dataDetectorTypes="none"`, `allowFileAccess={false}`, `allowsInlineMediaPlayback={false}`, `mediaPlaybackRequiresUserAction`, `cacheEnabled={false}`, `incognito`.
- `decideMailNavigation(request: { url: string; navigationType?: string; isTopFrame?: boolean }): { load: boolean; open: string | null }`: `load: true` only for the initial document (`url === 'about:blank'`, `navigationType === 'other'`, `isTopFrame !== false`); every other request has `load: false`, and `open` is the URL only when `navigationType === 'click'` and `isExternalUrl(url)` (http, https, mailto), which covers top-frame links and `target="_blank"` links (WebKit reports those with no target frame, `isTopFrame: false`); automatic navigations and every other scheme (`javascript:`, `data:`, `file:`, `tel:`, `about:` clicks, custom schemes) are dropped. `openWindowTarget(url: string): string | null` applies the same `isExternalUrl` check. Opening goes through `UrlOpener` (`Linking.openURL`) only after the check.
- `RemoteImagesNotice`: `Obrázky z internetu sú skryté.` with `Zobraziť obrázky`; the choice lives in component state per message, not persisted.

- [ ] **Step 1: Write failing tests**
  - `mail-navigation.test.ts`: `opens allowed links in the system browser and blocks the rest`: table over `about:blank` with `other` (load, not opened), `about:blank` with `click` (dropped), `https://a.example` and `mailto:x@relay.test` with `click` and `isTopFrame: true` (not loaded, opened), `https://a.example` with `click` and `isTopFrame: false` (the `target="_blank"` case: not loaded, opened), `https://a.example` with `other` (automatic: not loaded, not opened), `javascript:alert(1)`, `data:text/html,x`, `file:///etc/passwd`, `tel:123`, `relay://x`, `about:blank#x` with `click` (not loaded, not opened); `routes new-window requests through the same check`: `openWindowTarget` returns the URL for `https`/`mailto` and `null` for `javascript:`, `tel:`, `relay://x`.
  - `html-mail-view.test.tsx` (react-native-webview's Jest mock renders a host component whose props are asserted; `urls` is the app's `UrlOpener` over a recording implementation in test support, the system browser being the native boundary): `passes the hardened WebView settings` (including `originWhitelist` equal to `['*']` and `setSupportMultipleWindows`), `opens a clicked link only after the check` (calling the `onShouldStartLoadWithRequest` prop with a `click` on `https://a.example` returns `false` and records one open; with `javascript:alert(1)` returns `false` and records none), `opens a new-window request only after the check` (calling `onOpenWindow` with `targetUrl` `https://a.example` records one open, with `relay://x` none), `sets the height from a valid frame message`, `ignores invalid frame messages`, `shows remote images only after consent`: the first render requests `allowRemote: false`; after `Zobraziť obrázky` the WebView `source.html` is the page built with `allowRemote: true`.
  - `message-body.test.tsx` (a `MailPages` test implementation returning each `MailPageResult` variant): `shows the text body when the page is empty`, `shows the failed notice with the text body`, `shows the offline notice with the snippet`, `shows the gone notice`.
  - `thread-screen.test.tsx` (demo client plus `demoMailPages(client)` from app test support: a real `MailPages` that reads `client.getMessageBody`, calls `installMailDom()` and runs `prepareMail` with the request's palette and `buildNativeMailPage`): `opens the last message and collapses older ones`, `expands a collapsed message`, `marks the thread read`, `renders links in plain text mail as buttons`, `requests the page with the native palette and inline parts`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- thread mail-navigation html-mail-view message-body`. Expected: FAIL.
- [ ] **Step 3: Implement** the screen, WebView wrapper and navigation policy.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): show threads with safe HTML mail`

## Task B7: Received attachments

**Files:**

- Create: `apps/mobile-native/src/features/thread/AttachmentList.tsx`, `src/platform/attachment-opener.ts`, `src/platform/attachment-cache.ts`, `src/platform/safe-filename.ts`, `src/features/thread/use-open-attachment.ts`
- Modify: `apps/mobile-native/src/features/thread/MessageCard.tsx`, `src/session/compose-mobile-client.ts` (attachment file factory replaced by the opener; `downloadAttachment` keeps rejecting with `not_implemented`), `apps/mobile-native/package.json` (expo-sharing 58.0.23), `src/app/App.tsx` (cache sweep on start)
- Test: `apps/mobile-native/src/platform/__tests__/attachment-opener.test.ts`, `__tests__/safe-filename.test.ts`, `src/features/thread/__tests__/attachment-list.test.tsx`

**Interfaces:**

- `ATTACHMENT_OPEN_LIMIT_BYTES = 25_000_000` (lowered by Task B8 if the Release check fails).
- `interface AttachmentOpener { open(attachment: { id: AttachmentId; filename: string | null; contentType: string; size: number }): Promise<void> }`.
- `createAttachmentOpener(deps: { bridge: RelayBridge; cache: AttachmentCache; share: (uri: string, contentType: string) => Promise<void>; maxBytes?: number }): AttachmentOpener` (default `ATTACHMENT_OPEN_LIMIT_BYTES`): refuses `size > maxBytes` before any download (fast path, metadata only); otherwise invokes `local.attachments.content` with `{ attachmentId, maxBytes }`, so the core refuses a larger real payload before base64 (Task B2); a `validation_failed` result and the metadata refusal both become `MailClientError({ code: 'validation_failed', message: 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 25 MB).' })` (the number follows `maxBytes`); any other error result becomes `MailClientError` with message `Prílohu sa nepodarilo stiahnuť.`; writes with `cache.write(id, safeFilename(filename, contentType), base64)` only after the whole result arrived; deletes the file when writing or sharing fails; shares with expo-sharing `shareAsync(uri, { mimeType })`.
- `safeFilename(name: string | null, contentType: string): string`: strips path separators, `..`, control and bidi override characters, trims to 120 characters keeping the extension, falls back to `priloha` plus an extension from the content type.
- `AttachmentCache` over expo-file-system `Paths.cache/attachments/<attachmentId>/<name>`; `sweep(olderThanMs = 86_400_000)` on app start.
- `AttachmentList` shows inline-false attachments with name, size (`1,2 MB` Slovak formatting) and a 44 pt button `Otvoriť {name}`; a pending open shows a spinner; errors show inline under the item with `Skúsiť znova`.
- Release check (Task B8, per the PR 2a ruling): a 20 MB attachment in worker mode must not block the RN JS thread for more than 200 ms while the base64 crosses runtimes and must not raise peak RSS by more than 150 MB over the idle thread screen; if either fails, lower `ATTACHMENT_OPEN_LIMIT_BYTES` to the largest size that meets both bounds and record a follow-up to write files from the worker through the native glue.

- [ ] **Step 1: Write failing tests**
  - `safe-filename.test.ts`: `keeps a hostile filename inside the cache` (`../../evil.sh` -> `evil.sh`, `a/b\\c.pdf` -> `abc.pdf`, `‮fdp.exe` loses the override), `falls back to priloha.pdf for application/pdf without a name`, `trims long names keeping the extension`.
  - `attachment-opener.test.ts` (bridge = real `TransportRelayBridge` over an in-process core with GreenMail and better-sqlite3; cache over jest-expo's expo-file-system mock as the native boundary; `share` recording): `opens a received PDF` (bytes written equal the delivered ones, share called with `application/pdf`), `refuses attachments over 25 MB` (metadata `size: 26_000_000`: no bridge call, no file), `refuses an attachment whose payload exceeds the limit despite small metadata` (a delivered 3 MB attachment opened with `size: 10` and `maxBytes: 1_000_000`: rejects with the too-large message, the in-process channel carried no `invoke.result` with `contentBase64`, no file), `reports a missing attachment and leaves no file` (message deleted in GreenMail and expunged before opening).
  - `attachment-list.test.tsx`: `lists only non-inline attachments with Slovak sizes`, `shows the error under the item and retries`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- attachment safe-filename`. Expected: FAIL.
- [ ] **Step 3: Implement** the opener, cache, filename rules and list.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-native): open received attachments through the share sheet`

## Task B8: Simulator verification, E2E and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/inbox-folders.yaml`, `e2e/flows/thread-html.yaml`, `e2e/flows/attachment-open.yaml`, `e2e/flows/fix-password.yaml`, `e2e/fixtures/hostile.eml`, `e2e/fixtures/newsletter.eml`, `e2e/fixtures/cid-images.eml`, `e2e/fixtures/attachment.eml`
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (deliver the fixtures; append the new flows to the fixed order; `fix-password` recreates the user with a new password mid-flow through a Maestro `runScript` call to the REST API), `docs/ARCHITECTURE.md` (mail page in the worker, native CSP, WebView navigation policy, bounded attachment reads, attachment opener)

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild, `ios` and Metro), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all PR 2a and PR 2b flows PASS in both modes:
  - `inbox-folders`: switch folders and accounts, scroll to load a second page.
  - `thread-html`: open the hostile mail; no alert appears, the page renders; tap its plain `https` link and assert Safari is foreground (`assertVisible` on Safari's address bar, then `launchApp` back); tap its `target="_blank"` `https` link and assert the same; tap its `javascript:` link and its `onclick` element and assert the app stays on the thread with no alert; open the newsletter, assert `Zobraziť obrázky`, tap it; open the cid mail and see the inline image (screenshot).
  - `attachment-open`: open the PDF, assert the share sheet.
  - `fix-password`: banner, wrong password message, fix, banner gone.
- [ ] **Step 3: Device checks** (record results and screenshots in the PR):
  - With Proxyman or `nettop` on the simulator host, opening the newsletter makes no request to `tracker.example` until `Zobraziť obrázky`, and no request to its font host even after it.
  - Tapping a link in the hostile mail opens exactly one Safari page (no second open through `onOpenWindow`).
  - Release worker build: 20 MB attachment open, longest RN JS block (spike frame probe) under 200 ms and peak RSS growth under 150 MB, else apply the cap rule from Task B7; also note how long the cid newsletter page takes to build (Task B3's per-image refetch).
  - VoiceOver on: inbox rows read sender, subject and time; thread back button reads `Späť`.
- [ ] **Step 4: Run** `coderabbit review --agent --base main` (fallback: `codex review -c model="gpt-6.2-sol"` if CodeRabbit is unavailable) and a diff read focused on Review Focus; fix valid findings.
- [ ] **Step 5: Commit** `test(mobile-native): cover inbox and thread flows on the simulator` and **open PR** `feat: inbox and thread screens in the React Native app` with the E2E and device check results.
