import type { MessageFlags } from '@relay/shared/domain';
import {
  type AppendResult,
  type AttachmentChunkSink,
  type AttachmentPartRequest,
  type Disposer,
  type ExpungeRequest,
  type ExpungeResult,
  type FlagMutation,
  type MailboxChange,
  type MailProvider,
  type MoveResult,
  type RawMessage,
  type RawMessageReadOptions,
  type RelatedSearchOptions,
  type RemoteBodyTextOptions,
  type RemoteFlagChange,
  type RemoteMailbox,
  type RemoteEmailId,
  type RemoteMailboxStatus,
  type RemoteMessageSummary,
  type RemoteSelection,
  type RemoteSyncCursor,
  type RemoteTextSearch,
  type RemoteThreadHeaders,
  type SourceFetchLimit,
  type UidListOptions,
} from '../../../src';
import { asyncItems, failingItems } from './async-items';
import { listFakeParts, readFakePart } from './fake-attachment-parts';
import { FakeProviderConnection } from './fake-provider-connection';
import {
  appendFakeRecord,
  createFakeMailbox,
  deleteFakeMailbox,
  purgeFakeKeyword,
  renameFakeMailbox,
} from './fake-mailbox-admin';
import { expungeFakeRecords, searchFakeEmailIds } from './fake-expunge';
import { emailIdOf, scanFlagChanges, statusOf, toRemote } from './fake-records';
import { fetchFakeWithinLimit } from './fake-limited-fetch';
import { readFakeBodyText, readFakeCalendarParts, readFakeMessage } from './fake-message-reads';
import { recordsOf, recordsSince, streamRecords } from './fake-message-streams';
import { searchRelatedRecords } from './fake-related-search';
import { searchFakeText } from './fake-text-search';
import { recordUidSearch, summaryOf, uidsInRange } from './fake-summaries';
import { threadHeadersOf } from './fake-thread-headers';
import { watchFakeMailbox } from './fake-idle';
import {
  applyKeywords,
  type KeywordMutation,
  moveRecords,
  writeFlags,
  writeLabels,
} from './fake-writes';

export class FakeMailProvider extends FakeProviderConnection implements MailProvider {
  listMailboxes(): Promise<RemoteMailbox[]> {
    return this.guard(async (server) => {
      const listed = [...server.mailboxes.values()].map(toRemote);
      const hook = server.afterNextList;
      server.afterNextList = null;
      await hook?.();
      return listed;
    });
  }

  createMailbox(name: string, parentPath?: string): Promise<RemoteMailbox> {
    return this.guard((server) => createFakeMailbox(server, name, parentPath));
  }

  renameMailbox(path: string, newPath: string): Promise<RemoteMailbox> {
    return this.guard((server) => renameFakeMailbox(server, path, newPath));
  }

  deleteMailbox(path: string): Promise<void> {
    return this.guard((server) => deleteFakeMailbox(server, path));
  }

  purgeKeyword(path: string, keyword: string): Promise<void> {
    return this.guard((server) => purgeFakeKeyword(server, path, keyword));
  }

  status(mailboxPath: string): Promise<RemoteMailboxStatus> {
    return this.withMailbox(mailboxPath, (mailbox, server) => {
      server.statusCalls.push(mailboxPath);
      return Promise.resolve(statusOf(server, mailbox));
    });
  }

  fetchSince(mailboxPath: string, cursor: RemoteSyncCursor | null): AsyncIterable<RawMessage> {
    const opened = this.openStream(mailboxPath, cursor?.uidValidity ?? null);
    if (opened instanceof Error) {
      return failingItems(opened);
    }
    return streamRecords(opened.server, mailboxPath, recordsSince(opened.mailbox, cursor));
  }

  fetchUids(path: string, uidValidity: number, uids: readonly number[]) {
    const opened = this.openStream(path, uidValidity);
    if (opened instanceof Error) {
      return failingItems<RawMessage>(opened);
    }
    opened.server.uidFetches.push({ path, uids: [...uids] });
    return streamRecords(opened.server, path, recordsOf(opened.mailbox, uids));
  }

  fetchWithinLimit(path: string, selection: RemoteSelection, limit: SourceFetchLimit) {
    const open = (validity: number | null) => this.openStream(path, validity);
    return fetchFakeWithinLimit(open, path, selection, limit);
  }

  async fetchThreadHeaders(path: string, uidValidity: number, uids: readonly number[]) {
    const read = await this.readRecords<RemoteThreadHeaders>(
      path,
      uidValidity,
      uids,
      threadHeadersOf,
    );
    this.server?.onThreadHeaders?.(path);
    return read;
  }

  fetchSummaries(path: string, uidValidity: number, uids: readonly number[]) {
    return this.readRecords<RemoteMessageSummary>(path, uidValidity, uids, summaryOf);
  }

  fetchEmailIds(path: string, uidValidity: number, uids: readonly number[]) {
    this.server?.emailIdFetches.push({ path, uidValidity, uids: [...uids] });
    return this.readRecords<RemoteEmailId>(path, uidValidity, uids, emailIdOf);
  }

  fetchFlagChanges(path: string, sinceModseq: string, uids?: readonly number[]) {
    const opened = this.streamMailbox(path, `Cannot fetch flags of ${path}`);
    if (opened instanceof Error) {
      return failingItems<RemoteFlagChange>(opened);
    }
    return asyncItems(scanFlagChanges(opened, path, sinceModseq, uids));
  }

  searchRelated(
    path: string,
    validity: number,
    ids: readonly string[],
    options?: RelatedSearchOptions,
  ): Promise<number[]> {
    return this.withMailbox(path, (box, s) => searchRelatedRecords(s, box, validity, ids, options));
  }

  searchText(path: string, validity: number, query: RemoteTextSearch) {
    return this.withMailbox(path, (box, server) => searchFakeText(server, box, validity, query));
  }

  listUids(mailboxPath: string, options: UidListOptions = {}): Promise<number[]> {
    return this.withMailbox(mailboxPath, (mailbox, server) => {
      recordUidSearch(server, mailboxPath, options);
      return Promise.resolve(uidsInRange(mailbox.messages.keys(), options));
    });
  }

  fetchMessage(
    path: string,
    uid: number,
    options: RawMessageReadOptions = {},
  ): Promise<RawMessage | null> {
    return this.withMailbox(path, (mailbox, server) =>
      readFakeMessage({ server, mailbox, path, uid }, options),
    );
  }

  fetchBodyText(path: string, uid: number, options: RemoteBodyTextOptions) {
    return this.withMailbox(path, (mailbox, server) =>
      readFakeBodyText({ server, mailbox, path, uid }, options),
    );
  }

  fetchCalendarParts(
    path: string,
    uid: number,
    expected?: { readonly uidValidity: number },
  ): Promise<string[] | null> {
    return this.withMailbox(path, (mailbox, server) =>
      readFakeCalendarParts({ server, mailbox, path, uid }, expected),
    );
  }

  fetchAttachmentParts(path: string, uid: number, options: { readonly uidValidity: number }) {
    return this.withMailbox(path, (mailbox, server) =>
      listFakeParts({ server, mailbox, path, uid }, options.uidValidity),
    );
  }

  readAttachmentPart(
    path: string,
    uid: number,
    request: AttachmentPartRequest,
    sink: AttachmentChunkSink,
  ) {
    return this.withMailbox(path, (mailbox, server) =>
      readFakePart({ server, mailbox, path, uid }, request, sink),
    );
  }

  setFlags(mailboxPath: string, uids: readonly number[], mutation: FlagMutation): Promise<void> {
    return this.withMailbox(mailboxPath, (_mailbox, server) =>
      writeFlags(server, mailboxPath, uids, mutation),
    );
  }

  setKeywords(path: string, uids: readonly number[], mutation: KeywordMutation): Promise<void> {
    return this.withMailbox(path, (mailbox, server) => {
      applyKeywords(mailbox, server, uids, mutation);
      return Promise.resolve();
    });
  }

  setLabels(path: string, uids: readonly number[], mutation: KeywordMutation): Promise<void> {
    return this.withMailbox(path, (mailbox, server) =>
      writeLabels(mailbox, server, uids, mutation),
    );
  }

  move(mailboxPath: string, uids: readonly number[], targetPath: string): Promise<MoveResult> {
    return this.withMailbox(mailboxPath, (mailbox, server) =>
      moveRecords(mailbox, server, uids, targetPath),
    );
  }

  expunge(path: string, request: ExpungeRequest): Promise<ExpungeResult> {
    return this.withMailbox(path, (mailbox, server) =>
      expungeFakeRecords(server, mailbox, request),
    );
  }

  searchEmailIds(path: string, emailIds: readonly string[]): Promise<string[]> {
    return this.withMailbox(path, (mailbox, server) =>
      searchFakeEmailIds(server, mailbox, emailIds),
    );
  }

  append(
    mailboxPath: string,
    source: Uint8Array,
    flags: Partial<MessageFlags>,
  ): Promise<AppendResult> {
    return this.withMailbox(mailboxPath, async (mailbox, server) => {
      const gate = server.beforeNextAppend;
      server.beforeNextAppend = null;
      await gate?.();
      return appendFakeRecord(server, mailbox, source, flags);
    });
  }

  idle(mailboxPath: string, onChange: (change: MailboxChange) => void): Promise<Disposer> {
    return this.withMailbox(mailboxPath, (_mailbox, server) =>
      Promise.resolve(watchFakeMailbox(server, this.listeners, mailboxPath, onChange)),
    );
  }
}
