# Mobile React Native, PR 3a: transport and memory hardening - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the transport and memory gaps that PR 2a and PR 2b deferred, before the app starts sending mail (PR 3b) and before the step 3 release: a reliable iOS STARTTLS upgrade, outbound socket bytes encoded on the worker with write backpressure, bounded IMAP responses, live sync that never downloads a large message source, attachment and `cid:` reads by MIME section, attachment opens that never cross the channel as base64, and validated bridge payloads.

**Architecture:** Socket work stays split as in PR 2a: the worker owns the Node socket (`RelaySocket`), the React Native side owns the native socket (`SocketHost` over `TcpRawSocketFactory`). Reads gain one native `readOnce` call, writes travel as base64 produced on the worker and are acknowledged by the native write callback, which drives a byte window on the worker. Memory is bounded at the engine port: live sync on mobile uses a new provider read that probes `RFC822.SIZE`, fetches small sources in byte-bounded batches and ingests larger messages from their summary (body later through the bounded display-part read from PR 2b); attachments are listed from BODYSTRUCTURE and read by section, picked by engine rules, with the PR 2b bounded source read as the fallback. An attachment open streams the part from IMAP to a file in the app cache from the worker, through three path-restricted native glue functions; the React Native side only shares the finished file. All new limits are opt-in options that only the mobile core sets, so desktop keeps its code paths and results.

**Tech Stack:** Everything from PR 2a and PR 2b (react-native-tcp-socket 6.4.3 patched with `pnpm patch`, imapflow 1.7.8, react-native-worklets 0.13.1, op-sqlite 19.0.5, expo-file-system 58.0.14, expo-sharing 58.0.23). No new dependencies. Tests: Vitest in packages, Jest (jest-expo) and React Native Testing Library in the app, Maestro CLI 2.12.1.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-react-native-design.md` ("Jadro mimo UI vlákna", "Synchronizácia a práca na pozadí": limits on the phone are the builder's choice, "Obrazovky": attachments and `cid:` images, "Riziká", "Overenie": Release measurements). Inputs: the deferred lists of PR 2a (#159 body, "Deferred to follow-ups") and PR 2b (#160 body, "Known limitations" and "Follow-ups (PR 3)"); the PR 2a and PR 2b plans (`docs/superpowers/plans/2026-12-03-mobile-react-native-pr2a-app-foundation.md`, `...-pr2b-inbox-thread.md`) and their Rulings apply. Depends on the GreenMail authentication PR (`docs/superpowers/plans/2026-12-05-mobile-react-native-pr3-greenmail-auth.md`) being merged.

## Global Constraints

- Desktop behavior does not change. Every new limit (`imapLimits`, `syncSourceLimit`, part reads with a limit, attachment streaming) is an option that only `mobileCoreInput` sets; desktop, server, engine, mail-core, local-runtime and client tests pass with unchanged expectations. No desktop production build.
- iOS only. No Android work; the Android socket gaps stay recorded in the design doc.
- Worker rules from PR 2a/2b: nothing throws out of a worklet or a native glue function (glue returns `false` on failure, the worker turns it into an error result); every channel message, socket message, mobile request and result is zod validated on both sides; the worker import graph never reaches `react-native`, Expo or op-sqlite's JS index (`worker-import-graph.test.ts` stays green).
- Native code stays thin glue without logic: the patch adds one read call, the glue adds file append, move and remove restricted to the attachment cache folder.
- Third-party changes go through `pnpm patch` only (`patches/react-native-tcp-socket@6.4.3.patch`), each covered by a Jest test of the patched JS or a recorded simulator check.
- TypeScript strict, no `any`, no `else`, no comments, files aim < 150 lines (hard limit 300).
- Tests: real collaborators. GreenMail with real authentication, real SQLite (better-sqlite3, `node:sqlite` shaped as op-sqlite), `nodeRawSocketFactory` over `node:net`/`node:tls`, the local STARTTLS test server. Stubs only at native or third-party boundaries: `scriptedRawSocket()`, the fake `TcpSockets` native module in `apps/mobile-native/test/support/fake-tcp-socket.ts`, a `node:fs` stand-in for the native file glue, a scripted IMAP server for a server that ignores partial ranges. Never `throw` in tests.
- Verify with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (after `pnpm test:infra:up`). No production builds except the Release simulator measurements in Task A9.
- UI copy is Slovak with diacritics, informal "ty", no em or en dash.
- Out of scope: sending UI (PR 3b), screens of PR 3c, Gmail and background sync (step 4). Still deferred and not in step 3: the shutdown and boot edge cases of PR 2a (2 s drain under a slow Keychain write, double post failure, late initial suspend, boot retry starting a second core), the remaining IDNA differences, the worklets Release reload crash (must be fixed before OTA updates) and the Android TLS hostname check.
- Branch `feat/mobile-native-transport-memory` from `main` after the GreenMail PR. Conventional commits, no AI attribution, no `Co-Authored-By`.

## Rulings

Orchestrator decisions for this PR; the owner can change them.

- STARTTLS read control moves into the `react-native-tcp-socket` patch as one native `readOnce` call. The STARTTLS state machine stays in our socket host (PR 2a ruling); only the read primitive changes, because two asynchronous native calls (`resume` then `pause`) cannot express "exactly one read".
- Write backpressure uses the native write acknowledgement (`write(..., cb)` in react-native-tcp-socket) and a 256 KiB window per socket on the worker. The unused `drain` socket message is removed.
- Live sync on mobile: a message over 1 MB (`RFC822.SIZE`, or a partial source that came back over the cap) is ingested from its summary with live effects; its body comes later from the bounded display-part read (4 MB) when opened or hydrated. Sources are fetched in batches of at most 4 MB. Task A9 measures and lowers the per-message cap if the memory bound fails.
- The IMAP literal cap uses imapflow 1.7.8's existing `maxLiteralSize` / `maxResponseSize` options, no patch. Mobile sets 36 MB / 40 MB: the largest legitimate literal on mobile is the bounded source fallback for a 25 MB attachment (`attachmentReadLimit(25 MB).maxSourceBytes`, about 35.3 MB). Exceeding it ends the connection, which shows as a failed read, never as an unbounded buffer.
- Attachment and `cid:` reads go by MIME section, chosen by engine rules (content id, then index with matching name and type, then a unique name and type match) from a BODYSTRUCTURE listing; when nothing matches, the PR 2b bounded source read stays as the fallback.
- An attachment open is written to the cache by the worker in 64 KB chunks through native glue; the React Native side receives only the path. The open limit is raised from 4 MB as far as Task A9's Release measurement allows, at most `MAX_ATTACHMENT_BYTES` (25 MiB).
- Bridge validation checks every invoke result, stream event and mobile result against its schema and passes the received value on unchanged (no second transform).

## Review Focus

- A server that ignores the partial range or reports a small `RFC822.SIZE` for a huge message (broken or hostile server): memory stays bounded, the read fails with an error and sync does not retry the same fetch in a tight loop (Task A4 `fails a fetch whose literal exceeds the cap without buffering it`, `settles after one reconnect`; Task A5 `demotes a message whose source exceeds the cap despite a small size`).
- A STARTTLS reply that the iOS socket delivers in several reads (slow server, small TCP segments): the upgrade succeeds instead of failing closed with `EPROTO` (Task A1 `starts TLS after a reply split over several reads`, the split-reply STARTTLS server in Task A9's `add-account-starttls` run).
- The connection drops while writes wait for the window (SMTP `DATA` of a large mail on a flaky network): every parked write callback fails, nodemailer reports the error and nothing stays pending (Task A3 `fails parked writes when the socket closes`).
- An attachment that BODYSTRUCTURE cannot match to the stored metadata (no content id, duplicate names, a forwarded `message/rfc822`): the bounded source read still returns the right bytes or a size error, never another attachment's bytes (Task A6 `falls back to the bounded source read when no part matches`, `never returns another part with the same name`).
- The app is killed or the disk fills during an attachment write: no partial file is shared, the `.part` file is removed or swept, and the next open starts clean (Task A7 `removes the partial file when a chunk write fails`; the PR 2b cold-start sweep keeps removing stale folders).
- A large new mail arrives while the app is open (incremental sync through IDLE): its row appears with sender, subject and snippet, opening it shows the body, and no full source is downloaded (Task A5 `ingests an oversized new message from its summary with live effects`).

---

## Task A1: iOS STARTTLS read-once native call

**Files:**

- Modify: `patches/react-native-tcp-socket@6.4.3.patch` (regenerate with `pnpm patch react-native-tcp-socket@6.4.3` and `pnpm patch-commit`): `ios/TcpSocketClient.h`/`.m` gain `- (void)readOnce` and a `_readPending` flag (set when a read is queued by `readOnce`, `resume` or `didReadData`, cleared at the start of `socket:didReadData:withTag:`); `readOnce` queues one `readDataWithTimeout` only when `_readPending` is false and leaves `_paused` unchanged, so the following `didReadData` reports `nextReadQueued = NO` while paused; `ios/TcpSockets.m` exports `RCT_EXPORT_METHOD(readOnce:(nonnull NSNumber *)cId)`.
- Modify: `apps/mobile-native/src/platform/tcp-native-read-control.ts`, `src/platform/native-read-gate.ts`, `test/support/fake-tcp-socket.ts`
- Modify: `packages/react-native-node/test/support/starttls-server.ts` (option `splitReplies`), `apps/mobile-native/e2e/support/e2e-servers.ts` (STARTTLS server on 3587 with `splitReplies: true`)
- Test: `apps/mobile-native/src/platform/__tests__/tcp-raw-socket-factory.test.ts`, `packages/react-native-node/test/sockets/starttls-server.test.ts`

**Interfaces:**

- Produces: `interface TcpNativeReadControl { pause(id: number): void; resume(id: number): void; readOnce(id: number): void; startTLS(id: number, options: IosExactLeafPin): void }` (zod schema checks `readOnce` too). `NativeReadGate.readNext()` calls `native.readOnce(id)` once when no read is outstanding and never calls `resume`/`pause` for it; `hold`, `release`, `drained` and `readCompleted(nextReadQueued)` keep their meaning.
- `StartTlsServerOptions.splitReplies?: boolean`: the STARTTLS reply is written in three socket writes about 20 ms apart (for example `A1 O`, `K Begin`, ` TLS\r\n`).

- [ ] **Step 1: Write the failing tests**
  - `tcp-raw-socket-factory.test.ts`: `reads exactly one more chunk` now expects the native call log `['pause', 'readOnce']` after `holdReads()` then `readNext()`, with no `resume`; `starts TLS after a reply split over several reads`: hold, deliver `A1 O` with `nextReadQueued: false`, `readNext`, deliver `K Begin TLS\r\n` with `nextReadQueued: false`, then `startTls` records native `startTLS` and raises no `PlaintextReadOutstandingError`; `fails when the native module has no readOnce` (connect rejects with the existing missing-module error); the existing `refuses to start TLS while a plaintext read is still outstanding` stays (native reports `nextReadQueued: true`).
  - `starttls-server.test.ts`: `splits the STARTTLS reply over separate writes when asked`: a raw `node:net` client sends `A1 STARTTLS\r\n` and receives the reply in at least three `data` events.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-native test -- tcp-raw-socket-factory` and `pnpm --filter @relay/react-native-node test -- starttls-server`. Expected: FAIL.
- [ ] **Step 3: Implement** the patch, the control, the gate and the server option.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/react-native-node test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(mobile-native): read exactly once per STARTTLS step on iOS`

## Task A2: Outbound socket writes as base64 from the worker

**Files:**

- Modify: `packages/react-native-node/src/sockets/socket-protocol.ts` (`write { id, data: Base64ChunkSchema }`), `src/sockets/relay-socket.ts` (`_write` encodes with `base64OfBytes`), `src/sockets/raw-socket.ts`, `src/sockets/socket-host.ts`, `src/sockets/host-socket-state.ts` (queued handshake writes kept as base64, counted with `base64ByteLength` against `MAX_QUEUED_BYTES`), `src/sockets/starttls-watch.ts` (unchanged API; the host decodes only a write whose `base64ByteLength` is at most 128 before `startTlsCommandOf`)
- Modify: `packages/react-native-node/test/support/node-raw-socket-factory.ts`, `test/support/scripted-raw-socket.ts`, `test/support/recording-raw-socket-factory.ts`
- Modify: `patches/react-native-tcp-socket@6.4.3.patch` (`src/Socket.js` `write`: a string with encoding `base64` goes to `NativeModules.TcpSockets.write` unchanged and `_writeBufferSize` counts its decoded length), `apps/mobile-native/src/platform/tcp-raw-socket-factory.ts` (`write(base64)` calls `socket.write(base64, 'base64')`)
- Test: `packages/react-native-node/test/sockets/socket-data-path.test.ts`, `test/sockets/socket-host-starttls.test.ts`, `apps/mobile-native/src/platform/__tests__/tcp-socket-base64-data.test.ts`

**Interfaces:**

- Produces: `RawSocket.write(base64: string): void` (Task A3 adds the acknowledgement); `SocketToHost` `write.data` is a padded base64 string.

- [ ] **Step 1: Write the failing tests**
  - `socket-data-path.test.ts`: `encodes outbound bytes on the worker`: a worker `RelaySocket` writing `Uint8Array [0, 255, 10]` posts `{ type: 'write', data: 'AP8K' }`; `SocketToHostSchema` rejects a `write` whose `data` is an `ArrayBuffer`.
  - `socket-host-starttls.test.ts`: the existing STARTTLS tests pass with base64 writes; `decodes no write larger than a STARTTLS command`: a 64 KiB base64 write reaches `raw.write` as the same string and arms no watch.
  - `tcp-socket-base64-data.test.ts`: `writes a base64 string to the native module without re-encoding`: the patched `Socket.write('QUJD', 'base64')` calls the fake `TcpSockets.write` with `'QUJD'` and `Buffer.from` is not reached (spy on the `buffer` module's `Buffer.from`); `still encodes bytes without an encoding` (a `Uint8Array` write keeps today's path).
- [ ] **Step 2: Run** `pnpm --filter @relay/react-native-node test -- socket-data-path socket-host-starttls` and `pnpm --filter @relay/mobile-native test -- tcp-socket-base64-data`. Expected: FAIL.
- [ ] **Step 3: Implement** the protocol change, the worker encoding, the host path and the patch.
- [ ] **Step 4: Run** `pnpm --filter @relay/react-native-node test`, `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/mobile-core test`. Expected: PASS, including `socket-relay.greenmail.test.ts`.
- [ ] **Step 5: Commit** `perf(react-native-node): encode outbound socket data on the worker`

## Task A3: Socket write backpressure tied to the native write acknowledgement

**Files:**

- Create: `packages/react-native-node/src/sockets/write-window.ts`
- Modify: `src/sockets/socket-protocol.ts` (`SocketToWorker`: `written { id, bytes: z.number().int().positive() }` replaces `drain`), `src/sockets/raw-socket.ts`, `src/sockets/relay-socket.ts`, `src/sockets/host-connections.ts`, `src/sockets/host-socket-state.ts`, `test/support/node-raw-socket-factory.ts` (acknowledges from the `node:net` write callback), `test/support/scripted-raw-socket.ts`
- Modify: `apps/mobile-native/src/platform/tcp-raw-socket-factory.ts`
- Test: `packages/react-native-node/test/sockets/relay-socket-backpressure.test.ts`, `test/sockets/socket-relay.greenmail.test.ts`, `apps/mobile-native/src/platform/__tests__/tcp-raw-socket-factory.test.ts`

**Interfaces:**

- Produces:
  - `RawSocket.write(base64: string, onWritten: (error?: Error) => void): void`; `RawSocketEvent` is `'data' | 'error' | 'close'`. `TcpRawSocket` passes `onWritten` as the react-native-tcp-socket write callback. The host posts `written { id, bytes }` (decoded length) when `onWritten` fires without an error; writes queued during a TLS handshake are acknowledged when they are actually written.
  - `RELAY_WRITE_WINDOW_BYTES = 262_144`; `class WriteWindow { constructor(limit: number); add(bytes: number, callback: (error?: Error | null) => void): void; acknowledge(bytes: number): void; fail(error: Error): void; readonly inFlight: number }`. `add` calls `callback` at once while `inFlight` (after adding) is at most `limit`, otherwise parks it; `acknowledge` lowers `inFlight` and releases parked callbacks in order while under the limit; `fail` calls every parked callback with the error.
  - `RelaySocket._write` posts the chunk and hands its callback to the window; `handle` applies `written`; `error`, `closed` and `destroy` call `window.fail` with the socket error (or `ECONNRESET`).

- [ ] **Step 1: Write the failing tests**
  - `relay-socket-backpressure.test.ts` (link and host in process over `scriptedRawSocket()`): `keeps writing while under the window` (three 64 KiB writes call back at once); `holds the write callback until the host acknowledges past the window` (a 300 KiB write does not call back until the scripted socket acknowledges it, then calls back once); `fails parked writes when the socket closes` (push `close` while a write is parked: the callback gets an error with `code` `ECONNRESET`, the socket emits `error` once and `close`).
  - `socket-relay.greenmail.test.ts`: `sends a 5 MB message through the relay with a bounded window`: nodemailer to GreenMail SMTPS 3465 through `getSocket` returning a relay socket (`nodeRawSocketFactory`, GreenMail pin), a 5 000 000 byte text attachment; the mail arrives with an attachment of that size, and the recording factory saw unacknowledged bytes never exceed `RELAY_WRITE_WINDOW_BYTES + 65_536`.
  - `tcp-raw-socket-factory.test.ts`: `acknowledges a write when the native module reports it written` (the fake module emits `written` with the write's `msgId`: `onWritten` fires once without an error; with `err` set it fires with an `Error`).
- [ ] **Step 2: Run** `pnpm test:infra:up`, `pnpm --filter @relay/react-native-node test -- backpressure socket-relay`, `pnpm --filter @relay/mobile-native test -- tcp-raw-socket-factory`. Expected: FAIL.
- [ ] **Step 3: Implement** the window, the acknowledgement path and the protocol change.
- [ ] **Step 4: Run** `pnpm --filter @relay/react-native-node test`, `pnpm --filter @relay/mobile-native test`, `pnpm --filter @relay/mobile-core test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(react-native-node): hold socket writes until the native side acknowledges them`

## Task A4: Bounded IMAP responses

**Files:**

- Modify: `packages/mail-core/src/imap/imap-client-factory.ts` (`ImapClientSettings.limits?: ImapResponseLimits`, passed to `new ImapFlow({ maxLiteralSize, maxResponseSize })` only when set), `src/factory/default-mail-provider-factory.ts` (`DefaultMailProviderFactoryOptions.imapLimits?: ImapResponseLimits`)
- Modify: `packages/local-runtime/src/composition/mail-adapters.ts` (`MailAdaptersInput.imapLimits?`), `src/composition/local-core-input.ts` (`imapLimits?: ImapResponseLimits`), `src/composition/local-engine-services.ts` (passes `imapLimits` to `createMailAdapters`)
- Modify: `packages/mobile-core/src/core/mobile-core-input.ts` (`MOBILE_IMAP_LIMITS`)
- Create: `packages/mail-core/test/support/oversized-literal-server.ts`
- Test: `packages/mail-core/test/imap/literal-limit.test.ts`, `packages/mobile-core/test/mobile-core-input.test.ts` (new)

**Interfaces:**

- Produces: `interface ImapResponseLimits { readonly maxLiteralBytes: number; readonly maxResponseBytes: number }` (exported from `@relay/mail-core`); `MOBILE_IMAP_LIMITS: ImapResponseLimits = { maxLiteralBytes: 36_000_000, maxResponseBytes: 40_000_000 }`.
- `startOversizedLiteralServer({ literalBytes: number }): Promise<{ port: number; bytesSent(): number; connections(): number; close(): Promise<void> }>`: a plaintext `node:net` IMAP server that accepts `LOGIN`, `SELECT INBOX` (`* 1 EXISTS`, `UIDVALIDITY 1`) and answers every `UID FETCH` with a `BODY[]` literal of `literalBytes` bytes, ignoring any partial range, written in 64 KiB chunks while the socket stays writable.

- [ ] **Step 1: Write the failing tests**
  - `literal-limit.test.ts` (provider from `DefaultMailProviderFactory` with `allowPlaintext: true` against the scripted server): `fails a fetch whose literal exceeds the cap without buffering it` (`literalBytes: 20_000_000`, `imapLimits { maxLiteralBytes: 1_000_000, maxResponseBytes: 2_000_000 }`: `fetchMessage('INBOX', 1, { maxSourceBytes: 1000 })` rejects, and `bytesSent()` is below 4 000 000 when the server sees the close); `settles after one reconnect` (`connections()` is at most 2 after the rejection); `keeps the default cap without limits` (`literalBytes: 3_000_000`, no `imapLimits`: `fetchMessage('INBOX', 1)` returns a 3 000 000 byte source).
  - `mobile-core-input.test.ts`: `sets the mobile limits`: `mobileCoreInput(deps)` has `imapLimits` equal to `MOBILE_IMAP_LIMITS` and `remoteBodyMaxBytes` equal to `MOBILE_REMOTE_BODY_MAX_BYTES` (Task A5 adds `syncSourceLimit` to this test). The local-runtime plumbing from `LocalCoreInput` to `DefaultMailProviderFactory` is covered by `typecheck` and the unchanged GreenMail suites.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- literal-limit` and `pnpm --filter @relay/mobile-core test -- mobile-core-input`. Expected: FAIL.
- [ ] **Step 3: Implement** the option plumbing.
- [ ] **Step 4: Run** `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/desktop test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mail-core): bound IMAP literals on mobile`

## Task A5: Live sync with a source cap and summary ingest

**Files:**

- Modify: `packages/engine/src/model/remote-mail.ts`, `src/ports/mail-provider.ts`, `src/services/sync/sync-options.ts` (`sourceLimit: SourceFetchLimit | null`, `null` in `DEFAULT_SYNC_OPTIONS`), `src/services/sync/message-ingestor.ts`, `src/services/sync/message-fetch-steps.ts`, `src/services/sync/incremental-message-fetcher.ts`, `src/services/sync/initial-chunk.ts`, `src/services/sync/initial-backlog.ts`, `packages/engine/test/support/mail/fake-mail-provider.ts` (and its split helpers)
- Create: `packages/engine/src/services/sync/remote-message-source.ts`
- Create: `packages/mail-core/src/imap/fetch-within-limit.ts`, `src/imap/source-batches.ts`
- Modify: `packages/mail-core/src/imap/imap-mail-provider.ts`, `src/factory/default-mail-provider-factory.ts` (delegating provider), `packages/local-runtime/src/composition/local-sync-options.ts`, `src/composition/local-core-input.ts` (`syncSourceLimit?: SourceFetchLimit`), `src/composition/local-engine-services.ts`, `packages/mobile-core/src/core/mobile-core-input.ts` (`MOBILE_SYNC_SOURCE_LIMIT`)
- Test: `packages/engine/test/services/sync/live-source-limit.test.ts`, `packages/mail-core/test/imap/fetch-within-limit.test.ts`, `packages/mail-core/test/imap/source-batches.test.ts`, `packages/mobile-core/test/live-sync-limit.greenmail.test.ts`

**Interfaces:**

- Produces (engine):
  - `interface SourceFetchLimit { readonly maxSourceBytes: number; readonly maxBatchBytes: number }`.
  - `type RemoteSelection = { readonly kind: 'since'; readonly cursor: RemoteSyncCursor | null } | { readonly kind: 'uids'; readonly uidValidity: number; readonly uids: readonly number[] }`.
  - `type LimitedFetch = { readonly kind: 'source'; readonly message: RawMessage } | { readonly kind: 'summary'; readonly summary: RemoteMessageSummary }`.
  - `MailProvider.fetchWithinLimit(mailboxPath: string, selection: RemoteSelection, limit: SourceFetchLimit): AsyncIterable<LimitedFetch>`: yields in ascending UID order; a message whose `RFC822.SIZE` exceeds `maxSourceBytes`, or whose partial source comes back longer than `maxSourceBytes`, is yielded as `summary`.
  - `interface RemoteMessageSource { since(provider: MailProvider, path: string, cursor: RemoteSyncCursor | null): AsyncIterable<LimitedFetch>; uids(provider: MailProvider, path: string, uidValidity: number, uids: readonly number[]): AsyncIterable<LimitedFetch> }`; `remoteMessageSourceOf(limit: SourceFetchLimit | null): RemoteMessageSource` (`null`: wraps `fetchSince`/`fetchUids` as `source` items, which keeps desktop on its calls; otherwise `fetchWithinLimit`).
  - `type SummaryOrigin = 'history' | 'live'`; `MessageIngestor.ingestSummary(target: IngestTarget, summary: RemoteMessageSummary, origin: SummaryOrigin = 'history')`: `'history'` keeps today's `history: true`; `'live'` keeps the caller's target, so placement and ingest effects run as for a full source, and the message is stored with `bodyState: 'remote'`.
  - `MessageFetchSteps.ingestFetched(context, pass, item: LimitedFetch, mode: IngestMode): Promise<void>` (`source` -> `ingest`, `summary` -> `ingestSummary(..., 'live')`). `fetchChunk` returns `Map<string, LimitedFetch>`; `InitialBacklog` and `IncrementalMessageFetcher` use `ingestFetched` and the meta of either kind for `lastUid` and held-message matching.
- Produces (mail-core): `fetchWithinLimit(connection, path, selection, limit, batchSize)`: pending UIDs (as `fetchSince`) or the given UIDs, a size probe `{ uid: true, size: true }` per `batchSize`, summaries through `fetchSummaries` for the oversized, sources with `fullMessageQuery({ maxSourceBytes })` per `sourceBatches` group; `sourceBatches(sizes: readonly { uid: number; size: number }[], maxBatchBytes: number): number[][]` (groups in UID order, each at most `maxBatchBytes`, at least one message per group).
- `MOBILE_SYNC_SOURCE_LIMIT: SourceFetchLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 4_000_000 }`; `mobileCoreInput` sets `syncSourceLimit`; `localSyncOptions(history, sourceLimit?)` puts it into `SyncOptions.sourceLimit`.

- [ ] **Step 1: Write the failing tests**
  - `source-batches.test.ts`: `groups sources up to the batch budget` (`[400k, 400k, 300k, 900k]` with 1 000 000 -> `[[1, 2], [3], [4]]` by UID), `keeps a single message over the budget in its own group`, `keeps UID order`.
  - `fetch-within-limit.test.ts` (GreenMail): deliver three small mails and one with a 3 MB attachment; `{ kind: 'uids' }` with `maxSourceBytes: 1_000_000` yields three `source` items with full sources and one `summary` whose `attachments` lists the 3 MB file, in UID order; `{ kind: 'since', cursor: null }` yields the same kinds; `demotes a message whose source exceeds the cap despite a small size` (unit level over `toRawMessage` input: a fetched object with `size: 10` and a source of `maxSourceBytes + 1` bytes becomes a `summary` candidate).
  - `live-source-limit.test.ts` (engine, in-memory ports, fake provider holding a 3 MB raw message and two small ones, `sourceLimit { maxSourceBytes: 1_000_000, maxBatchBytes: 4_000_000 }`): `ingests an oversized new message from its summary with live effects` (incremental sync: the large message exists with `bodyState: 'remote'`, its thread is in the inbox list with the summary snippet, and the realtime publisher saw the same thread events as for the small messages); `ingests the initial window within the limit` (initial sync stores the small ones `local` and the large one `remote`); `keeps full sources without a limit` (`sourceLimit: null`: all three `local`, and the fake provider recorded no `fetchWithinLimit` call).
  - `live-sync-limit.greenmail.test.ts` (core host with `mobileCoreInput`, in-process channel, better-sqlite3): `syncs a large mail from its summary and opens its body`: after adding the account, a mail with a 3 MB attachment and the text `Veľká príloha` appears in `local.threads.list` with that snippet and the attachment in its message metadata, and `local.messages.body` returns `status: 'ok'` with the text (the bounded read, not `too_large`). That no full source was fetched is proven by the engine test above.
  - `mobile-core-input.test.ts`: `sets the mobile limits` also expects `syncSourceLimit` equal to `MOBILE_SYNC_SOURCE_LIMIT`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- source-batches fetch-within-limit`, `pnpm --filter @relay/engine test -- live-source-limit`, `pnpm --filter @relay/mobile-core test -- live-sync-limit mobile-core-input`. Expected: FAIL.
- [ ] **Step 3: Implement** the port, the provider read, the engine source strategy and the mobile option.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/local-runtime test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/desktop test`. Expected: PASS, existing expectations unchanged.
- [ ] **Step 5: Commit** `feat(engine): ingest large new messages from their summary on mobile`

## Task A6: Attachment and cid reads by MIME section

**Files:**

- Modify: `packages/engine/src/model/remote-mail.ts`, `src/ports/mail-provider.ts`, `src/services/attachments/received-attachment-reader.ts`, `src/services/attachments/remote-attachment-pick.ts`, `packages/engine/test/support/mail/fake-mail-provider.ts`
- Create: `packages/engine/src/services/attachments/attachment-part-read.ts`
- Create: `packages/mail-core/src/imap/attachment-part-list.ts`, `src/imap/attachment-part-read.ts`
- Modify: `packages/mail-core/src/imap/summary-structure.ts` (one walker produces both the summary attachments and the attachment parts), `src/imap/imap-mail-provider.ts`, `src/factory/default-mail-provider-factory.ts`
- Modify: `packages/mobile-core/src/mail/cid-image-loader.ts` (no source-level stop reason when part reads succeed; `incomplete` keeps its meaning)
- Test: `packages/engine/test/services/attachment-part-read.test.ts`, `packages/mail-core/test/imap/attachment-parts.greenmail.test.ts`, `packages/mobile-core/test/mail-page-cid.greenmail.test.ts`

**Interfaces:**

- Produces (engine):
  - `interface RemoteAttachmentPart extends RemoteAttachmentMeta { readonly section: string; readonly encodedSize: number }`; `interface RemoteAttachmentParts { readonly messageIdHeader: string | null; readonly parts: readonly RemoteAttachmentPart[] }`; `interface AttachmentPartRequest { readonly uidValidity: number; readonly section: string; readonly maxBytes: number }`; `type AttachmentPartRead = { readonly kind: 'read'; readonly bytes: number } | { readonly kind: 'too_large' }`; `type AttachmentChunkSink = (chunk: Uint8Array) => Promise<void>`.
  - `MailProvider.fetchAttachmentParts(mailboxPath: string, uid: number, options: { readonly uidValidity: number }): Promise<RemoteAttachmentParts | null>` and `MailProvider.readAttachmentPart(mailboxPath: string, uid: number, request: AttachmentPartRequest, sink: AttachmentChunkSink): Promise<AttachmentPartRead | null>` (`null` when the message or UIDVALIDITY is gone; the sink runs inside the mailbox lock; decoded bytes past `maxBytes` give `too_large` and stop the read).
  - `pickAttachmentPart(parts: readonly RemoteAttachmentPart[], meta: AttachmentMeta, index: number, count: number): RemoteAttachmentPart | null` in `remote-attachment-pick.ts`: a unique content id match (case-insensitive, angle brackets stripped); else `parts[index]` when `parts.length === count` and it passes `sameAttachment` rules (filename and content type); else the only part with that filename and content type; else `null`.
  - `readAttachmentByPart(provider, location, message, meta, index, limit, sink): Promise<'read' | 'unmatched' | 'gone'>` in `attachment-part-read.ts`: identity by `messageIdHeader` (a different Message-ID counts as `gone` for that location), size check `encodedSize > Math.ceil(limit.maxContentBytes * 1.37) + 4096` -> `AttachmentTooLargeError(limit.maxContentBytes, 'content')` before reading, `too_large` from the provider -> the same error.
  - `ReceivedAttachmentReader.read(userId, attachmentId, limit?)`: with a limit, tries `readAttachmentByPart` per location (collecting chunks into one buffer) and uses today's bounded source read only for `unmatched`; without a limit nothing changes.
- Produces (mail-core): `attachmentParts(structure: MessageStructureObject): RemoteAttachmentPart[]` next to `summaryStructure` (same leaf rules); `readAttachmentPart` uses imapflow `client.download(String(uid), section, { uid: true, maxBytes: request.maxBytes + 1, chunkSize: 65_536 })` and feeds each decoded chunk to the sink.

- [ ] **Step 1: Write the failing tests**
  - `attachment-parts.greenmail.test.ts`: deliver a `multipart/mixed` mail with a 300 KB base64 PDF, a quoted-printable text file and a `multipart/related` PNG with `Content-ID: <logo@relay>`; `lists attachment parts with sections` (three parts with sections `2`, `3`, `1.2`-style values from BODYSTRUCTURE, content id `logo@relay` on the PNG, `messageIdHeader` equal to the delivered one); `reads a part decoded in chunks` (the PDF bytes equal the delivered ones, more than one chunk reached the sink); `stops at the byte limit` (`maxBytes: 100_000` -> `too_large`, the sink received at most 100 001 + 65 536 bytes); `returns null for an expunged message`.
  - `attachment-part-read.test.ts` (engine, in-memory ports, fake provider with part support): `reads an attachment by section within the limit` (bytes equal, the fake recorded no `fetchMessage`); `refuses a part whose encoded size exceeds the limit before reading` (`AttachmentTooLargeError` with scope `content`, no `readAttachmentPart` call); `falls back to the bounded source read when no part matches` (parts list without a match: `fetchMessage` called with `maxSourceBytes`, bytes equal); `never returns another part with the same name` (two parts named `a.pdf` with different types and no content id: the type decides, and with equal types and unequal counts the reader falls back); `treats a location with another Message-ID as gone`.
  - `mail-page-cid.greenmail.test.ts`: `inlines cid images read by section`: a `multipart/related` mail whose PNG part is 900 KB inside a 6 MB message (a 5 MB PDF beside it) still inlines the PNG (`data:image/png;base64,` in the page, `incomplete: false`); before this task the 2 MB source budget refused it.
- [ ] **Step 2: Run** `pnpm --filter @relay/mail-core test -- attachment-parts`, `pnpm --filter @relay/engine test -- attachment-part-read`, `pnpm --filter @relay/mobile-core test -- mail-page-cid`. Expected: FAIL.
- [ ] **Step 3: Implement** the listing, the part read, the pick rule and the reader path.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mail-core test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/desktop test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): read attachments and cid images by MIME section on mobile`

## Task A7: Lean attachment open written by the worker

**Files:**

- Modify: `apps/mobile-native/modules/relay-worker-glue/ios/RelayWorkerGlue.mm` (installs `__relayFileAppend`, `__relayFileMove`, `__relayFileRemove` and `__relayAttachmentDirectory` on the worker runtime and, for in-process mode, on the React Native runtime)
- Move (`git mv`): `apps/mobile-native/src/platform/safe-filename.ts`, `src/platform/content-type-extension.ts` and their test `src/platform/__tests__/safe-filename.test.ts` -> `packages/mobile-core/src/files/` and `packages/mobile-core/test/` (Vitest)
- Create: `packages/mobile-core/src/files/attachment-files.ts`, `src/mail/attachment-file-service.ts`, `packages/mobile-core/test/support/node-attachment-files.ts`
- Create: `apps/mobile-native/src/core/native-attachment-files.ts`
- Modify: `packages/engine/src/services/attachments/attachment-content-service.ts` (`stream`), `src/services/attachments/received-attachment-reader.ts` (`stream`)
- Modify: `packages/mobile-core/src/protocol/mobile-request.ts`, `src/protocol/from-core.ts` (`mobile.result` data validated per request kind), `src/core/core-requests.ts`, `src/core/start-core-host.ts` (`CoreHostInput.files?: AttachmentFiles`), `src/rn/connect-core.ts`, `src/rn/pending-calls.ts`
- Modify: `apps/mobile-native/src/core/worker-boot.ts`, `src/core/start-in-process-core.ts` (pass `nativeAttachmentFiles()`), `src/platform/attachment-opener.ts`, `src/platform/attachment-cache.ts` (keeps the nonce folders and `sweep`, drops writing from base64), `src/session/compose-mobile-client.ts`, `apps/mobile-native/test/support/tapped-in-process-core.ts` (node file stand-in over a temp folder)
- Test: `packages/mobile-core/test/attachment-file.greenmail.test.ts`, `packages/engine/test/services/attachment-stream.test.ts`, `apps/mobile-native/src/platform/__tests__/attachment-opener.test.ts`, `src/core/__tests__/worker-import-graph.test.ts`

**Interfaces:**

- Produces:
  - Native glue (JSI, synchronous, never throws into JS): `__relayAttachmentDirectory(): string` (absolute path of `NSCachesDirectory/attachments`, created if missing); `__relayFileAppend(path: string, bytes: ArrayBuffer): boolean`; `__relayFileMove(from: string, to: string): boolean` (replaces an existing target); `__relayFileRemove(path: string): boolean` (file or folder). Each returns `false` for a path that does not resolve inside the attachment directory or on any I/O error.
  - `interface AttachmentFiles { readonly root: string; append(path: string, bytes: Uint8Array): boolean; move(from: string, to: string): boolean; remove(path: string): boolean }`; `nativeAttachmentFiles(target: object = globalThis): AttachmentFiles | null` (zod-checks the four globals).
  - `AttachmentContentService.stream(userId, attachmentId, limit: AttachmentReadLimit, sink: AttachmentChunkSink): Promise<{ filename: string | null; contentType: string; bytes: number }>` (part read when it matches, otherwise the bounded source read passed to the sink in 64 KB slices; uploaded attachments from the store the same way; `NotFoundError` when nothing is found; `AttachmentTooLargeError` as in Task A6).
  - `MobileRequestSchema` gains `{ kind: 'attachment.file', attachmentId: AttachmentIdSchema, maxBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES), folder: z.string().regex(/^[a-z0-9-]{8,64}$/) }`; `AttachmentFileResultSchema = z.object({ path: z.string().min(1), filename: z.string().min(1).max(255), contentType: z.string().min(1).max(255), size: z.number().int().nonnegative() })`; `MOBILE_RESULT_SCHEMAS = { 'mail.page': MailPageResultSchema, 'attachment.file': AttachmentFileResultSchema }`, used by the app side for the pending call's kind. `CoreConnection.request` is typed per kind.
  - `AttachmentFileService.write(userId, request): Promise<AttachmentFileResult>`: name `safeFilename(filename, contentType)`, target `<root>/<folder>/<name>`, writes `<target>.part` through `files.append` for each chunk, `move` to the target, returns the result; any failure (append `false`, too large, not found, unreachable) removes the `.part` file and becomes the matching error result (`validation_failed` for `AttachmentTooLargeError`, `not_found`, otherwise `internal`); without `files` the request answers `not_implemented`.
  - `createAttachmentOpener(deps: { request: CoreConnection['request']; share: ShareFile; nonce: () => string; maxBytes?: number })`: metadata refusal first, then `attachment.file`, then `share('file://' + result.path, result.contentType)`; error texts unchanged from PR 2b (`Príloha je príliš veľká na otvorenie v telefóne (viac ako {N} MB).`, `Správa s touto prílohou je príliš veľká na stiahnutie do telefónu.`, `Príloha už na serveri nie je. Správa bola asi zmazaná.`, `Prílohu sa nepodarilo stiahnuť.`). `ATTACHMENT_OPEN_LIMIT_BYTES` becomes `25_000_000` here, provisional until Task A9.

- [ ] **Step 1: Write the failing tests**
  - `attachment-stream.test.ts` (engine): `streams a part in chunks`, `streams the source fallback in slices`, `streams an uploaded attachment from the store`, `rejects an unknown attachment with NotFoundError`.
  - `attachment-file.greenmail.test.ts` (core host, in-process channel with `structuredClone`, `nodeAttachmentFiles` over a temp folder, GreenMail): `writes a 20 MB attachment to the cache in chunks` (the file bytes equal the delivered 20 000 000 bytes, more than 100 appends, no single append over 65 536 bytes, and no `mobile.result` or `invoke.result` message carried more than 4 KB); `refuses an attachment over maxBytes and leaves no file` (`maxBytes: 1_000_000` on a 3 MB attachment: `validation_failed`, the folder is empty); `removes the partial file when a chunk write fails` (the stand-in fails the third append: `internal`, no `.part` file left); `keeps a hostile filename inside the folder` (`../../evil.sh` lands as `<folder>/evil.sh`); `refuses a folder that is not a nonce` (`../x` -> `validation_failed` from the schema); `answers not_implemented without native file support`.
  - `attachment-opener.test.ts`: `opens a received PDF` (share called once with `file://<path>` and `application/pdf`, file bytes equal), `refuses attachments over the limit by metadata` (no request), `reports a missing attachment` (message expunged in GreenMail).
  - `worker-import-graph.test.ts`: `native-attachment-files.ts` is in the worker graph and imports nothing from `react-native` or Expo.
- [ ] **Step 2: Run** `pnpm --filter @relay/engine test -- attachment-stream`, `pnpm --filter @relay/mobile-core test -- attachment-file safe-filename`, `pnpm --filter @relay/mobile-native test -- attachment-opener worker-import-graph`. Expected: FAIL.
- [ ] **Step 3: Implement** the glue, the stream, the request and the opener.
- [ ] **Step 4: Run** `pnpm --filter @relay/engine test`, `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/mobile-native test`, `lint`, `typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `perf(mobile-native): stream opened attachments to a file from the worker`

## Task A8: Bridge payload validation

**Files:**

- Modify: `packages/mobile-core/src/rn/pending-calls.ts` (each pending call keeps a `check: (data: unknown) => boolean`), `src/rn/transport-relay-bridge.ts` (invoke: `ipcInvokeChannels[channel].output`; streams: `ipcStreamChannels[channel].event` per stream id; mobile requests: `MOBILE_RESULT_SCHEMAS[kind]`)
- Test: `packages/mobile-core/test/transport-relay-bridge-validation.test.ts`

**Interfaces:**

- Produces: a result whose `data` fails its schema settles as `{ ok: false, error: MALFORMED_REPLY }` (the existing `ApiErrorBody` in `pending-calls.ts`) and logs one `warn` line with the channel and the zod issue paths, never the data; a stream event that fails its schema is dropped with the same log and the stream stays open; a valid value is passed on unchanged (the bridge uses `safeParse` only as a check).

- [ ] **Step 1: Write the failing tests** (the app side is a real `TransportRelayBridge` from `connectCore` over `createInProcessChannelPair({ clone: structuredClone })`; the core side posts raw `FromCore` messages, as the existing malformed-message tests do)
  - `refuses an invoke result that does not match the channel output`: `local.accounts.list` answered with `{ ok: true, data: [{ nope: 1 }] }` settles with `MALFORMED_REPLY` and one log record naming `local.accounts.list`.
  - `passes a valid result through unchanged`: a valid `ThreadPage` arrives deep-equal to what the core posted.
  - `drops a stream event that does not match and keeps the stream open`: on `local.events`, `{ type: 'bogus' }` is not delivered and the next valid `RealtimeEvent` is.
  - `validates a mobile result against the request kind`: an `attachment.file` request answered with a `MailPageResult` settles with `MALFORMED_REPLY`.
- [ ] **Step 2: Run** `pnpm --filter @relay/mobile-core test -- transport-relay-bridge-validation`. Expected: FAIL.
- [ ] **Step 3: Implement** the checks.
- [ ] **Step 4: Run** `pnpm --filter @relay/mobile-core test`, `pnpm --filter @relay/mobile-native test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile-core): validate bridge payloads against the channel schemas`

## Task A9: Simulator verification, Release measurements and PR

**Files:**

- Create: `apps/mobile-native/e2e/flows/attachment-large.yaml`, `apps/mobile-native/e2e/support/large-mails.ts` (`deliverLargeAttachmentMail(user, bytes)`, `deliverLargeMails(user, count, bytes)`)
- Modify: `apps/mobile-native/e2e/run-e2e.ts` (`attachment-large` after `attachment-open` in `FLOWS`, `BEFORE_FLOW` delivers a 20 MB attachment mail), `src/platform/attachment-opener.ts` (final `ATTACHMENT_OPEN_LIMIT_BYTES` from Step 3), `docs/ARCHITECTURE.md` ("Mobile native": STARTTLS `readOnce`, base64 writes and the write window, IMAP limits, live sync cap with summary ingest, attachment parts by section, worker-written attachment files and the glue functions, bridge validation, the measured limits), `apps/mobile-native/e2e/README.md`

- [ ] **Step 1: Run** `pnpm test:infra:up`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: all PASS.
- [ ] **Step 2: Run** on the simulator, Debug, `RELAY_APP_VARIANT=e2e` (prebuild and `pod install` again: the patch and the glue changed), once per `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, `in-process`): `pnpm --filter @relay/mobile-native e2e`. Expected: all flows PASS in both modes; `add-account-starttls` runs against the split-reply STARTTLS server; `attachment-large` opens the 20 MB PDF into the share sheet (if Step 3 sets the limit below 20 MB, the flow asserts the Slovak too-large message instead).
- [ ] **Step 3: Release measurements** (simulator, `expo run:ios --configuration Release`, worker mode, e2e variant, the PR 2b frame probe for the longest React Native JS block and `footprint`/`vmmap` for peak RSS over the idle thread screen; record every number in the PR):
  - Attachment open at 4, 10, 15, 20 and 25 MB: set `ATTACHMENT_OPEN_LIMIT_BYTES` to the largest size whose peak RSS growth stays under 150 MB and whose longest JS block stays under 50 ms (PR 2b baseline: +131 MB at 4 MB, +676 MB at 20 MB).
  - First sync of 500 mails of which 30 carry a 20 MB attachment and 30 are 900 KB (just under the source cap): peak RSS growth under 150 MB over the idle inbox; the 30 large mails show sender, subject and snippet and open their body. If the bound fails, lower `MOBILE_SYNC_SOURCE_LIMIT.maxSourceBytes` (500 000, then 250 000) and repeat.
  - A new mail with a 20 MB attachment delivered while the inbox is open (IDLE): no RSS spike over 150 MB, the row appears.
  - The `cid:` fixture page build time (PR 2b: about 0.78 s) and the longest JS block while paging the inbox with bridge validation on (expected under 50 ms).
- [ ] **Step 4: Device check:** STARTTLS IMAP 143 and SMTP 587 against a real provider account on the owner's iPhone when available; otherwise record that only the split-reply simulator run covers it.
- [ ] **Step 5: Run** `coderabbit review --agent --base main` (fallback `codex review -c model="gpt-6.2-sol"`) and a diff read against Review Focus and the rule files; fix valid findings.
- [ ] **Step 6: Commit** `test(mobile-native): cover large attachments and record the measured limits` and **open PR** `feat: harden the React Native transport and bound memory` with the E2E table, the measurements and the limits chosen from them.
